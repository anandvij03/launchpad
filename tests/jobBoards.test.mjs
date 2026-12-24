import test from "node:test";
import assert from "node:assert/strict";

import {
  ALL_AEROSPACE_SECTORS,
  ALL_BOARD_PROVIDERS,
  ALL_DIRECTORY_BOARDS,
  buildEmployerLogoUrl,
  CURATED_BOARD_PACKS,
  filterOpenings,
  htmlToPlainText,
  inferAerospaceSector,
  loadBoardOpenings,
  loadMultipleBoards,
  loadPostingDetail,
  parseBoardUrl,
  parsePostingDetailUrl,
  resolveEmployerDomain,
  STARTER_JOB_BOARDS,
} from "../lib/jobBoards.ts";
import { jobSearchPayload, searchResults } from "../lib/jobSearch.ts";

test("parseBoardUrl parses Greenhouse, Workday, and Lever career URLs", () => {
  const gh = parseBoardUrl("https://job-boards.eu.greenhouse.io/isaraerospace/jobs/12345");
  assert.deepEqual(gh, {
    provider: "greenhouse",
    canonicalUrl: "https://job-boards.eu.greenhouse.io/isaraerospace",
    apiEndpoint: "https://boards-api.greenhouse.io/v1/boards/isaraerospace/jobs",
    defaultLabel: "Isaraerospace",
  });

  const wd = parseBoardUrl("https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite");
  assert.deepEqual(wd, {
    provider: "workday",
    canonicalUrl: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
    apiEndpoint:
      "https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs",
    defaultLabel: "Nvidia",
    workdayTenant: "nvidia",
    workdaySite: "NVIDIAExternalCareerSite",
  });

  const lv = parseBoardUrl("https://jobs.eu.lever.co/acme-corp/123e4567");
  assert.deepEqual(lv, {
    provider: "lever",
    canonicalUrl: "https://jobs.eu.lever.co/acme-corp",
    apiEndpoint: "https://api.eu.lever.co/v0/postings/acme-corp?mode=json",
    defaultLabel: "Acme Corp",
  });
});

test("parseBoardUrl rejects non-HTTPS, SSRF targets, and malformed paths", () => {
  assert.throws(() => parseBoardUrl("http://boards.greenhouse.io/stripe"), /HTTPS board URL/);
  assert.throws(() => parseBoardUrl("https://169.254.169.254/latest"), /Unsupported board host/);
  assert.throws(() => parseBoardUrl("https://evil.example.com/stripe"), /Unsupported board host/);
  assert.throws(() => parseBoardUrl("https://nvidia.wd5.myworkdayjobs.com/"), /Workday site path/);
  assert.throws(() => parseBoardUrl("https://jobs.lever.co/"), /valid Lever board URL/);
});

test("loadBoardOpenings fetches Workday CXS POST feed and normalizes postings", async () => {
  let capturedUrl = "";
  let capturedInit = null;
  const { jobs } = await loadBoardOpenings(
    "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
    new AbortController().signal,
    { label: "NVIDIA", searchText: "Intern" },
    async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          jobPostings: [
            {
              title: "Software Engineering Intern",
              externalPath: "/job/Santa-Clara/Software-Intern_JR123",
              locationsText: "Santa Clara, CA",
              postedOn: "Posted Today",
              bulletFields: ["JR123"],
            },
            {
              title: "Systems Intern",
              externalPath: "/job/Munich/Systems-Intern_JR456",
              locationsText: "Munich, Germany",
              postedOn: "Posted 3 Days Ago",
              bulletFields: ["JR456"],
            },
          ],
        }),
        { status: 200 }
      );
    }
  );

  assert.equal(
    capturedUrl,
    "https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs"
  );
  assert.equal(capturedInit.method, "POST");
  assert.deepEqual(JSON.parse(capturedInit.body), {
    appliedFacets: {},
    limit: 20,
    offset: 0,
    searchText: "Intern",
  });
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].id, "wd:JR123");
  assert.equal(jobs[0].employer, "NVIDIA");
  assert.equal(jobs[0].provider, "workday");
  assert.equal(
    jobs[0].url,
    "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite/job/Santa-Clara/Software-Intern_JR123"
  );
  assert.match(jobs[0].published, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(jobs[1].published, /^\d{4}-\d{2}-\d{2}$/);
});

test("loadBoardOpenings fetches Lever postings JSON and normalizes fields", async () => {
  const { jobs } = await loadBoardOpenings(
    "https://jobs.lever.co/spotify",
    new AbortController().signal,
    { label: "Spotify" },
    async (url) => {
      assert.equal(String(url), "https://api.lever.co/v0/postings/spotify?mode=json");
      return new Response(
        JSON.stringify([
          {
            id: "abc-1",
            text: "Backend Engineer",
            hostedUrl: "https://jobs.lever.co/spotify/abc-1",
            createdAt: Date.parse("2026-04-01T10:00:00Z"),
            categories: {
              location: "Stockholm",
              team: "Platform",
            },
          },
        ]),
        { status: 200 }
      );
    }
  );

  assert.deepEqual(jobs, [
    {
      id: "lv:abc-1",
      title: "Backend Engineer",
      location: "Stockholm",
      department: "Platform",
      url: "https://jobs.lever.co/spotify/abc-1",
      employer: "Spotify",
      published: "2026-04-01T10:00:00.000Z",
      provider: "lever",
      boardUrl: "https://jobs.lever.co/spotify",
    },
  ]);
});

test("loadMultipleBoards tolerates failing boards, deduplicates, and sorts newest first", async () => {
  const boards = [
    { id: "gh:stripe", url: "https://boards.greenhouse.io/stripe", label: "Stripe" },
    { id: "wd:nvidia", url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite", label: "NVIDIA" },
    { id: "lv:spotify", url: "https://jobs.lever.co/spotify", label: "Spotify" },
  ];

  const { jobs, boardStatuses } = await loadMultipleBoards(boards, new AbortController().signal, {
    request: async (url) => {
      const href = String(url);
      if (href.includes("greenhouse")) {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                id: 1,
                title: "Payments Engineer",
                absolute_url: "https://boards.greenhouse.io/stripe/jobs/1",
                location: { name: "Dublin" },
                first_published: "2026-02-01T00:00:00Z",
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (href.includes("myworkdayjobs")) {
        return new Response("Unavailable", { status: 503 });
      }
      return new Response(
        JSON.stringify([
          {
            id: "s1",
            text: "ML Intern",
            hostedUrl: "https://jobs.lever.co/spotify/s1",
            createdAt: Date.parse("2026-03-15T12:00:00Z"),
            categories: { location: "London", department: "Audio ML" },
          },
          {
            id: "s1-dup",
            text: "ML Intern",
            hostedUrl: "https://jobs.lever.co/spotify/s1",
            createdAt: Date.parse("2026-03-15T12:00:00Z"),
          },
        ]),
        { status: 200 }
      );
    },
  });

  assert.equal(boardStatuses.length, 3);
  assert.equal(boardStatuses[0].ok, true);
  assert.equal(boardStatuses[1].ok, false);
  assert.match(boardStatuses[1].error, /503/);
  assert.equal(boardStatuses[2].ok, true);

  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].provider, "lever");
  assert.equal(jobs[1].provider, "greenhouse");

  const filtered = filterOpenings(jobs, "audio", "", { provider: "lever", employer: "Spotify" });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].title, "ML Intern");
});

test("STARTER_JOB_BOARDS & curated packs expand multi-company coverage and search supports all ATS filters", () => {
  const providers = new Set(STARTER_JOB_BOARDS.map((b) => b.provider));
  assert.deepEqual(
    [...providers].sort(),
    ["ashby", "greenhouse", "lever", "smartrecruiters", "workday"]
  );
  assert.ok(STARTER_JOB_BOARDS.length >= 20);
  assert.ok(ALL_DIRECTORY_BOARDS.length >= 30);
  assert.ok(CURATED_BOARD_PACKS.length >= 4);
  assert.equal(ALL_BOARD_PROVIDERS.length, 6);

  const workdayPayload = jobSearchPayload("ML Engineer", "europe", "workday");
  assert.deepEqual(workdayPayload.url_domain_or, ["myworkdayjobs.com"]);

  const ashbyPayload = jobSearchPayload("ML Engineer", "europe", "ashby");
  assert.deepEqual(ashbyPayload.url_domain_or, ["ashbyhq.com"]);

  const srPayload = jobSearchPayload("ML Engineer", "europe", "smartrecruiters");
  assert.deepEqual(srPayload.url_domain_or, ["smartrecruiters.com"]);

  const parsed = searchResults({
    data: [
      {
        id: 7,
        job_title: "Research Intern",
        company: "OpenAI",
        location: "San Francisco",
        url: "https://jobs.ashbyhq.com/openai/7",
        final_url: "https://jobs.ashbyhq.com/openai/7",
      },
    ],
  });
  assert.equal(parsed[0].provider, "ashby");
});

test("loadBoardOpenings supports Workday total-latching pagination, Lever skip/limit, and Greenhouse slicing", async () => {
  const mkWorkdayItems = (start, count) =>
    Array.from({ length: count }, (_, idx) => ({
      title: `Role ${start + idx}`,
      externalPath: `/job/City/Role_${start + idx}`,
      locationsText: "Remote",
      postedOn: "Posted Today",
      bulletFields: [`JR${start + idx}`],
    }));

  const wdMock = async (_url, init) => {
    const body = JSON.parse(init.body);
    if (body.offset === 0) {
      return new Response(
        JSON.stringify({ total: 45, jobPostings: mkWorkdayItems(0, 20) }),
        { status: 200 }
      );
    }
    if (body.offset === 20) {
      // Workday returns total: 0 on offset > 0
      return new Response(
        JSON.stringify({ total: 0, jobPostings: mkWorkdayItems(20, 20) }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({ total: 0, jobPostings: mkWorkdayItems(40, 5) }),
      { status: 200 }
    );
  };

  const p1 = await loadBoardOpenings(
    "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
    new AbortController().signal,
    { offset: 0, limit: 20 },
    wdMock
  );
  assert.equal(p1.totalAvailable, 45);
  assert.equal(p1.hasMore, true);
  assert.equal(p1.nextOffset, 20);
  assert.equal(p1.jobs.length, 20);

  const p2 = await loadBoardOpenings(
    "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
    new AbortController().signal,
    { offset: p1.nextOffset, limit: 20, knownTotal: p1.totalAvailable },
    wdMock
  );
  assert.equal(p2.totalAvailable, 45);
  assert.equal(p2.hasMore, true);
  assert.equal(p2.nextOffset, 40);

  const p3 = await loadBoardOpenings(
    "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
    new AbortController().signal,
    { offset: p2.nextOffset, limit: 20, knownTotal: p2.totalAvailable },
    wdMock
  );
  assert.equal(p3.hasMore, false);
  assert.equal(p3.nextOffset, 45);
  assert.equal(p3.jobs.length, 5);

  // Lever skip & limit
  const lvResult = await loadBoardOpenings(
    "https://jobs.lever.co/spotify",
    new AbortController().signal,
    { offset: 20, limit: 20 },
    async (url) => {
      assert.equal(String(url), "https://api.lever.co/v0/postings/spotify?mode=json&limit=20&skip=20");
      return new Response(
        JSON.stringify(
          Array.from({ length: 20 }, (_, i) => ({
            id: `lv-${20 + i}`,
            text: `Role ${20 + i}`,
            hostedUrl: `https://jobs.lever.co/spotify/lv-${20 + i}`,
          }))
        ),
        { status: 200 }
      );
    }
  );
  assert.equal(lvResult.hasMore, true);
  assert.equal(lvResult.nextOffset, 40);

  // Greenhouse slicing + server search
  const ghResult = await loadBoardOpenings(
    "https://boards.greenhouse.io/stripe",
    new AbortController().signal,
    { offset: 1, limit: 1, searchText: "backend" },
    async () =>
      new Response(
        JSON.stringify({
          jobs: [
            { id: 1, title: "Frontend Eng", absolute_url: "https://boards.greenhouse.io/stripe/jobs/1" },
            { id: 2, title: "Backend Eng 1", absolute_url: "https://boards.greenhouse.io/stripe/jobs/2" },
            { id: 3, title: "Backend Eng 2", absolute_url: "https://boards.greenhouse.io/stripe/jobs/3" },
          ],
        }),
        { status: 200 }
      )
  );
  assert.equal(ghResult.totalAvailable, 2);
  assert.equal(ghResult.jobs.length, 1);
  assert.equal(ghResult.jobs[0].id, 3);
  assert.equal(ghResult.hasMore, false);
});

test("parseBoardUrl and loadBoardOpenings support Ashby, SmartRecruiters pagination, and Workable", async () => {
  const abTarget = parseBoardUrl("https://jobs.ashbyhq.com/openai");
  assert.equal(abTarget.provider, "ashby");
  assert.equal(
    abTarget.apiEndpoint,
    "https://api.ashbyhq.com/posting-api/job-board/openai?includeCompensation=true"
  );

  const srTarget = parseBoardUrl("https://careers.smartrecruiters.com/BoschGroup/engineering");
  assert.equal(srTarget.provider, "smartrecruiters");
  assert.equal(srTarget.canonicalUrl, "https://jobs.smartrecruiters.com/BoschGroup");

  const wkTarget = parseBoardUrl("https://apply.workable.com/acme-labs/");
  assert.equal(wkTarget.provider, "workable");
  assert.equal(wkTarget.apiEndpoint, "https://apply.workable.com/api/v1/widget/accounts/acme-labs");

  // Ashby mock (skips unlisted, slices offset/limit)
  const abRes = await loadBoardOpenings(
    "https://jobs.ashbyhq.com/openai",
    new AbortController().signal,
    { label: "OpenAI", offset: 0, limit: 1 },
    async () =>
      new Response(
        JSON.stringify({
          jobs: [
            {
              id: "hidden",
              title: "Hidden Role",
              isListed: false,
              jobUrl: "https://jobs.ashbyhq.com/openai/hidden",
            },
            {
              id: "a1",
              title: "Research Engineer",
              location: "San Francisco, CA",
              department: "Research",
              publishedAt: "2026-04-02T12:00:00Z",
              jobUrl: "https://jobs.ashbyhq.com/openai/a1",
            },
            {
              id: "a2",
              title: "Systems Engineer",
              isRemote: true,
              jobUrl: "https://jobs.ashbyhq.com/openai/a2",
            },
          ],
        }),
        { status: 200 }
      )
  );
  assert.equal(abRes.totalAvailable, 2);
  assert.equal(abRes.hasMore, true);
  assert.equal(abRes.jobs.length, 1);
  assert.equal(abRes.jobs[0].title, "Research Engineer");
  assert.equal(abRes.jobs[0].provider, "ashby");

  // SmartRecruiters mock with native offset/limit/q
  const srRes = await loadBoardOpenings(
    "https://jobs.smartrecruiters.com/Visa",
    new AbortController().signal,
    { offset: 20, limit: 20, searchText: "platform" },
    async (url) => {
      assert.equal(
        String(url),
        "https://api.smartrecruiters.com/v1/companies/Visa/postings?limit=20&offset=20&q=platform"
      );
      return new Response(
        JSON.stringify({
          totalFound: 64,
          content: [
            {
              id: "9001",
              name: "Platform Security Engineer",
              releasedDate: "2026-04-01T09:00:00Z",
              company: { identifier: "Visa", name: "Visa" },
              department: { label: "Security" },
              location: { city: "Austin", region: "TX", country: "us", remote: true },
            },
          ],
        }),
        { status: 200 }
      );
    }
  );
  assert.equal(srRes.totalAvailable, 64);
  assert.equal(srRes.hasMore, true);
  assert.equal(srRes.nextOffset, 21);
  assert.equal(srRes.jobs[0].url, "https://jobs.smartrecruiters.com/Visa/9001");
  assert.equal(srRes.jobs[0].location, "Austin, TX, US (Remote)");

  // Workable mock
  const wkRes = await loadBoardOpenings(
    "https://apply.workable.com/acme-labs",
    new AbortController().signal,
    { limit: 10 },
    async () =>
      new Response(
        JSON.stringify({
          name: "Acme Labs",
          jobs: [
            {
              title: "Robotics Engineer",
              shortcode: "R123",
              department: "Hardware",
              published_on: "2026-03-20",
              city: "Munich",
              country: "Germany",
            },
          ],
        }),
        { status: 200 }
      )
  );
  assert.equal(wkRes.hasMore, false);
  assert.equal(wkRes.jobs[0].employer, "Acme Labs");
  assert.equal(wkRes.jobs[0].url, "https://apply.workable.com/acme-labs/j/R123");
});

test("aerospace directory, sector filtering, and employer icon resolution work cleanly", () => {
  const labels = new Set(STARTER_JOB_BOARDS.map((b) => b.label));
  for (const company of [
    "SpaceX",
    "Rocket Lab",
    "Blue Origin",
    "Boeing",
    "Airbus",
    "GE Aerospace",
    "Rolls-Royce",
    "Anduril",
    "Isar Aerospace",
    "OpenAI",
    "Anthropic",
    "Stripe",
    "NVIDIA",
    "Databricks",
    "Figma",
  ]) {
    assert.ok(labels.has(company), `Expected company ${company} in starter boards`);
  }

  assert.equal(ALL_AEROSPACE_SECTORS.length, 6);
  assert.equal(resolveEmployerDomain("SpaceX", "https://boards.greenhouse.io/spacex"), "spacex.com");
  assert.equal(resolveEmployerDomain("Firefly Aerospace", "https://boards.greenhouse.io/firefly"), "fireflyspace.com");
  assert.equal(resolveEmployerDomain("Unknown Co", "https://boards.greenhouse.io/unknownco"), undefined);
  assert.equal(
    buildEmployerLogoUrl("spacex.com"),
    "https://www.google.com/s2/favicons?domain=spacex.com&sz=128"
  );
  assert.equal(inferAerospaceSector("Rocket Lab", "GNC Engineer"), "launch");
  assert.equal(inferAerospaceSector("ICEYE", "SAR Satellite Engineer"), "space");
  assert.equal(inferAerospaceSector("Anduril", "Autonomous Interceptor Lead"), "defense");

  const jobs = [
    { id: 1, title: "Propulsion Engineer", location: "Hawthorne", url: "https://a.example/1", employer: "SpaceX", sector: "launch" },
    { id: 2, title: "Satellite Systems", location: "San Francisco", url: "https://b.example/2", employer: "Astranis", sector: "space" },
  ];
  assert.equal(filterOpenings(jobs, "", "", { sector: "launch" }).length, 1);
  assert.equal(filterOpenings(jobs, "satellite", "", { sector: "space" })[0].employer, "Astranis");
});

test("htmlToPlainText safely converts HTML and double-escaped Greenhouse markup", () => {
  const escaped = "&lt;h2&gt;Role&lt;/h2&gt;&lt;p&gt;Build &amp; test rockets.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Propulsion&lt;/li&gt;&lt;li&gt;GNC&lt;/li&gt;&lt;/ul&gt;";
  const plain = htmlToPlainText(escaped);
  assert.match(plain, /Role/);
  assert.match(plain, /Build & test rockets\./);
  assert.match(plain, /• Propulsion/);
  assert.match(plain, /• GNC/);

  const withScript = "<p>Hello</p><script>alert(1)</script><p>World</p>";
  assert.equal(htmlToPlainText(withScript), "Hello\n\nWorld");
});

test("parsePostingDetailUrl and loadPostingDetail safely fetch ATS job details", async () => {
  const gh = parsePostingDetailUrl("https://boards.greenhouse.io/spacex/jobs/777");
  assert.equal(gh.provider, "greenhouse");
  assert.equal(gh.apiEndpoint, "https://boards-api.greenhouse.io/v1/boards/spacex/jobs/777");

  const lv = parsePostingDetailUrl("https://jobs.eu.lever.co/evolved/abc-123");
  assert.equal(lv.provider, "lever");
  assert.equal(lv.apiEndpoint, "https://api.eu.lever.co/v0/postings/evolved/abc-123");

  const wd = parsePostingDetailUrl("https://boeing.wd1.myworkdayjobs.com/en-US/EXTERNAL_CAREERS/job/Seattle/Flight-Test_JR99");
  assert.equal(wd.provider, "workday");
  assert.equal(
    wd.apiEndpoint,
    "https://boeing.wd1.myworkdayjobs.com/wday/cxs/boeing/EXTERNAL_CAREERS/job/Seattle/Flight-Test_JR99"
  );

  assert.throws(() => parsePostingDetailUrl("https://evil.example.com/jobs/1"), /supported career board/);
  assert.throws(() => parsePostingDetailUrl("http://boards.greenhouse.io/spacex/jobs/1"), /HTTPS/);

  const ghDetail = await loadPostingDetail(
    "https://boards.greenhouse.io/spacex/jobs/777",
    new AbortController().signal,
    async () =>
      new Response(
        JSON.stringify({
          title: "Raptor Propulsion Engineer",
          company_name: "SpaceX",
          location: { name: "Hawthorne, CA" },
          departments: [{ name: "Propulsion" }],
          content: "&lt;p&gt;Design next-gen turbopumps.&lt;/p&gt;",
          absolute_url: "https://boards.greenhouse.io/spacex/jobs/777",
        }),
        { status: 200 }
      )
  );
  assert.equal(ghDetail.title, "Raptor Propulsion Engineer");
  assert.equal(ghDetail.department, "Propulsion");
  assert.equal(ghDetail.descriptionText, "Design next-gen turbopumps.");
});

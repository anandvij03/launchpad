import test from "node:test";
import assert from "node:assert/strict";

import {
  buildCompanySlugCandidates,
  discoverFromHackerNews,
  discoverFromListingsFeeds,
  extractBoardUrlsFromText,
  extractHnCompanyLabel,
  probeCompaniesOnAts,
} from "../lib/boardDiscovery.ts";

test("HN entity decoding extracts valid ATS URLs and company labels safely", () => {
  const html =
    '<p>Scale AI | San Francisco, CA | Full-time | <a href="https:&#x2F;&#x2F;boards.greenhouse.io&#x2F;scaleai&#x2F;jobs&#x2F;99">Apply</a> &amp; https://evil.example.com/jobs</p>';
  assert.equal(extractHnCompanyLabel(html), "Scale AI");
  const urls = extractBoardUrlsFromText(html);
  assert.deepEqual(urls, ["https://boards.greenhouse.io/scaleai/jobs/99"]);
});

test("discoverFromHackerNews extracts and deduplicates companies across ATS feeds", async () => {
  const existing = new Set(["https://boards.greenhouse.io/stripe"]);
  const found = await discoverFromHackerNews(new AbortController().signal, {
    existingUrls: existing,
    request: async (url) => {
      const href = String(url);
      if (href.includes("greenhouse.io")) {
        return new Response(
          JSON.stringify({
            hits: [
              {
                comment_text:
                  "Stripe | Dublin | https://boards.greenhouse.io/stripe (already tracked)",
              },
              {
                comment_text:
                  "Mercury (Fintech) | Remote | https:&#x2F;&#x2F;boards.greenhouse.io&#x2F;mercury",
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (href.includes("ashbyhq.com")) {
        return new Response(
          JSON.stringify({
            hits: [
              {
                comment_text: "Modal Labs | NYC | https://jobs.ashbyhq.com/modal",
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ hits: [] }), { status: 200 });
    },
  });

  assert.equal(found.length, 2);
  assert.deepEqual(
    found.map((b) => ({ provider: b.provider, label: b.label, url: b.url })),
    [
      {
        provider: "greenhouse",
        label: "Mercury",
        url: "https://boards.greenhouse.io/mercury",
      },
      {
        provider: "ashby",
        label: "Modal Labs",
        url: "https://jobs.ashbyhq.com/modal",
      },
    ]
  );
});

test("discoverFromListingsFeeds extracts active boards and filters inactive rows", async () => {
  const found = await discoverFromListingsFeeds(new AbortController().signal, {
    request: async () =>
      new Response(
        JSON.stringify([
          {
            company_name: "Ramp",
            url: "https://jobs.ashbyhq.com/ramp/1234",
            active: true,
          },
          {
            company_name: "OldCo",
            url: "https://jobs.lever.co/oldco/999",
            active: false,
          },
          {
            company_name: "Datadog",
            url: "https://careers.smartrecruiters.com/Datadog/eng-1",
            active: true,
          },
          {
            company_name: "CustomSite",
            url: "https://careers.randomcustom.com/jobs/1",
            active: true,
          },
        ]),
        { status: 200 }
      ),
  });

  assert.equal(found.length, 2);
  assert.equal(found[0].provider, "ashby");
  assert.equal(found[0].url, "https://jobs.ashbyhq.com/ramp");
  assert.equal(found[0].label, "Ramp");
  assert.equal(found[1].provider, "smartrecruiters");
  assert.equal(found[1].url, "https://jobs.smartrecruiters.com/Datadog");
});

test("probeCompaniesOnAts automatically finds live ATS boards for company names", async () => {
  assert.deepEqual(buildCompanySlugCandidates("Scale AI"), ["scaleai", "scale-ai"]);

  const discovered = await probeCompaniesOnAts(["Scale AI", "Notion"], new AbortController().signal, {
    request: async (url) => {
      const href = String(url);
      if (href === "https://boards-api.greenhouse.io/v1/boards/scaleai/jobs") {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                id: 1,
                title: "ML Engineer",
                absolute_url: "https://boards.greenhouse.io/scaleai/jobs/1",
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (href === "https://api.ashbyhq.com/posting-api/job-board/notion?includeCompensation=true") {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                id: "n1",
                title: "Product Engineer",
                jobUrl: "https://jobs.ashbyhq.com/notion/n1",
              },
              {
                id: "n2",
                title: "Systems Engineer",
                jobUrl: "https://jobs.ashbyhq.com/notion/n2",
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    },
  });

  assert.equal(discovered.length, 2);
  assert.equal(discovered[0].url, "https://boards.greenhouse.io/scaleai");
  assert.equal(discovered[0].label, "Scale AI");
  assert.equal(discovered[0].openingsCount, 1);
  assert.equal(discovered[1].url, "https://jobs.ashbyhq.com/notion");
  assert.equal(discovered[1].openingsCount, 2);
});

import assert from "node:assert/strict";
import test from "node:test";
import { inspectCatalogPage, catalogEntries, searchCatalogPrograms, departmentDegrees, campusSubjects, publishedCards, sameInstitutionDomain, matchAndRankPrograms } from "../lib/universityCatalogs.ts";

const page = new URL("https://example.edu/study");

test("Japanese program labels require an academic path and a confirmed field on the destination", () => {
  const html = '<a href="/academics/master/index.html">大学院修士課程</a><a href="/news/notice">修士課程</a>';
  const links = inspectCatalogPage(html, page).links;
  assert.equal(links.length, 1);
  const detail = '<title>大学院修士課程　先端工学専攻｜学部・大学院　教育</title>';
  assert.ok(inspectCatalogPage(detail, links[0].url).verified);
  assert.deepEqual(catalogEntries(detail, links[0].url, "Graduate").map(e => [e.title, e.level]),
    [["Master’s — 大学院修士課程　先端工学専攻", "Graduate"]]);
  assert.equal(inspectCatalogPage('<title>修士課程 入試案内</title>', links[0].url).verified, false);
});

test("degree cards use the visible title and infer the award level in a mixed directory", () => {
  const html = '<a href="/aero"><span class="title">Aerospace - Bachelor of Science (BSAE)</span><span class="image">Image of EAS_1</span></a>';
  assert.deepEqual(catalogEntries(html, page, "General").map(e => [e.title, e.level]),
    [["Aerospace - Bachelor of Science (BSAE)", "Undergraduate"]]);
});

test("a dotted B.Tech title in a menu must link directly to a program page", () => {
  const html = '<nav><a href="/program/btech-aero/">B. Tech. in Aerospace Engineering</a>' +
    '<a href="/news/aero">B. Tech. in Aerospace Engineering</a></nav>';
  assert.deepEqual(catalogEntries(html, page, "General").map(e => [e.url, e.level]),
    [["https://example.edu/program/btech-aero/", "Undergraduate"]]);
});

test("a sitemap points search to the matching campus, and its program cards supply the award", () => {
  function embedded(data) {
    return "<script>self.__next_f.push(" + JSON.stringify([1, "a:" + JSON.stringify(data) + "\n"]) + ")</script>";
  }
  const { campuses } = publishedCards(embedded([
    { title: "Institute of Technology, Manipal", cards: { ctaButtons: [{ url: "/mit-manipal" }] } },
    { title: "Institute of Technology, Bengaluru", cards: { ctaButtons: [{ url: "/mit-bengaluru" }] } },
  ]), page);
  const xml = "<urlset><url><loc>https://example.edu/programs/btech-aeronautical-mit-manipal</loc></url>" +
    "<url><loc>https://other.example/programs/engineering-mit-bengaluru</loc></url></urlset>";
  const hints = campusSubjects(xml, page, campuses);
  assert.deepEqual(hints.map(x => [x.kind, x.url]), [["subject", "https://example.edu/mit-manipal"]]);
  const { programs } = publishedCards(embedded([{
    title: "M.Tech in Aeronautical Engineering (Avionics)",
    programmes: [{ title: "M.Tech in Avionics", cta: { url: "/programs/mtech-avionics-mit-manipal" } }],
  }]), new URL(hints[0].url));
  assert.deepEqual(programs, [{ kind: "degree", title: "M.Tech in Aeronautical Engineering (Avionics)",
    level: "Graduate", url: "https://example.edu/programs/mtech-avionics-mit-manipal" }]);
});
const subjects = ["Architecture", "Biology", "Engineering"]
  .map(name => `<a href="/degrees/${name}">${name}</a>`).join("");

for (const title of ["Undergraduate majors", "Postgraduate taught courses"]) {
  test(`recognizes a listing of ${title}`, () => {
    assert.ok(inspectCatalogPage(`<main><h1>${title}</h1>${subjects}</main>`, page).verified);
  });
}

for (const title of ["Degree requirements", "Progression to Degree Level Study", "Graduate programs in the news"]) {
  test(`rejects ${title} despite links to degrees`, () => {
    assert.equal(inspectCatalogPage(`<main><h1>${title}</h1>${subjects}</main>`, page).verified, false);
  });
}

test("navigation alone does not turn a program page into a directory", () => {
  assert.equal(inspectCatalogPage(`<nav>${subjects}</nav><h1>Biology degree</h1>`, page).verified, false);
});

test("subject directory links are used for discovery, never as degree selections", () => {
  const directory = new URL("https://example.edu/postgraduate-subjects");
  const entries = catalogEntries('<h1>Degrees by subject</h1><main><a href="/postgraduate-subjects/engineering">Engineering</a></main>', directory, "Graduate");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "subject");
});

test("returns distinct named degrees and excludes navigation and generic admissions links", () => {
  const html = '<nav><a href="/other">Other MA</a></nav><main><a href="/beng">Engineering BEng</a>' +
    '<a href="/meng">Engineering MEng</a><a href="/meng#top">Engineering MEng</a>' +
    '<a href="/apply">MSc admissions</a><a href="/info">Engineering</a></main>';
  const entries = catalogEntries(html, page, "Undergraduate");
  assert.deepEqual(entries.map(({ title, url }) => [title, url]), [
    ["Engineering BEng", "https://example.edu/beng"], ["Engineering MEng", "https://example.edu/meng"],
  ]);
});

test("AeroAstro resolves department-table entries to three awards with one source URL", async () => {
  const name = "Aeronautics and Astronautics";
  const directory = '<table><tr><th>Program</th><th>Deadline</th></tr><tr><td><a href="/aero">' + name + '</a></td><td>December</td></tr></table>';
  const entries = catalogEntries(directory, page, "Graduate");
  const detail = '<main><h1>' + name + '</h1><h2><button aria-controls="awards">Degrees</button></h2>' +
    '<div id="awards"><div>Master of Science in Aeronautics and Astronautics (SM)</div>' +
    '<div>Doctor of Philosophy (PhD)</div><div>Doctor of Science (ScD)</div></div></main>';
  const resolve = async url => catalogEntries(detail, new URL(url), "Graduate");
  for (const query of ["AeroAstro", "Aeronautics"]) {
    const { programs } = await searchCatalogPrograms({ entries, catalogs: [], partial: false }, query, resolve);
    assert.equal(programs.length, 3);
    assert.deepEqual(programs.map(x => x.url), Array(3).fill("https://example.edu/aero"));
    assert.ok(programs.some(x => /\(SM\)$/.test(x.title)));
  }
});

test("majors directory accepts uncredentialed major-detail labels", () => {
  const html = '<main><h1>Majors</h1><a href="/Programs/MajorDetail/123">Aerospace Engineering</a><a href="/apply">Apply now</a></main>';
  assert.deepEqual(catalogEntries(html, page, "Undergraduate").map(x => x.title), ["Aerospace Engineering"]);
});

test("degree matrix reads the major and only its linked award columns", () => {
  const html = '<table><tr><th>Major</th><th>BS/BAC/BA</th><th>M.S.</th><th>DUAL DEGREE</th></tr>' +
    '<tr><td>Aerospace Engineering</td><td><a href="/aero-bs">X</a></td><td></td><td><a href="/dual">X</a></td></tr></table>';
  const entries = catalogEntries(html, page, "General");
  assert.deepEqual(entries.map(x => [x.title, x.level, x.url]), [["Aerospace Engineering", "Undergraduate", "https://example.edu/aero-bs"]]);
});

test("dated catalog links lead to degree indexes with parenthetical awards", () => {
  const registrar = new URL("https://registrar.utexas.edu/catalogs");
  const links = inspectCatalogPage('<h1>University Catalogs</h1><main>' +
    '<a href="https://catalog.utexas.edu/undergraduate/">Undergraduate 2026-2028</a>' +
    '<a href="/catalogs/glossary">Glossary of Catalog Terminology</a></main>', registrar).links;
  assert.deepEqual(links.map(x => x.url.href), ["https://catalog.utexas.edu/undergraduate/"]);
  const index = '<main><h1>University Catalogs</h1><a href="/undergraduate/programs/aerospace-engineering-bsase/">Aerospace Engineering (BSAsE)</a></main>';
  assert.deepEqual(catalogEntries(index, new URL("https://catalog.utexas.edu/undergraduate/programs/"), "Undergraduate")
    .map(x => [x.title, x.level]), [["Aerospace Engineering (BSAsE)", "Undergraduate"]]);
});

test("program cards remain subject hints until the detail confirms exact awards", () => {
  const directory = '<main><h1>Graduate and Professional Programs</h1><a href="/graduate/programs/majors/aerospace-engineering/">' +
    '<span class="title">Aerospace Engineering</span><span class="keyword">Master\'s Degrees</span></a></main>';
  const page = new URL("https://bulletins.psu.edu/graduate-professional-programs/");
  const [hint] = catalogEntries(directory, page, "Graduate");
  assert.equal(hint.kind, "subject");
  const detail = '<main><h1>Aerospace Engineering</h1><table><tr><th>Degrees Conferred</th><td>' +
    '<p>Doctor of Philosophy (Ph.D.)</p><p>Master of Science (M.S.)</p><p>Master of Engineering (M.Eng.)</p>' +
    '</td></tr></table></main>';
  assert.deepEqual(catalogEntries(detail, new URL(hint.url), "Graduate").map(x => x.title), [
    "Aerospace Engineering — Doctor of Philosophy (Ph.D.)",
    "Aerospace Engineering — Master of Science (M.S.)",
    "Aerospace Engineering — Master of Engineering (M.Eng.)",
  ]);
});

test("degree cards use their short titles and ignore filter links", () => {
  const html = '<main><h1>Master programs</h1>' +
    '<a class="filterItem-sub" href="?filters=1">Applied Physics</a>' +
    '<a class="entryBlock" href="/en/education/graduate-school/master-applied-physics">' +
    '<span class="entryBlock-title">Master Applied Physics</span><p>Includes seven specializations</p></a></main>';
  assert.deepEqual(catalogEntries(html, new URL("https://www.tue.nl/en/education/degree-programs/master-programs"), "Graduate")
    .map(x => [x.title, x.level]), [["Master Applied Physics", "Graduate"]]);
});

test("accordion cards use the award and official detail URL", () => {
  const html = '<main><h1>Graduate programs</h1><div class="card">' +
    '<div class="card-header"><a class="nav-accordion" href="#">Aerospace Science and Engineering</a>' +
    '<div class="card-header-body"><b>Master of Applied Science</b></div></div>' +
    '<a href="https://sgs.calendar.utoronto.ca/degree/Aerospace-Studies">View program details</a></div></main>';
  assert.deepEqual(catalogEntries(html, new URL("https://www.utoronto.ca/academics/graduate-programs"), "Graduate")
    .map(x => [x.title, x.level, x.url]), [["Aerospace Science and Engineering — Master of Applied Science",
      "Graduate", "https://sgs.calendar.utoronto.ca/degree/Aerospace-Studies"]]);
});

test("graduate directory resolves a department website to explicit degrees", async () => {
  const panel = name => `<section><h2>${name} Engineering</h2><div><span class="item-label">Department Website</span>
    <a href="https://${name.toLowerCase()}.example.edu/">Department home</a></div></section>`;
  const html = "<main><h1>Graduate Programs</h1>" + panel("Aerospace") + panel("Civil") + "</main>";
  assert.ok(inspectCatalogPage(html, page).verified);
  const entries = catalogEntries(html, page, "Graduate");
  const subject = entries.find(entry => entry.title === "Aerospace Engineering");
  assert.equal(subject?.kind, "subject");
  const degrees = '<nav><a href="/ms">MS Degree with Thesis</a><a href="/phd">PhD Program</a>' +
    '<a href="/handbook">PhD Program Handbook</a><a href="/admissions">Graduate Admissions</a></nav>';
  const results = await searchCatalogPrograms({ catalogs: [], entries, partial: false }, "Aerospace",
    async (url, level, name) => departmentDegrees(degrees, new URL(url), name));
  assert.deepEqual(results.programs.map(x => [x.title, x.url]), [
    ["Aerospace Engineering — MS Degree with Thesis", "https://aerospace.example.edu/ms"],
    ["Aerospace Engineering — PhD Program", "https://aerospace.example.edu/phd"],
  ]);
});

test("JSON-LD EducationalOccupationalProgram entries are extracted safely", () => {
  const html = `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "EducationalOccupationalProgram",
        name: "Robotics Engineering",
        educationalCredentialAwarded: "MSc",
        url: "https://example.edu/programs/robotics-msc",
      },
      {
        "@type": "EducationalOccupationalProgram",
        name: "Biomedical Science",
        educationalCredentialAwarded: "BSc",
        url: "https://external.invalid/bad",
      },
    ],
  })}</script>`;
  const entries = catalogEntries(html, page, "General");
  assert.deepEqual(entries.map(e => [e.title, e.level, e.url]), [
    ["Robotics Engineering (MSc)", "Graduate", "https://example.edu/programs/robotics-msc"],
    ["Biomedical Science (BSc)", "Undergraduate", "https://example.edu/study"],
  ]);
});

test("verified program listings extract direct uncredentialed program links and skip filters and noise", () => {
  const listing = new URL("https://example.edu/study-options/programs");
  const html = `<main><h1>Academic Programs</h1>
    <a href="/study-options/programs/aerospace-engineering">Aerospace Engineering</a>
    <a href="/study-options/programs/data-science">Data Science</a>
    <a href="/study-options/programs/mechanical-engineering">Mechanical Engineering</a>
    <a href="/study-options/programs/computer-science">Computer Science</a>
    <a href="/study-options/programs?filter=master">Master filter</a>
    <a href="/research/funding/eu-programme">EU Research Programme</a>
    <a href="/study-options/programs/apply">Apply now</a>
  </main>`;
  assert.ok(inspectCatalogPage(html, listing).verified);
  assert.deepEqual(catalogEntries(html, listing, "Graduate").map(e => [e.title, e.kind, e.level]), [
    ["Aerospace Engineering", "degree", "Graduate"],
    ["Data Science", "degree", "Graduate"],
    ["Mechanical Engineering", "degree", "Graduate"],
    ["Computer Science", "degree", "Graduate"],
  ]);
});

test("adjacent inline elements keep word boundaries for degree credentials", () => {
  const html = '<main><a href="/cs"><span>Computer Science</span><span>BSc</span></a></main>';
  assert.deepEqual(catalogEntries(html, page, "General").map(e => [e.title, e.level]), [
    ["Computer Science BSc", "Undergraduate"],
  ]);
});

test("sameInstitutionDomain allows official subdomains and blocks third-party hosts", () => {
  const root = new URL("https://www.ed.ac.uk/");
  assert.equal(sameInstitutionDomain(new URL("https://study.ed.ac.uk/programmes"), root), true);
  assert.equal(sameInstitutionDomain(new URL("https://catalog.utexas.edu/"), new URL("https://www.utexas.edu/")), true);
  assert.equal(sameInstitutionDomain(new URL("https://sydney-au-sa.terradotta.com/index.cfm"), new URL("https://www.sydney.edu.au/")), false);
  assert.equal(sameInstitutionDomain(new URL("https://other.example/programs"), root), false);
});

test("multilingual catalog links are discovered while research funding pages are rejected", () => {
  const html = `<main>
    <a href="/studium/studiengaenge">Studiengänge</a>
    <a href="/forschen/helmholtz_programme.php">Helmholtz Programme</a>
    <a href="/study/postgraduate-research/funding">Postgraduate research funding</a>
    <a href="https://example-au-sa.terradotta.com/index.cfm">Study Abroad Programs</a>
  </main>`;
  const links = inspectCatalogPage(html, new URL("https://www.example.de/")).links;
  assert.deepEqual(links.map(l => l.url.pathname), ["/studium/studiengaenge"]);
});

test("matchAndRankPrograms supports multi-token queries, degree synonyms, and relevance ranking", () => {
  const programs = [
    { title: "History (BA)", url: "https://example.edu/hist", level: "Undergraduate" },
    { title: "Aerospace Engineering (BS)", url: "https://example.edu/aero-bs", level: "Undergraduate" },
    { title: "Master of Science in Aerospace Engineering", url: "https://example.edu/aero-ms-long", level: "Graduate" },
    { title: "Aerospace Engineering (MS)", url: "https://example.edu/aero-ms", level: "Graduate" },
    { title: "Doctor of Philosophy in Physics", url: "https://example.edu/phys-phd", level: "Graduate" },
  ];
  assert.deepEqual(matchAndRankPrograms(programs, "MS Aerospace").map(p => p.url), [
    "https://example.edu/aero-ms",
    "https://example.edu/aero-ms-long",
  ]);
  assert.deepEqual(matchAndRankPrograms(programs, "PhD Physics").map(p => p.url), [
    "https://example.edu/phys-phd",
  ]);
  assert.equal(matchAndRankPrograms(programs, "Aerospace Engineering (MS)")[0].url, "https://example.edu/aero-ms");
});

test("searchCatalogPrograms fetches matching subject pages in parallel", async () => {
  const entries = [1, 2, 3, 4].map(n => ({
    title: `Aerospace Lab ${n}`,
    url: `https://dept${n}.example.edu/`,
    level: "Graduate",
    kind: "subject",
  }));
  let active = 0;
  let peak = 0;
  const resolve = async url => {
    active++;
    peak = Math.max(peak, active);
    await new Promise(r => setTimeout(r, 30));
    active--;
    return [{ title: `Aerospace Engineering MS (${url})`, url, level: "Graduate", kind: "degree" }];
  };
  const { programs } = await searchCatalogPrograms({ catalogs: [], entries, partial: false }, "Aerospace", resolve);
  assert.equal(programs.length, 4);
  assert.ok(peak >= 2, `Expected concurrent subject fetches, got peak=${peak}`);
});

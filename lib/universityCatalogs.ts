import { load } from "cheerio";
import robotsParser from "robots-parser";
import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { setTimeout as pause } from "node:timers/promises";

const bot = "LaunchpadCatalogBot";
const catalogWords = /\b(catalog(?:ue)?s?|programmes?|programs?|degrees?|majors|courses|fields of study|areas of study|course finder)\b/i;
const unrelated = /\b(news|events?|articles?|seminars?|archives?|glossary|policies|requirements|fees|tuition|deadlines?|scholarships?|progression|foundation|pathway|nondegree|non-degree|short courses|course schedule|course descriptions)\b/i;
const navigation = /^(?:academics?|education|study(?: with us| at .+)?|admissions?|undergraduate(?: study| admissions)?|graduate(?: study| admissions)?|postgraduate(?: study| admissions)?)$/i;
const credential = /\b(?:BSc|BEng|BA|BFA|BBA|BTech|BE|SB|BS|MA|MEng|MScR?|MS|SM|MBA|MPhil|MTech|MArch|MFin|MCP|MBAn|MASc|PhD|ScD|EngD|LL[BM])\b|\b(?:Bachelor|Master|Doctor)(?:'s)? of \w/;
const degreeLevel = (text: string) => {
  const undergrad = /\b(undergraduate|bachelor|majors)\b/i.test(text);
  const grad = /\b(graduate|postgraduate|master|masters|doctoral|phd)\b/i.test(text);
  if (undergrad && !grad) return "Undergraduate";
  if (grad && !undergrad) return "Graduate";
  return "General";
};

export type CatalogLink = { title: string; url: string; level: string };
type CatalogEntry = CatalogLink & { kind: "degree" | "subject"; department?: string; campus?: string };

function japaneseStudyLevel(label: string, path: string) {
  if (/修士課程/.test(label) && /\/(?:master|graduate)\//i.test(path)) return "Master’s";
  if (/博士(?:後期)?課程/.test(label) && /\/(?:doctor|doctoral|graduate)\//i.test(path)) return "Doctoral";
  if (/学部/.test(label) && /\/(?:gakubu|undergraduate)\//i.test(path)) return "Undergraduate";
  return "";
}

function japaneseProgram(htmlTitle: string, page: URL): CatalogEntry | undefined {
  const title = htmlTitle.split(/[|｜]/)[0].trim();
  const study = japaneseStudyLevel(title, page.pathname);
  if (!study || !/(学科|専攻)$/.test(title)) return;
  return { title: study + " — " + title, url: page.href, level: study === "Undergraduate" ? study : "Graduate", kind: "degree" };
}

// Read the JSON records included with server-rendered navigation. Never evaluate page scripts.
export function publishedCards(html: string, page: URL) {
  const $ = load(html);
  const campuses = new Map<string, CatalogLink>();
  const programs = new Map<string, CatalogEntry>();
  function officialLink(href: unknown) {
    const url = typeof href === "string" ? URL.parse(href, page) : null;
    return url?.origin === page.origin && url.pathname !== page.pathname ? url : null;
  }
  function collect(value: unknown) {
    if (!value || typeof value !== "object") return;
    const card = value as {
      title?: string; cards?: { ctaButtons?: { url?: string }[] };
      programmes?: { title?: string; cta?: { url?: string } }[];
    };
    if (typeof card.title === "string") {
      const campus = officialLink(card.cards?.ctaButtons?.[0]?.url);
      if (campus && /\b(college|institute|school|faculty|department)\b/i.test(card.title)) {
        campuses.set(campus.href, { title: card.title.trim(), url: campus.href, level: "General" });
      }
      if (Array.isArray(card.programmes)) {
        for (const program of card.programmes) {
          const url = officialLink(program?.cta?.url);
          const title = (card.programmes.length === 1 ? card.title : program?.title)?.trim();
          if (!url || !title) continue;
          const award = /^([BM])\.?\s*(?:Tech|Sc|Eng|Arch|BA|Pharm|Des)\b/i.exec(title);
          if (award) programs.set(url.href, { title, url: url.href, kind: "degree",
            level: award[1].toUpperCase() === "B" ? "Undergraduate" : "Graduate" });
        }
      }
    }
    for (const child of Object.values(value)) collect(child);
  }
  const chunks: string[] = [];
  $("script:not([src])").each((_, el) => {
    const match = /^self\.__next_f\.push\(([\s\S]*)\);?$/.exec($(el).text().trim());
    if (!match) return;
    try {
      const [type, body] = JSON.parse(match[1]);
      if (type === 1 && typeof body === "string") chunks.push(body);
    } catch { /* Other inline formats are not catalog records. */ }
  });
  for (const line of chunks.join("").split("\n")) {
    const record = /^[a-f\d]+:([\[{].*)$/i.exec(line);
    if (!record) continue;
    try { collect(JSON.parse(record[1])); } catch { /* Non-JSON stream record. */ }
  }
  return { campuses: [...campuses.values()], programs: [...programs.values()] };
}

export function campusSubjects(xml: string, source: URL, campuses: CatalogLink[]): CatalogEntry[] {
  const $ = load(xml, { xmlMode: true });
  const result = new Map<string, CatalogEntry>();
  $("url > loc").each((_, node) => {
    const degree = URL.parse($(node).text().trim(), source);
    if (!degree || degree.origin !== source.origin) return;
    const slug = degree.pathname.split("/").filter(Boolean).pop() ?? "";
    const campus = campuses.find(c => slug.endsWith("-" + new URL(c.url).pathname.split("/").filter(Boolean).pop()));
    if (!campus) return;
    // Slugs are search hints only. The institute page supplies the actual awards.
    const title = slug.replaceAll("-", " ");
    result.set(degree.href, { ...campus, title, campus: campus.title, kind: "subject" });
  });
  return [...result.values()];
}

function departmentLinks($: ReturnType<typeof load>, page: URL) {
  const departments: CatalogEntry[] = [];
  $("main dt, main .item-label").each((_, el) => {
    if (!/^department website:?$/i.test($(el).text().trim())) return;
    const href = $(el).next().find("a[href]").addBack("a[href]").first().attr("href");
    if (!href) return;
    const url = URL.parse(href, page);
    if (!url || !/^https?:$/.test(url.protocol) || url.href === page.href) return;
    const panel = $(el).parents().filter((_, node) => $(node).children("h2,h3,h4,summary").length > 0).first();
    const title = panel.children("h2,h3,h4,summary").first().text().trim();
    if (!title || panel.find(".item-label,dt").filter((_, child) => /^department website:?$/i.test($(child).text().trim())).length !== 1) return;
    url.protocol = "https:";
    departments.push({ title, department: title, url: url.href, level: "Graduate", kind: "subject" });
  });
  return departments;
}

export function catalogEntries(html: string, page: URL, level: string): CatalogEntry[] {
  const $ = load(html);
  const entries = new Map<string, CatalogEntry>();
  const japanese = japaneseProgram($("title").text(), page);
  if (japanese) entries.set(page.href, japanese);
  // Some catalog menus link each credential directly to its own program page.
  $("a[href]").each((_, el) => {
    const title = $(el).text().replace(/\s+/g, " ").trim();
    const award = /^([BM])\.?\s*Tech\.?\s+in\s+\S/i.exec(title);
    if (!award || title.length > 160 || unrelated.test(title)) return;
    const url = URL.parse($(el).attr("href")!, page);
    if (!url || url.origin !== page.origin || !/\/program(?:me)?s?\/[^/]+\/?$/i.test(url.pathname)) return;
    entries.set(url.href + title, { title, url: url.href, level: award[1].toUpperCase() === "B" ? "Undergraduate" : "Graduate", kind: "degree" });
  });
  $("nav, header, footer, aside, [role=navigation], [hidden]").remove();
  const main = $("main, [role=main], #content, article").first();
  const parent = page.pathname.replace(/\/$/, "") + "/";
  const scope = main.length ? main : $("body");
  const heading = $("h1").first().text().trim();
  const degreeText = (text: string) => text.replace(/\s+/g, " ").trim();
  // A program accordion can pair an award with a separate official detail link.
  scope.find(".card").each((_, card) => {
    const subject = degreeText($(card).find(".card-header .nav-accordion").first().text());
    const award = degreeText($(card).find(".card-header-body b").first().text());
    const href = $(card).find("a[href]").filter((_, link) => /view program details/i.test($(link).text())).first().attr("href");
    const url = href ? URL.parse(href.trim(), page) : null;
    if (!subject || !/^(?:Bachelor|Master|Doctor) of /i.test(award) || !url || url.protocol !== "https:") return;
    const title = subject + " — " + award;
    entries.set(url.href + title, { title, url: url.href, level: /^Bachelor\b/i.test(award) ? "Undergraduate" : "Graduate", kind: "degree" });
  });
  // Some catalogs put the degree in a column heading and link each offered degree with an X.
  scope.find("table").each((_, table) => {
    const rows = $(table).find("tr");
    const headers = rows.first().children().map((_, cell) => $(cell).text().trim()).get();
    if (!/^(?:major|program(?:me)?)$/i.test(headers[0] ?? "")) return;
    rows.slice(1).each((_, row) => {
      const cells = $(row).children();
      const name = degreeText(cells.first().text());
      if (!name) return;
      cells.each((column, cell) => {
        const link = $(cell).find("a[href]").first();
        const award = headers[column] ?? "";
        if (!/^X\**$/i.test(link.text().trim()) || !/^(?:[BM][A-Z./]+|PH\.?D\.?|J[DS]D?)$/.test(award)) return;
        const url = URL.parse(link.attr("href")!, page);
        if (!url || url.origin !== page.origin) return;
        const title = award.includes("/") ? name : name + " (" + award + ")";
        entries.set(url.href + title, { title, url: url.href, level: award.startsWith("B") ? "Undergraduate" : "Graduate", kind: "degree" });
      });
    });
  });
  // Some program detail pages state their exact awards in a Degrees Conferred row.
  scope.find("tr").each((_, row) => {
    if (!/^degrees conferred$/i.test($(row).children("th,td").first().text().trim())) return;
    $(row).children("td").first().find("p,li").each((_, award) => {
      const name = degreeText($(award).text());
      if (!credential.test(name) || name.length > 100) return;
      const title = heading + " — " + name;
      entries.set(page.href + title, { title, url: page.href, level: degreeLevel(name) === "Undergraduate" ? "Undergraduate" : "Graduate", kind: "degree" });
    });
  });
  // Department pages can publish multiple awards as plain text under a Degrees heading.
  scope.find("h2,h3,h4").each((_, el) => {
    if (!/^degrees(?: offered)?$/i.test($(el).text().trim())) return;
    const target = $(el).find("[aria-controls]").attr("aria-controls");
    const section = target ? $("[id]").filter((_, node) => node.attribs.id === target) : $(el).next();
    section.find("li,p,div").addBack().each((_, node) => {
      if ($(node).children("li,p,div,ul,ol").length) return;
      const award = degreeText($(node).text());
      if (!credential.test(award) || award.length > 150) return;
      const title = /\bin\b/i.test(award) ? award : heading + " — " + award;
      entries.set(page.href + title, { title, url: page.href, level, kind: "degree" });
    });
  });
  const subjects = /\bby subject\b|\bsubject areas\b/i.test($("h1").first().text()) || /subjects\/?$/.test(page.pathname);
  (main.length ? main : $("body")).find("a[href]").each((_, el) => {
    const titleNode = $(el).find(".title, .entryBlock-title").first();
    const title = (titleNode.length ? titleNode : $(el)).text().replace(/\s+/g, " ").trim();
    const url = URL.parse($(el).attr("href")!, page);
    if (!url || url.origin !== page.origin || url.pathname === page.pathname || !title || title.length > 200 || unrelated.test(title)) return;
    url.hash = "";
    const majorDetail = /^majors$/i.test(heading) && /\/(?:majordetail|majors)\//i.test(url.pathname);
    const programCard = titleNode.length > 0 && /\/graduate\/programs\/majors\/[^/]+\/?$/i.test(url.pathname)
      && /\b(?:master|doctoral)\b/i.test($(el).find(".keyword").text());
    const parentheticalAward = /\b(?:bachelor|master|doctoral|undergraduate|graduate)\b/i.test(page.pathname)
      && /\([BM][A-Za-z.]{1,8}\)$|\(Ph\.?D\.?\)$/i.test(title)
      && /\/programs?\//i.test(url.pathname);
    const degreeCard = $(el).hasClass("entryBlock") && /^(?:Bachelor|Master)\s+\S/i.test(title)
      && /\/(?:bachelor-college|graduate-school)\//i.test(url.pathname);
    const degree = credential.test(title) || majorDetail || parentheticalAward || degreeCard;
    const firstColumn = $(el).closest("td");
    const programRow = firstColumn.length > 0 && firstColumn.index() === 0
      && /^program(?:me)?$/i.test($(el).closest("table").find("tr").first().children().first().text().trim());
    if (/^(?:all |browse |search |find |apply |how to )|\b(?:admissions?|programmes?|programs?|courses)\s*$/i.test(title)) return;
    if (degree || programRow || programCard || (subjects && url.pathname.startsWith(parent))) {
      const awardLevel = degreeLevel(title);
      const inferredLevel = parentheticalAward ? /^\(B/i.test(title.match(/\([^()]+\)$/)?.[0] ?? "") ? "Undergraduate" : "Graduate"
        : degreeCard ? /^Bachelor\b/i.test(title) ? "Undergraduate" : "Graduate" : awardLevel;
      entries.set(url.href + title, { title, url: url.href, level: degree && inferredLevel !== "General" ? inferredLevel : level, kind: degree ? "degree" : "subject" });
    }
  });
  return [...entries.values(), ...(level === "Graduate" ? departmentLinks($, page) : [])];
}

export function inspectCatalogPage(html: string, page: URL) {
  const $ = load(html);
  $("script, style, [hidden]").remove();
  const heading = $("h1").first().text().trim();
  const japanese = japaneseProgram($("title").text(), page);
  const title = japanese?.title ?? (!heading || /^(welcome!?|home)$/i.test(heading)
    ? $("title").text().split(/[|–]/).map(s => s.trim()).find(s => catalogWords.test(s)) || heading
    : heading).trim();
  const links = new Map<string, { url: URL; label: string; score: number }>();
  $("a[href]").each((_, element) => {
    const anchor = $(element);
    const label = (anchor.text().trim() || anchor.attr("aria-label") || "").replace(/\s+/g, " ").trim();
    const url = URL.parse(anchor.attr("href")!, page);
    if (!url || !/^https?:$/.test(url.protocol) || !label || label.length > 110) return;
    url.protocol = "https:";
    url.hash = "";
    if (url.href === page.href || unrelated.test(label + " " + url.pathname.replace(/[-_/]/g, " "))) return;
    const specific = catalogWords.test(label);
    const graduateOffice = /^(?:office of )?graduate education$/i.test(label);
    const japaneseDirectory = japaneseStudyLevel(label, url.pathname);
    const datedCatalog = /^(?:undergraduate|graduate|postgraduate)(?:\s+20\d{2}(?:\s*[-–]\s*20\d{2})?)$/i.test(label)
      && /catalog\./i.test(url.hostname);
    if (!specific && !navigation.test(label) && !graduateOffice && !japaneseDirectory && !datedCatalog) return;
    const directory = /\b(catalog(?:ue)?|finder|browse|find|search|by subject|all degrees|all courses)\b/i.test(label);
    const level = degreeLevel(label + " " + url.pathname);
    const programIndex = /\bprograms\b/i.test(label) && /catalog/i.test(url.hostname)
      && /^(?:\/(?:undergraduate|graduate))?\/programs\/?$/.test(url.pathname);
    const indexLink = /^(?:degree charts|degree programs|master.s degrees)$/i.test(label);
    const score = programIndex ? 20 : japaneseDirectory || indexLink || datedCatalog || (graduateOffice && url.pathname === "/") ? 13 : specific ? 3 + Number(level !== "General") + (directory ? 4 : 0)
      : level !== "General" ? 4 : 1;
    if ((links.get(url.href)?.score ?? 0) < score) links.set(url.href, { url, label, score });
  });
  const catalogSearch = /\bcatalog(?:ue)?\b/i.test(title) && page.pathname === "/"
    && $("form").toArray().some(form => /search/i.test($(form).text() + $(form).attr("action")));
  $("nav, header, footer, aside, [role=navigation]").remove();
  const content = $("main, [role=main], article, #content").first();
  const bodyLinks = (content.length ? content : $("body")).find("a[href]");
  const studyLinks = bodyLinks.toArray()
    .filter(el => /\b(engineering|science|studies|history|business|arts|chemistry|physics|biology|mathematics|design|medicine|economics|architecture|informatics|computing|law)\b/i.test($(el).text()));
  const subjectLinks = new Set(studyLinks.map(el => $(el).attr("href")));
  const directoryLinks = bodyLinks.toArray().map(el => $(el).text().trim())
    .filter(label => catalogWords.test(label) && !unrelated.test(label));
  const degreeMatrix = $("table").toArray().some(table => {
    const headers = $(table).find("tr").first().children();
    return /^major$/i.test(headers.first().text().trim()) && headers.length >= 2
      && $(table).find("td a[href]").toArray().some(el => /^X\**$/i.test($(el).text().trim()));
  });
  const hasDirectory = catalogSearch || degreeMatrix || subjectLinks.size >= 3
    || (degreeLevel(title) === "Graduate" && departmentLinks($, page).length >= 2)
    || directoryLinks.some(label => /\b(browse|finder|search|by subject|a-z)\b/i.test(label))
    || ["Undergraduate", "Graduate"].every(level => directoryLinks.some(label => degreeLevel(label) === level));
  return { title, verified: !!japanese || (catalogWords.test(title) && !unrelated.test(title) && hasDirectory),
    links: [...links.values()].sort((a, b) => b.score - a.score) };
}

// Pin the HTTPS connection to a public IPv4 address, including on redirects.
async function readPage(url: URL, signal: AbortSignal) {
  if (url.protocol !== "https:" || url.port || url.username || url.password) throw Error("Invalid destination");
  const { address } = await lookup(url.hostname, { family: 4 });
  const [a, b] = address.split(".").map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && [0, 168].includes(b))
    || (a === 100 && b >= 64 && b <= 127) || (a === 198 && [18, 19].includes(b))) throw Error("Non-public address");
  return new Promise<{ status: number; body: string; redirect?: string }>((resolve, reject) => {
    const req = get(url, {
      family: 4, agent: false, signal, lookup: (_host, _options, cb) => cb(null, address, 4),
      headers: { "User-Agent": bot + "/1.0", Accept: "text/html,text/plain" },
    }, res => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("error", reject);
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 2_000_000) req.destroy(Error("Page too large"));
        else chunks.push(chunk);
      });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString(), redirect: res.headers.location }));
    });
    req.on("error", reject);
  });
}

function catalogReader(deadline: AbortSignal) {
  const rules = new Map<string, ReturnType<typeof robotsParser>>();
  const lastVisit = new Map<string, number>();
  async function visit(url: URL, redirects = 0): Promise<{ body: string; url: URL }> {
    const signal = AbortSignal.any([deadline, AbortSignal.timeout(7000)]);
    let policy = rules.get(url.origin);
    if (!policy) {
      const robots = new URL("/robots.txt", url);
      let response = await readPage(robots, signal);
      let rulesUrl = robots;
      for (let hops = 0; response.status >= 300 && response.status < 400 && response.redirect && hops < 5; hops++) {
        rulesUrl = new URL(response.redirect, rulesUrl);
        response = await readPage(rulesUrl, signal);
      }
      if (response.status !== 200 && response.status !== 404 && response.status !== 410) throw Error("Robots unavailable");
      policy = robotsParser(robots.href, response.status === 200 ? response.body : "");
      rules.set(url.origin, policy);
      lastVisit.set(url.origin, Date.now());
    }
    if (policy.isAllowed(url.href, bot) === false) throw Error("Excluded by robots");
    const delay = Math.max(1, policy.getCrawlDelay(bot) || 0) * 1000;
    await pause(Math.max(0, (lastVisit.get(url.origin) ?? 0) + delay - Date.now()), undefined, { signal });
    lastVisit.set(url.origin, Date.now());
    const response = await readPage(url, signal);
    if (response.status >= 300 && response.status < 400 && response.redirect && redirects < 3) {
      return visit(new URL(response.redirect, url), redirects + 1);
    }
    if (response.status !== 200) throw Error("Page unavailable");
    return { url, body: response.body };
  }
  return { visit, sitemaps: (url: URL): string[] => rules.get(url.origin)?.getSitemaps() ?? [] };
}

export function departmentDegrees(html: string, page: URL, department: string): CatalogEntry[] {
  const $ = load(html);
  const degrees = new Map<string, CatalogEntry>();
  $("a[href]").each((_, el) => {
    const label = $(el).text().replace(/\s+/g, " ").trim();
    const award = /^(MS|MSc|MEng|PhD|MBA|MA)\s+(?:degree|program(?:me)?)\b/i.exec(label);
    const url = URL.parse($(el).attr("href")!, page);
    if (!award || !url || url.origin !== page.origin || url.pathname === page.pathname || unrelated.test(label)
      || /\b(?:forms?|polic(?:y|ies)|handbook|exams?|funding|admissions?)\b/i.test(label)) return;
    const title = department + " — " + label;
    if (!degrees.has(url.href)) degrees.set(url.href, { title, url: url.href, level: "Graduate", kind: "degree" });
  });
  return [...degrees.values()];
}

export async function subjectDegrees(url: string, level: string, department?: string, campus?: string) {
  const { visit } = catalogReader(AbortSignal.timeout(9000));
  const page = await visit(new URL(url));
  if (campus) return publishedCards(page.body, page.url).programs.map(entry => ({ ...entry, title: entry.title + " — " + campus }));
  if (department) return departmentDegrees(page.body, page.url, department);
  return catalogEntries(page.body, page.url, level).filter(entry => entry.kind === "degree");
}

export async function discoverCatalogs(website: string) {
  const home = new URL(website);
  home.protocol = "https:";
  const deadline = AbortSignal.timeout(25_000);
  const { visit, sitemaps } = catalogReader(deadline);
  const first = await visit(home);
  const root = inspectCatalogPage(first.body, first.url);
  const queue = root.links.map(link => ({ ...link, depth: 1 }));
  const seen = new Set([first.url.href]);
  const catalogs: CatalogLink[] = [];
  const entries: CatalogEntry[] = [];
  if (root.verified) entries.push(...catalogEntries(first.body, first.url, degreeLevel(root.title)));
  if (root.verified) catalogs.push({ url: first.url.href, title: root.title, level: degreeLevel(root.title) });
  let failed = false;
  if (!queue.length && !root.verified) {
    const { campuses } = publishedCards(first.body, first.url);
    const sitemap = sitemaps(first.url).map(s => URL.parse(s)).find(url => url?.origin === first.url.origin);
    if (campuses.length && sitemap) {
      try {
        const map = await visit(sitemap);
        const $ = load(map.body, { xmlMode: true });
        const child = $("sitemap > loc").toArray().map(node => URL.parse($(node).text().trim(), map.url))
          .find(url => url?.origin === first.url.origin && /program(?:me)?s?|degrees/i.test(url.pathname));
        const listing = child ? await visit(child) : map;
        const subjects = campusSubjects(listing.body, listing.url, campuses);
        entries.push(...subjects);
        const indexed = new Set(subjects.map(subject => subject.url));
        const listed = load(listing.body, { xmlMode: true });
        const directory = listed("url > loc").toArray().map(node => URL.parse(listed(node).text().trim(), listing.url))
          .find(url => url?.origin === first.url.origin && /\/program(?:me)?s\/?$/i.test(url.pathname));
        if (directory && indexed.size) catalogs.push({ title: "Programs", url: directory.href, level: "General" });
        else catalogs.push(...campuses.filter(c => indexed.has(c.url)));
      } catch { failed = true; }
    }
  }
  for (let pages = 0; queue.length && pages < 8 && !deadline.aborted;) {
    const priority = (link: typeof queue[number]) => {
      const level = degreeLevel(link.label + " " + link.url.pathname);
      const covered = level !== "General" && catalogs.some(entry => entry.level === level);
      const directDirectory = link.depth === 1 && /^(?:explore |discover )?(?:(?:undergraduate )?majors|graduate programs)$/i.test(link.label);
      return link.score + (directDirectory && !covered ? 6 : 0) - (covered ? 6 : 0);
    };
    queue.sort((a, b) => priority(b) - priority(a));
    const candidate = queue.shift()!;
    if (seen.has(candidate.url.href)) continue;
    seen.add(candidate.url.href);
    pages++;
    try {
      const page = await visit(candidate.url);
      const parsed = inspectCatalogPage(page.body, page.url);
      if (parsed.verified && !catalogs.some(link => link.url === page.url.href)) {
        catalogs.push({ url: page.url.href, title: parsed.title, level: degreeLevel(parsed.title + " " + candidate.label + " " + page.url.pathname) });
        entries.push(...catalogEntries(page.body, page.url, catalogs[catalogs.length - 1].level));
      }
      if (candidate.depth < 5) {
        queue.push(...parsed.links.map(link => ({ ...link, depth: candidate.depth + 1 })));
      }
      if (entries.some(link => link.level === "Undergraduate") && entries.some(link => link.level === "Graduate")
        && !queue.some(link => link.score >= 13 && !seen.has(link.url.href))) break;
    } catch { failed = true; }
  }
  return { catalogs, entries, partial: failed || deadline.aborted || queue.length > 0 };
}

function programMatches(name: string, query: string) {
  const title = name.toLowerCase();
  if (title.includes(query)) return true;
  // Match compound short names such as AeroAstro against successive word prefixes.
  const words = title.split(/[^a-z]+/).filter(word => word.length >= 3 && word !== "and");
  for (let i = 1; i < words.length; i++) {
    for (let split = 3; split <= query.length - 3; split++) {
      if (words[i - 1].startsWith(query.slice(0, split)) && words[i].startsWith(query.slice(split))) return true;
    }
  }
  return false;
}

export async function searchCatalogPrograms(index: Awaited<ReturnType<typeof discoverCatalogs>>, query: string, getSubject = subjectDegrees) {
  query = query.trim().toLowerCase();
  const programs = new Map<string, CatalogLink>();
  const subjects = new Map<string, CatalogEntry>();
  for (const entry of index.entries) {
    const name = entry.title.toLowerCase();
    if (entry.kind === "degree" && programMatches(name, query)) programs.set(entry.url + entry.title, entry);
    if (entry.kind === "subject" && (programMatches(name, query) || query.includes(name))) subjects.set(entry.url, entry);
  }
  let partial = index.partial;
  const groups = [...subjects.values()].sort((a, b) =>
    Number(b.title.toLowerCase().startsWith(query)) - Number(a.title.toLowerCase().startsWith(query))
    || a.title.localeCompare(b.title));
  for (const group of groups.slice(0, 4)) {
    try {
      for (const degree of await getSubject(group.url, group.level, group.department, group.campus)) {
        if (programMatches(degree.title, query)) programs.set(degree.url + degree.title, degree);
      }
    } catch { partial = true; }
  }
  return { programs: [...programs.values()], partial };
}

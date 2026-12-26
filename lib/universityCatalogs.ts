import { load, type CheerioAPI } from "cheerio";
import type { AnyNode } from "domhandler";
import robotsParser from "robots-parser";
import { lookup } from "node:dns/promises";
import { Agent, request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { setTimeout as pause } from "node:timers/promises";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

const bot = "LaunchpadCatalogBot";
const MAX_PAGE_BYTES = 2_000_000;
const MAX_API_BYTES = 4_000_000;
const REQUEST_TIMEOUT_MS = 6500;
const DISCOVERY_DEADLINE_MS = 18_000;
const DISCOVERY_MAX_PAGES = 14;
const DISCOVERY_CONCURRENCY = 4;
const DEFAULT_POLITE_DELAY_MS = 100;
const MAX_CRAWL_DELAY_MS = 8000;
const ROBOTS_CACHE_TTL_MS = 60 * 60 * 1000;
const ROBOTS_CACHE_MAX = 500;

const catalogWords = /\b(catalog(?:ue)?s?|programmes?|programs?|degrees?|majors|minors|courses|course of study|fields of study|areas of study|course finder|program finder|programme finder|programme guide|choose your programme|study options?|find a study option|academic offerings|degree charts|programkatalog(?:en)?|masterprogram|kandidatprogram|hitta(?:[- ]alla)?[- ](?:master)?program|program-och-kurser|onderwijsaanbod|opleidingen|studieng[äa]nge|studienangebot|formations?|corsi di studio|offerta formativa|titulaciones|cursos|gradua[çc][ãa]o|p[óo]s-gradua[çc][ãa]o|all (?:bachelors?|masters?|studies|study programmes)|division programs|majors\s*(?:&|and)\s*(?:programs|certificates))\b|\bchoosing a major\b|\bfind a (?:course|program(?:me)?|master'?s? programme)\b/i;
const multilingualCatalogWords = /(学部|大学院|修士課程|博士(?:後期)?課程|専攻|学科|学位|학부|대학원|학과|전공)/;
const unrelated = /\b(news|events?|articles?|seminars?|archives?|glossary|policies|requirements|fees|fee-based|tuition|deadlines?|scholarships?|funding|progression|foundation|pathway|nondegree|non-degree|short courses?|continuing education|professional development|lifelong|executive education|mooc|free online courses|course schedule|course descriptions|workshops?|conferences?|webinars?|study abroad|exchange|erasmus|helmholtz|eu-programme|research-project|verbuende|sustainability-education|summer school|athletics|sports|housing|dining|parking|alumni|careers?|jobs?|donate|giving|press|media|blog|privacy|cookie|accessibility|login|portal|library|shibboleth)\b/i;
const navigation = /^(?:academics?|education|study(?: with us| at .+| options)?|studies(?: at .+)?|admissions?|undergraduate(?: study| admissions| education| school)?|graduate(?: study| admissions| education| school)?|postgraduate(?: study| admissions| education)?|master'?s?(?: degrees?| study| studies| programs?| programmes?)?|bachelor'?s?(?: degrees?| study| studies| programs?| programmes?)?|phd(?: programs?| study)?|doctoral(?: programs?| study| studies)?|taught programmes|research programmes|future students|prospective students|utbildning|studium|ensino|didattica|learn)$/i;
const credential = /\b(?:B\.?\s?Sc\.?R?|B\.?\s?Eng\.?|B\.?\s?Tech\.?|B\.?\s?A\.?\s?Sc\.?|B\.?\s?S\.?\s?E\.?|B\.?\s?S\.?\s?N\.?|B\.?\s?F\.?\s?A\.?|B\.?\s?B\.?\s?A\.?|B\.?\s?Ed\.?|B\.?\s?E\.?|B\.?\s?A\.?|B\.?\s?S\.?|S\.?\s?B\.?|M\.?\s?Sc\.?R?|M\.?\s?Eng\.?|M\.?\s?Tech\.?|M\.?\s?A\.?\s?Sc\.?|M\.?\s?S\.?\s?E\.?|M\.?\s?S\.?\s?N\.?|M\.?\s?S\.?\s?W\.?|M\.?\s?B\.?\s?A\.?|M\.?\s?B\.?\s?An\.?|M\.?\s?Phil\.?|M\.?\s?Arch\.?|M\.?\s?Fin\.?|M\.?\s?C\.?\s?P\.?|M\.?\s?P\.?\s?H\.?|M\.?\s?P\.?\s?A\.?|M\.?\s?P\.?\s?P\.?|M\.?\s?F\.?\s?A\.?|M\.?\s?Ed\.?|M\.?\s?Des\.?|M\.?\s?Res\.?|M\.?\s?Mus\.?|M\.?\s?A\.?|M\.?\s?S\.?|S\.?\s?M\.?|Ph\.?\s?D\.?|D\.?\s?Phil\.?|Sc\.?\s?D\.?|Eng\.?\s?D\.?|Ed\.?\s?D\.?|Pharm\.?\s?D\.?|M\.?\s?D\.?|J\.?\s?D\.?|LL\.?\s?[BM]\.?|PgDip|PGCert)\b|\b(?:Bachelor|Master|Doctor)(?:'s|s)?\s+of\s+\w|\b(?:Bachelor|Master)(?:'s)?\s+(?:in|degree)\b|\bDoctorate\b/i;
const credentialStrict = /\b(?:BSc|BEng|BAcc|BDS|BVMS|BA|BFA|BBA|BTech|BE|SB|BS|BEd|BSN|BASc|BSE|MA|MAnth|MBChB|MChem|MEng|MLitt|MScR?|MSci|MS|SM|MBA|MPhil|MTech|MArch|MFin|MCP|MBAn|MASc|MSE|MSN|MSW|MPH|MPA|MPP|MFA|MEd|MDes|MRes|MMus|PhD|DPhil|ScD|EngD|EdD|PharmD|MD|JD|LL[BM]|PgDip|PGCert)\b|\b(?:B|M)\.\s?(?:S|A|Sc|Eng|Tech|Phil|Arch|Ed|Des|Res|S\.E|A\.Sc)\.?|\bPh\.\s?D\.?|\bD\.\s?Phil\.?|\bS\.\s?M\.?|\bSc\.\s?D\.?|\bEd\.\s?D\.?|\bLL\.\s?[BM]\.?|\b(?:Bachelor|Master|Doctor)(?:'s|’s)?\s+of\s+\w|\b(?:Bachelor|Master|Doctoral)(?:'s|’s)?\s+Program(?:me)?\b/i;
const programPathHint = /\/(?:program(?:me)?s?|majors?|degrees?|courses?|cursos|find-a-study-option|study-options|academic-programs|graduate-schools|undergraduate\/degrees|postgraduate\/(?:taught|research)|studiengaenge|studiengangbeschreibung|studienangebot|study-options\/programs|academics\/programs|course-finder|degree-programs|qualifications|formations|opleidingen\/(?:bachelors?|masters?)|opleidingen)\/[^/]+/i;
const catalogSubdomainHint = /^(?:catalog|catalogue|bulletins?|calendar|courses|study|grad|graduate|undergraduate|programs?|degrees?|admissions|admit|future-students|onderwijsaanbod|you|comvest|prg|prpg|guide|bese|cemse|pse)\./i;
const noisyPathHint = /\/(?:research|forschung|forschen|about(?:-us)?|news|events?|spotlight|blog|press|media|sustainability|people|staff|faculty-directory|alumni|careers?|jobs?|library|giving|donate|contact|legal|privacy|pce|fee-based|admission-services|studyabroad|how-to-apply)\//i;
const genericProgramLabel = /^(?:all |browse |search |find |explore |discover |view |see |apply |how to |learn more|read more|more info|click here|details|go to )|^(?:more|next|previous|back|home|menu|filter|reset|clear|undergraduate|graduate|postgraduate|bachelor'?s?|master'?s?|phd|doctoral|degrees?|programs?|programmes?|majors?|courses?|you are on page.*)$|\b(?:admissions?|programmes?|programs?|courses)\s*$/i;
const blockedThirdPartyHosts = /(?:^|\.)(?:terradotta\.com|symplicity\.com|coursera\.org|edx\.org|youtube\.com|youtu\.be|linkedin\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|tiktok\.com|wikipedia\.org|google\.com|apple\.com|microsoft\.com|zoom\.us|vimeo\.com)$/i;
const multiPartTlds = new Set([
  "ac.uk", "gov.uk", "co.uk", "org.uk",
  "edu.au", "com.au", "gov.au", "org.au",
  "ac.jp", "ne.jp", "co.jp", "or.jp", "go.jp",
  "ac.in", "edu.in", "res.in", "gov.in", "nic.in", "co.in",
  "edu.sg", "com.sg", "gov.sg",
  "ac.nz", "co.nz", "govt.nz",
  "ac.za", "edu.za", "gov.za",
  "edu.cn", "ac.cn", "com.cn", "gov.cn",
  "ac.kr", "re.kr", "go.kr", "or.kr",
  "edu.tw", "gov.tw", "org.tw",
  "edu.br", "gov.br", "com.br",
  "edu.my", "gov.my",
  "edu.eg", "gov.eg",
  "edu.tr", "gov.tr",
  "edu.hk", "gov.hk",
  "edu.mx", "gob.mx",
  "edu.ar", "gob.ar",
  "edu.co", "gov.co",
  "edu.pe", "edu.ph", "edu.pk", "edu.sa", "edu.qa", "edu.vn", "ac.th", "ac.il", "ac.id", "ac.ae", "ac.at", "ac.be", "ac.ir", "ac.ke",
]);
const trackingParams = /^(?:utm_\w+|fbclid|gclid|msclkid|ucam-ref|mc_cid|mc_eid|_ga|_gl)$/i;

const degreeLevel = (text: string) => {
  const undergrad = /\b(undergraduate|bachelor'?s?|bachelors|majors|b\.?\s?sc\.?|b\.?\s?eng\.?|b\.?\s?tech\.?|b\.?\s?a\.?|b\.?\s?s\.?|s\.?\s?b\.?|b\.?\s?f\.?\s?a\.?|b\.?\s?b\.?\s?a\.?|b\.?\s?ed\.?|b\.?\s?e\.?|b\.?\s?a\.?\s?sc\.?)\b/i.test(text);
  const grad = /\b(graduate|postgraduate|master'?s?|masters|doctoral|doctorate|phd|ph\.?\s?d\.?|d\.?\s?phil\.?|m\.?\s?sc\.?|m\.?\s?eng\.?|m\.?\s?tech\.?|m\.?\s?s\.?|m\.?\s?a\.?|s\.?\s?m\.?|m\.?\s?b\.?\s?a\.?|m\.?\s?phil\.?|m\.?\s?arch\.?|m\.?\s?a\.?\s?sc\.?|m\.?\s?res\.?|sc\.?\s?d\.?|ed\.?\s?d\.?|ll\.?\s?m\.?)\b/i.test(text);
  if (undergrad && !grad) return "Undergraduate";
  if (grad && !undergrad) return "Graduate";
  return "General";
};

import { type CatalogLink, matchAndRankPrograms, programScore } from "./programMatch.ts";

export type { CatalogLink };
export type CatalogEntry = CatalogLink & { kind: "degree" | "subject"; department?: string; campus?: string };
export type CatalogIndex = { catalogs: CatalogLink[]; entries: CatalogEntry[]; partial: boolean };

function registrableDomain(hostname: string) {
  const parts = hostname.toLowerCase().replace(/\.$/, "").split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const lastTwo = parts.slice(-2).join(".");
  if (multiPartTlds.has(lastTwo) && parts.length >= 3) return parts.slice(-3).join(".");
  return lastTwo;
}

export function sameInstitutionDomain(candidate: URL, root: URL) {
  if (candidate.origin === root.origin) return true;
  if (blockedThirdPartyHosts.test(candidate.hostname)) return false;
  return registrableDomain(candidate.hostname) === registrableDomain(root.hostname);
}

function normalizeUrlKey(url: URL) {
  const copy = new URL(url.href);
  copy.protocol = "https:";
  copy.hash = "";
  for (const key of [...copy.searchParams.keys()]) {
    if (trackingParams.test(key)) copy.searchParams.delete(key);
  }
  copy.searchParams.sort();
  return copy.href;
}

function spacedText($: CheerioAPI, node: AnyNode) {
  const parts: string[] = [];
  function walk(current: AnyNode) {
    if (current.type === "text") {
      const value = current.data;
      if (value) parts.push(value);
      return;
    }
    if (current.type === "tag") {
      if (current.name === "script" || current.name === "style" || current.name === "svg") return;
      const isBreak = /^(?:div|p|span|br|h[1-6]|li|dt|dd|td|th|small|strong|em|b|i|label|section|article)$/.test(current.name);
      if (isBreak) parts.push(" ");
      for (const child of current.children ?? []) walk(child);
      if (isBreak) parts.push(" ");
    }
  }
  walk(node);
  return parts.join("").replace(/\s+/g, " ").trim();
}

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

function jsonLdPrograms(html: string, page: URL, fallbackLevel: string): CatalogEntry[] {
  const $ = load(html);
  const found = new Map<string, CatalogEntry>();
  function visit(node: unknown) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    const rawType = obj["@type"];
    const types = Array.isArray(rawType) ? rawType.map(String) : typeof rawType === "string" ? [rawType] : [];
    const isProgram = types.some(t => /^EducationalOccupationalProgram$/i.test(t));
    if (isProgram) {
      const name = typeof obj.name === "string" ? obj.name.replace(/\s+/g, " ").trim() : "";
      const rawUrl = typeof obj.url === "string" ? obj.url : "";
      const url = rawUrl ? URL.parse(rawUrl, page) : null;
      const safeUrl = url && /^https?:$/.test(url.protocol) && sameInstitutionDomain(url, page) ? url : page;
      safeUrl.protocol = "https:";
      safeUrl.hash = "";
      if (name && name.length >= 3 && name.length <= 180 && !unrelated.test(name)) {
        const award = typeof obj.educationalCredentialAwarded === "string"
          ? obj.educationalCredentialAwarded
          : typeof obj.programType === "string" ? obj.programType : "";
        const title = award && !name.toLowerCase().includes(award.toLowerCase()) ? `${name} (${award})` : name;
        const level = degreeLevel(award + " " + title);
        found.set(safeUrl.href + title, {
          title,
          url: safeUrl.href,
          level: level !== "General" ? level : fallbackLevel,
          kind: "degree",
        });
      }
    }
    if (Array.isArray(obj.itemListElement)) visit(obj.itemListElement);
    if (obj.item) visit(obj.item);
    if (Array.isArray(obj["@graph"])) visit(obj["@graph"]);
    if (Array.isArray(obj.hasOfferCatalog)) visit(obj.hasOfferCatalog);
  }
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text().trim();
    if (!raw) return;
    try { visit(JSON.parse(raw)); } catch { /* Ignore malformed JSON-LD blocks. */ }
  });
  return [...found.values()];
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
      const genericName = typeof (value as { name?: string }).name === "string" ? (value as { name: string }).name.trim() : "";
      const genericHref = (value as { url?: unknown }).url;
      if (genericName && typeof genericHref === "string" && genericName.length >= 3 && genericName.length <= 160 && !unrelated.test(genericName)) {
        const gUrl = officialLink(genericHref);
        if (gUrl && /\/(?:graduate-schools|academic-programs|programmes|programs)\/[^/]+/i.test(gUrl.pathname) && !noisyPathHint.test(gUrl.pathname)) {
          const cleanName = genericName.replace(/\.$/, "");
          const inferred = degreeLevel(cleanName + " " + gUrl.pathname);
          programs.set(gUrl.href, {
            title: cleanName,
            url: gUrl.href,
            kind: "degree",
            level: inferred !== "General" ? inferred : /graduate-schools/i.test(gUrl.pathname) ? "Graduate" : "General",
          });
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

function sitemapCatalogHints(xml: string, source: URL): { url: URL; label: string; score: number }[] {
  const $ = load(xml, { xmlMode: true });
  const hints = new Map<string, { url: URL; label: string; score: number }>();
  $("url > loc").each((_, node) => {
    const raw = $(node).text().trim();
    const url = URL.parse(raw, source);
    if (!url || !/^https?:$/.test(url.protocol) || !sameInstitutionDomain(url, source)) return;
    url.protocol = "https:";
    url.hash = "";
    const path = url.pathname.toLowerCase();
    if (noisyPathHint.test(path) || unrelated.test(path.replace(/[-_/]/g, " "))) return;
    const isIndex = /\/(?:undergraduate|graduate|postgraduate|academics|study|education)?\/?(?:programs?|programmes?|degrees?|majors?|courses?|catalog(?:ue)?|studiengaenge)\/?$/i.test(path);
    if (!isIndex) return;
    const depth = url.pathname.split("/").filter(Boolean).length;
    if (depth > 4) return;
    const label = url.pathname.split("/").filter(Boolean).join(" ").replace(/[-_]/g, " ");
    const score = 14 - depth + (degreeLevel(path) !== "General" ? 2 : 0) + (catalogSubdomainHint.test(url.hostname) ? 3 : 0);
    if ((hints.get(url.href)?.score ?? 0) < score) hints.set(url.href, { url, label, score });
  });
  return [...hints.values()].sort((a, b) => b.score - a.score).slice(0, 6);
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

// Extract URL-encoded hydration state (e.g. window.__compressedApplicationStore__) without evaluating scripts.
export function compressedStorePrograms(html: string, page: URL): CatalogEntry[] {
  const match = /window\.__compressedApplicationStore__\s*=\s*"([^"]+)"/.exec(html);
  if (!match) return [];
  try {
    const data = JSON.parse(decodeURIComponent(match[1])) as {
      language?: string;
      thisHostBaseUrl?: string;
      programmes?: [string, Record<string, { programmeCode?: string; title?: string; educationalLevel?: string }[]>][];
    };
    if (!Array.isArray(data.programmes)) return [];
    const base = URL.parse(data.thisHostBaseUrl || page.origin) ?? page;
    const langParam = data.language ? `?l=${encodeURIComponent(data.language)}` : "";
    const out = new Map<string, CatalogEntry>();
    for (const bucket of data.programmes) {
      if (!Array.isArray(bucket) || typeof bucket[1] !== "object" || !bucket[1]) continue;
      for (const [cycle, list] of Object.entries(bucket[1])) {
        if (!Array.isArray(list)) continue;
        for (const prog of list) {
          const code = prog?.programmeCode?.trim();
          const title = prog?.title?.replace(/\s+/g, " ").trim();
          if (!code || !title) continue;
          const level = /first/i.test(prog.educationalLevel ?? "") || cycle === "first" ? "Undergraduate"
            : /(?:second|third|master|doctor|phd)/i.test(prog.educationalLevel ?? "") || cycle === "second" || cycle === "third" ? "Graduate"
              : "General";
          const url = new URL(`/student/kurser/program/${encodeURIComponent(code)}${langParam}`, base);
          url.protocol = "https:";
          out.set(url.href + "\0" + title, { title, url: url.href, level, kind: "degree" });
        }
      }
    }
    return [...out.values()];
  } catch {
    return [];
  }
}

// Detect public OpenSearch/Elasticsearch programme-guide SPAs (e.g. KU Leuven onderwijsaanbod).
function openSearchConfig(html: string, page: URL) {
  const tag = /<home-search\b[\s\S]{0,4000}?>/i.exec(html)?.[0];
  if (!tag) return null;
  const esindex = /\besindex=["']([a-z0-9_-]{1,20})["']/i.exec(tag)?.[1];
  const year = /\byear=["'](\d{4})["']/i.exec(tag)?.[1];
  if (!esindex || !year) return null;
  const locale = /\blocale=["']([a-z]{1,5})["']/i.exec(tag)?.[1] || "e";
  const instMatch = /&quot;id&quot;\s*:\s*\[\s*(\d+)\s*\]|"id"\s*:\s*\[\s*(\d+)\s*\]/.exec(tag);
  const institutionId = instMatch?.[1] ?? instMatch?.[2] ?? "";
  const apiUrl = new URL(`/api/${esindex}${year}/_search`, page.origin);
  return { apiUrl, institutionId, locale, origin: page.origin };
}

function parseOpenSearchPrograms(jsonText: string, origin: string, locale: string): CatalogEntry[] {
  try {
    const data = JSON.parse(jsonText) as {
      hits?: {
        hits?: {
          _source?: {
            enQualificationDegreeLevel?: string;
            qualificationLanguageSet?: {
              qualificationLangu?: string;
              qualificationTitleSet?: { description?: string }[];
            }[];
            programSet?: { programId?: string; inProgramGuide?: string }[];
          };
        }[];
      };
    };
    const hits = data.hits?.hits ?? [];
    const out = new Map<string, CatalogEntry>();
    for (const hit of hits) {
      const src = hit._source;
      if (!src) continue;
      const levelRaw = src.enQualificationDegreeLevel ?? "";
      // Skip non-degree micro-credentials/certificates to keep search crisp.
      if (/micro-?credential|certificate|postgraduate certificate/i.test(levelRaw)) continue;
      const langs = src.qualificationLanguageSet ?? [];
      const enTitle = langs.find(l => l.qualificationLangu === "EN")?.qualificationTitleSet?.[0]?.description?.trim();
      const title = (enTitle || langs[0]?.qualificationTitleSet?.[0]?.description?.trim() || "").replace(/\s+/g, " ");
      const pid = src.programSet?.find(p => p.inProgramGuide === "True")?.programId ?? src.programSet?.[0]?.programId;
      if (!title || !pid || !/^\d+$/.test(pid)) continue;
      const level = /bachelor/i.test(levelRaw) ? "Undergraduate"
        : /master|doctor|phd/i.test(levelRaw) ? "Graduate"
          : degreeLevel(title);
      const url = `${origin}/opleidingen/${encodeURIComponent(locale)}/SC_${pid}.htm`;
      out.set(url + "\0" + title, { title, url, level, kind: "degree" });
    }
    return [...out.values()];
  } catch {
    return [];
  }
}

export function catalogEntries(html: string, page: URL, level: string): CatalogEntry[] {
  // Parse <noscript> fallback HTML used by progressive-enhancement course catalogs.
  const $ = load(html, { scriptingEnabled: false });
  const entries = new Map<string, CatalogEntry>();
  const addEntry = (entry: CatalogEntry) => {
    const key = entry.url + "\0" + entry.title.toLowerCase();
    if (!entries.has(key)) entries.set(key, entry);
  };
  const japanese = japaneseProgram($("title").text(), page);
  if (japanese) addEntry(japanese);
  // Read structured JSON-LD, embedded server-rendered cards, and hydration stores if published.
  for (const entry of jsonLdPrograms(html, page, level)) addEntry(entry);
  for (const entry of publishedCards(html, page).programs) addEntry(entry);
  for (const entry of compressedStorePrograms(html, page)) addEntry(entry);
  // Some catalog menus link each credential directly to its own program page.
  $("a[href]").each((_, el) => {
    const title = $(el).text().replace(/\s+/g, " ").trim();
    const award = /^([BM])\.?\s*Tech\.?\s+in\s+\S/i.exec(title);
    if (!award || title.length > 160 || unrelated.test(title)) return;
    const url = URL.parse($(el).attr("href")!, page);
    if (!url || url.origin !== page.origin || !/\/program(?:me)?s?\/[^/]+\/?$/i.test(url.pathname)) return;
    addEntry({ title, url: url.href, level: award[1].toUpperCase() === "B" ? "Undergraduate" : "Graduate", kind: "degree" });
  });
  $("nav, header, footer, aside, [role=navigation], [hidden], script, style, svg").remove();
  const mainContainer = $("main, [role=main], #content, #contentMain, .content-main").first();
  const singleArticle = !mainContainer.length && $("article").length === 1 ? $("article").first() : null;
  const parent = page.pathname.replace(/\/$/, "") + "/";
  const scope = mainContainer.length ? mainContainer : singleArticle ?? $("body");
  const heading = $("h1").first().text().replace(/\s+/g, " ").trim();
  const degreeText = (text: string) => text.replace(/\s+/g, " ").trim();
  const cleanCardTitle = (text: string) => {
    // Strip Auckland-style structured card prefixes: "Programme name: Bachelor of Arts Faculty: ...".
    const labeled = /^Programme name:\s*(.+?)(?:\s+Faculty:|$)/i.exec(text);
    if (labeled) return labeled[1].trim();
    // Strip leading metadata pipes like "English | 2 years | Full-time MSc Aerospace Engineering".
    if (!text.includes("|")) return text;
    const afterLastPipe = text.split("|").pop()?.trim() ?? text;
    const awardStart = /\b((?:B\.?\s?Sc\.?|M\.?\s?Sc\.?|B\.?\s?A\.?|M\.?\s?A\.?|B\.?\s?Eng\.?|M\.?\s?Eng\.?|Ph\.?\s?D\.?|Bachelor|Master|Doctor)\b.+)$/i.exec(afterLastPipe);
    return awardStart ? awardStart[1].trim() : text;
  };
  // A program accordion can pair an award with a separate official detail link.
  scope.find(".card").each((_, card) => {
    const subject = degreeText($(card).find(".card-header .nav-accordion").first().text());
    const award = degreeText($(card).find(".card-header-body b").first().text());
    const href = $(card).find("a[href]").filter((_, link) => /view program details/i.test($(link).text())).first().attr("href");
    const url = href ? URL.parse(href.trim(), page) : null;
    if (!subject || !/^(?:Bachelor|Master|Doctor) of /i.test(award) || !url || url.protocol !== "https:") return;
    const title = subject + " — " + award;
    addEntry({ title, url: url.href, level: /^Bachelor\b/i.test(award) ? "Undergraduate" : "Graduate", kind: "degree" });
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
        if (!url || !sameInstitutionDomain(url, page)) return;
        url.protocol = "https:";
        const title = award.includes("/") ? name : name + " (" + award + ")";
        addEntry({ title, url: url.href, level: award.startsWith("B") ? "Undergraduate" : "Graduate", kind: "degree" });
      });
    });
  });
  // Some program detail pages state their exact awards in a Degrees Conferred row.
  scope.find("tr").each((_, row) => {
    if (!/^degrees conferred$/i.test($(row).children("th,td").first().text().trim())) return;
    $(row).children("td").first().find("p,li").each((_, award) => {
      const name = degreeText($(award).text());
      if (!credentialStrict.test(name) || name.length > 100) return;
      const title = heading + " — " + name;
      addEntry({ title, url: page.href, level: degreeLevel(name) === "Undergraduate" ? "Undergraduate" : "Graduate", kind: "degree" });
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
      if (!credentialStrict.test(award) || award.length > 150) return;
      const title = /\bin\b/i.test(award) ? award : heading + " — " + award;
      addEntry({ title, url: page.href, level, kind: "degree" });
    });
  });
  const subjects = /\bby subject\b|\bsubject areas\b/i.test(heading) || /subjects\/?$/.test(page.pathname);
  const isProgramListing = !subjects && !unrelated.test(heading) && (
    catalogWords.test(heading)
    || multilingualCatalogWords.test(heading)
    || /\/(?:programs?|programmes?|degrees?|majors?|courses?|studiengaenge)\/?$/i.test(page.pathname)
  );
  scope.find("a[href]").each((_, el) => {
    const rawHref = $(el).attr("href");
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("javascript:")) return;
    const titleNode = $(el).find(".title, .entryBlock-title, h1, h2, h3, h4").first();
    // Resolve generic card CTAs ("Explore Program") to their enclosing card heading.
    const rawAnchorLabel = (titleNode.length ? spacedText($, titleNode[0]) : spacedText($, el));
    if (/^explore program(?:me)?$/i.test(rawAnchorLabel)) {
      const cardHeading = $(el).closest("div, section, article, li").prevAll("h2, h3, h4").first().text()
        || $(el).parents().filter((_, node) => $(node).find("h2, h3, h4").length === 1).first().find("h2, h3, h4").first().text();
      const cleaned = cardHeading.replace(/\s+/g, " ").trim();
      const url = URL.parse(rawHref, page);
      if (cleaned && cleaned.length >= 3 && cleaned.length <= 160 && url && /^https?:$/.test(url.protocol) && sameInstitutionDomain(url, page)) {
        url.protocol = "https:";
        url.hash = "";
        addEntry({ title: cleaned, url: url.href, level: degreeLevel(cleaned + " " + url.pathname) !== "General" ? degreeLevel(cleaned + " " + url.pathname) : level, kind: "degree" });
      }
      return;
    }
    const rawTitle = rawAnchorLabel;
    const title = cleanCardTitle(rawTitle);
    const url = URL.parse(rawHref, page);
    if (!url || !/^https?:$/.test(url.protocol) || !sameInstitutionDomain(url, page)) return;
    url.protocol = "https:";
    url.hash = "";
    if (url.pathname === page.pathname && url.origin === page.origin) return;
    if (/\?(?:.*&)?(?:sortby|page|filter|filters|facet)=/i.test(url.search)) return;
    if (!title || title.length < 3 || title.length > 200 || unrelated.test(title)) return;
    if (/filterItem/i.test($(el).attr("class") ?? "")) return;
    if (genericProgramLabel.test(title)) return;

    const majorDetail = /^majors$/i.test(heading) && /\/(?:majordetail|majors)\//i.test(url.pathname);
    const programCard = titleNode.length > 0 && /\/graduate\/programs\/majors\/[^/]+\/?$/i.test(url.pathname)
      && /\b(?:master|doctoral)\b/i.test($(el).find(".keyword").text());
    const parentheticalAward = /\b(?:bachelor|master|doctoral|undergraduate|graduate|postgraduate)\b/i.test(page.pathname)
      && /\([BM][A-Za-z.\s]{1,10}\)$|\(Ph\.?\s?D\.?\)$|\(D\.?\s?Phil\.?\)$|\(S\.?\s?M\.?\)$/i.test(title)
      && /\/(?:program(?:me)?s?|courses?|degrees?|majors?)\//i.test(url.pathname);
    const degreeCard = $(el).hasClass("entryBlock") && /^(?:Bachelor|Master)\s+\S/i.test(title)
      && /\/(?:bachelor-college|graduate-school)\//i.test(url.pathname);
    const fullAnchorText = spacedText($, el);
    const hasCredential = credentialStrict.test(title) || (fullAnchorText.length <= 220 && credentialStrict.test(fullAnchorText));
    const displayTitle = !credentialStrict.test(title) && hasCredential && fullAnchorText.length <= 160 && !titleNode.length ? cleanCardTitle(fullAnchorText) : title;
    const isDirectProgramLink = isProgramListing && !programCard && programPathHint.test(url.pathname)
      && !noisyPathHint.test(url.pathname) && !unrelated.test(url.pathname.replace(/[-_/]/g, " "))
      && !/\?(?:.*&)?(?:filter|page|sort|search|query)=/i.test(url.search)
      && url.pathname.replace(/\/$/, "") !== page.pathname.replace(/\/$/, "");
    const degree = hasCredential || majorDetail || parentheticalAward || degreeCard || isDirectProgramLink;
    const firstColumn = $(el).closest("td");
    const tableHeader = $(el).closest("table").find("tr").first().children().first().text().trim();
    const programRow = firstColumn.length > 0 && firstColumn.index() === 0
      && /^(?:program(?:me)?|degree|major|course(?: of study)?|title|field of study)\b/i.test(tableHeader);
    if (degree || programRow || programCard || (subjects && url.origin === page.origin && url.pathname.startsWith(parent))) {
      const cardBadge = $(el).find(".badge").text().trim();
      const awardSource = (cardBadge ? cardBadge + " " : "") + (hasCredential ? fullAnchorText : displayTitle + " " + url.pathname.replace(/[-_/]/g, " "));
      const awardLevel = degreeLevel(awardSource);
      const inferredLevel = parentheticalAward
        ? /^\(B/i.test(displayTitle.match(/\([^()]+\)$/)?.[0] ?? "") ? "Undergraduate" : "Graduate"
        : degreeCard ? /^Bachelor\b/i.test(displayTitle) ? "Undergraduate" : "Graduate"
          : awardLevel;
      addEntry({
        title: displayTitle,
        url: url.href,
        level: degree && inferredLevel !== "General" ? inferredLevel : level,
        kind: programCard ? "subject" : degree ? "degree" : "subject",
      });
    }
  });
  return [...entries.values(), ...(level === "Graduate" ? departmentLinks($, page) : [])];
}

export function inspectCatalogPage(html: string, page: URL) {
  const $ = load(html, { scriptingEnabled: false });
  $("script, style, svg, [hidden]").remove();
  const pageLang = ($("html").attr("lang") ?? "").toLowerCase();
  const isNonEnglishPage = (Boolean(pageLang) && !pageLang.startsWith("en"))
    || /^\/(?:de|fr|nl|sv|it|es|pt|ja|ko|zh)(?:\/|\.html|$)/i.test(page.pathname);
  const heading = $("h1").first().text().replace(/\s+/g, " ").trim();
  const genericHeading = !heading || /^(?:welcome!?|home|navigation|skip to main content|undergraduate study|postgraduate study|graduate study)$/i.test(heading);
  const japanese = japaneseProgram($("title").text(), page);
  const title = japanese?.title ?? (genericHeading
    ? $("title").text().split(/[|–-]/).map(s => s.trim()).find(s => catalogWords.test(s) || multilingualCatalogWords.test(s)) || heading
    : heading).trim();
  const links = new Map<string, { url: URL; label: string; score: number }>();
  $("a[href]").each((_, element) => {
    const anchor = $(element);
    const label = (anchor.text().trim() || anchor.attr("aria-label") || anchor.attr("title") || "").replace(/\s+/g, " ").trim();
    const rawHref = anchor.attr("href");
    if (!rawHref) return;
    const url = URL.parse(rawHref, page);
    if (!url || !/^https?:$/.test(url.protocol) || !label || label.length > 110) return;
    if (blockedThirdPartyHosts.test(url.hostname) || /^studyabroad\./i.test(url.hostname)) return;
    url.protocol = "https:";
    url.hash = "";
    const sameDomain = sameInstitutionDomain(url, page);
    const key = normalizeUrlKey(url);
    if (key === normalizeUrlKey(page)) return;
    const pathText = url.pathname.replace(/[-_/]/g, " ");
    if (unrelated.test(label + " " + pathText)) return;
    // Follow English language switchers on non-English homepages (e.g. ETH, KTH, KU Leuven).
    const isEnglishSwitcher = isNonEnglishPage && sameDomain
      && /^(?:en|eng|english)$/i.test(label)
      && /^\/(?:en|english)(?:\/|\.html)?$/i.test(url.pathname);
    const specific = catalogWords.test(label) || multilingualCatalogWords.test(label);
    const graduateOffice = /^(?:office of )?graduate education$/i.test(label);
    const japaneseDirectory = japaneseStudyLevel(label, url.pathname);
    const datedCatalog = /^(?:undergraduate|graduate|postgraduate)(?:\s+20\d{2}(?:\s*[-–]\s*20\d{2})?)$/i.test(label)
      && /catalog|bulletin|calendar/i.test(url.hostname);
    const pathMatch = sameDomain && /\/(?:academics?|education|study|studies|studium|utbildning|programs?|programmes?|degrees?|majors?|courses?|catalog(?:ue)?|bulletins?|undergraduate|graduate|postgraduate|bachelors?|masters?|phd|studiengaenge|opleidingen|future-students)(?:\/|$)/i.test(url.pathname);
    if (!isEnglishSwitcher && !specific && !navigation.test(label) && !graduateOffice && !japaneseDirectory && !datedCatalog && !pathMatch) return;
    const directory = /\b(catalog(?:ue)?|guide|finder|browse|find|search|by subject|all degrees|all courses|all programs|all programmes|a-z|list|choose)\b/i.test(label);
    const level = degreeLevel(label + " " + url.pathname);
    const programIndex = /\b(programs?|programmes?|degrees?|courses?|majors?|programkatalogen)\b/i.test(label)
      && (catalogSubdomainHint.test(url.hostname) || /catalog|bulletin|onderwijsaanbod/i.test(url.hostname))
      && /^(?:\/(?:undergraduate|graduate|postgraduate|en|opleidingen))?(?:\/(?:e|programs?|programmes?|degrees?|courses?|majors?))?\/?$/.test(url.pathname);
    const indexLink = /^(?:degree charts|degree programs|degree programmes|academic programs|browse our academic programs|programs in english|programs in french|find a program|find a course|course finder|program finder|programme guide|choose your programme|all programmes|all undergraduate courses|all postgraduate programmes|browse all programmes|list of all .*programmes|master'?s? degrees?|bachelor'?s? degrees?|bachelor'?s? programs?|bachelor'?s? programmes?|master'?s? programs?|master'?s? programmes?|bachelors?|masters?|undergraduate programs?|undergraduate majors|graduate programs?|graduate degree programs|postgraduate courses?|postgraduate programmes?|taught programmes|research programmes|course and programme directory)$/i.test(label);
    let score = isEnglishSwitcher ? 10
      : programIndex ? 20
        : japaneseDirectory || indexLink || datedCatalog || (graduateOffice && url.pathname === "/") ? 13
          : specific ? 4 + Number(level !== "General") + (directory ? 4 : 0)
            : navigation.test(label) ? (level !== "General" ? 5 : 2)
              : 1;
    if (catalogSubdomainHint.test(url.hostname)) score += 3;
    if (sameDomain) score += 2;
    else score -= 4;
    if (noisyPathHint.test(url.pathname)) score -= 8;
    if (/\/minors?(?:\/|$)/i.test(url.pathname)) score -= 5;
    if (/\/(?:program(?:me)?s?)\/(?:bachelors?|masters?)\/[^/]+\/[^/]+/i.test(url.pathname)) score -= 12;
    if (/^\/(?:en|english)(?:\/|$)/i.test(url.pathname)) score += 3;
    if (score <= 0) return;
    if ((links.get(key)?.score ?? -Infinity) < score) links.set(key, { url, label, score });
  });
  const catalogSearch = /\bcatalog(?:ue)?\b/i.test(title) && page.pathname === "/"
    && $("form").toArray().some(form => /search/i.test($(form).text() + $(form).attr("action")));
  $("nav, header, footer, aside, [role=navigation]").remove();
  const mainEl = $("main, [role=main], #content, #contentMain, .content-main").first();
  const singleArt = !mainEl.length && $("article").length === 1 ? $("article").first() : null;
  const content = mainEl.length ? mainEl : singleArt ?? $("body");
  const bodyLinks = content.find("a[href]");
  const studyLinks = bodyLinks.toArray()
    .filter(el => /\b(engineering|science|studies|history|business|arts|chemistry|physics|biology|mathematics|design|medicine|economics|architecture|informatics|computing|law)\b/i.test($(el).text()));
  const subjectLinks = new Set(studyLinks.map(el => $(el).attr("href")));
  const directoryLinks = bodyLinks.toArray().map(el => $(el).text().trim())
    .filter(label => (catalogWords.test(label) || multilingualCatalogWords.test(label)) && !unrelated.test(label));
  const degreeMatrix = $("table").toArray().some(table => {
    const headers = $(table).find("tr").first().children();
    return /^major$/i.test(headers.first().text().trim()) && headers.length >= 2
      && $(table).find("td a[href]").toArray().some(el => /^X\**$/i.test($(el).text().trim()));
  });
  const directProgramLinks = new Set(bodyLinks.toArray()
    .map(el => $(el).attr("href"))
    .filter((href): href is string => Boolean(href && programPathHint.test(href) && !unrelated.test(href.replace(/[-_/]/g, " ")))));
  // Fallback for sites whose top navigation is serialized in HTML-escaped JSON attributes (e.g. ETH Zurich).
  if (!links.size) {
    const unescaped = html.replace(/&#34;|&quot;/g, '"').replace(/&amp;/g, "&");
    const navRe = /"text"\s*:\s*"([^"]{2,60})"[^}]{0,160}?"href"\s*:\s*"([^"]{2,200})"/g;
    let m: RegExpExecArray | null;
    while ((m = navRe.exec(unescaped)) !== null) {
      const label = m[1].trim();
      const url = URL.parse(m[2], page);
      if (!url || !/^https?:$/.test(url.protocol) || !sameInstitutionDomain(url, page)) continue;
      url.protocol = "https:";
      url.hash = "";
      for (const p of [...url.searchParams.keys()]) {
        if (trackingParams.test(p)) url.searchParams.delete(p);
      }
      if (unrelated.test(label + " " + url.pathname.replace(/[-_/]/g, " "))) continue;
      if (!catalogWords.test(label) && !navigation.test(label) && !/\/(?:studies|studium|bachelor|master|doctorate|degree-programmes)/i.test(url.pathname)) continue;
      const key = normalizeUrlKey(url);
      if (key === normalizeUrlKey(page)) continue;
      const score = 10 + (degreeLevel(label + " " + url.pathname) !== "General" ? 4 : 0);
      if ((links.get(key)?.score ?? 0) < score) links.set(key, { url, label, score });
    }
  }
  const credentialLinks = new Set(bodyLinks.toArray()
    .filter(el => {
      const txt = $(el).text().replace(/\s+/g, " ").trim();
      return txt.length >= 4 && txt.length <= 140 && credentialStrict.test(txt) && !unrelated.test(txt);
    })
    .map(el => $(el).attr("href")));
  const exploreProgramCount = bodyLinks.toArray().filter(el => /^explore program(?:me)?$/i.test($(el).text().trim())).length;
  const hasEmbeddedStore = /window\.__compressedApplicationStore__/.test(html) || Boolean(openSearchConfig(html, page));
  const fallbackTitle = $("title").text().split(/[|–-]/).map(s => s.trim()).find(s => catalogWords.test(s) || multilingualCatalogWords.test(s)) || heading;
  const displayTitle = hasEmbeddedStore && !catalogWords.test(title) ? fallbackTitle : title;
  const hasDirectory = hasEmbeddedStore || catalogSearch || degreeMatrix || subjectLinks.size >= 3 || directProgramLinks.size >= 4
    || credentialLinks.size >= 5 || exploreProgramCount >= 4
    || (degreeLevel(displayTitle) === "Graduate" && departmentLinks($, page).length >= 2)
    || directoryLinks.some(label => /\b(browse|finder|search|by subject|a-z)\b/i.test(label))
    || ["Undergraduate", "Graduate"].every(level => directoryLinks.some(label => degreeLevel(label) === level));
  const titleLooksCatalog = hasEmbeddedStore || credentialLinks.size >= 5 || exploreProgramCount >= 4 || catalogWords.test(displayTitle) || multilingualCatalogWords.test(displayTitle);
  return {
    title: displayTitle,
    verified: !!japanese || (titleLooksCatalog && !unrelated.test(displayTitle) && !noisyPathHint.test(page.pathname) && hasDirectory),
    links: [...links.values()].sort((a, b) => b.score - a.score),
  };
}

function isPrivateIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && [0, 168].includes(b))
      || (a === 100 && b >= 64 && b <= 127) || (a === 198 && [18, 19].includes(b));
  }
  if (version === 6) {
    const lower = address.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    if (lower.startsWith("::ffff:")) {
      const mapped = lower.slice(7);
      return isIP(mapped) === 4 ? isPrivateIp(mapped) : true;
    }
    const first = Number.parseInt(lower.split(":")[0] || "0", 16);
    // Block ULA fc00::/7, link-local fe80::/10, multicast ff00::/8, documentation 2001:db8::/32.
    if ((first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00) return true;
    if (lower.startsWith("2001:db8:") || lower.startsWith("2001:0db8:")) return true;
    return false;
  }
  return true;
}

async function resolvePublicIp(hostname: string): Promise<{ address: string; family: 4 | 6 }> {
  try {
    const v4 = await lookup(hostname, { family: 4 });
    if (isPrivateIp(v4.address)) throw Error("Non-public address");
    return { address: v4.address, family: 4 };
  } catch (err) {
    if ((err as Error).message === "Non-public address") throw err;
    const v6 = await lookup(hostname, { family: 6 });
    if (isPrivateIp(v6.address)) throw Error("Non-public address");
    return { address: v6.address, family: 6 };
  }
}

// Pin the HTTPS connection to a validated public IP address, including on redirects.
async function readPage(
  url: URL,
  signal: AbortSignal,
  agent: Agent,
  dnsCache: Map<string, { address: string; family: 4 | 6 }>,
  postJson?: string,
) {
  if (url.protocol !== "https:" || url.port || url.username || url.password) throw Error("Invalid destination");
  let resolved = dnsCache.get(url.hostname);
  if (!resolved) {
    resolved = await resolvePublicIp(url.hostname);
    dnsCache.set(url.hostname, resolved);
  }
  const { address, family } = resolved;
  const maxBytes = postJson ? MAX_API_BYTES : MAX_PAGE_BYTES;
  const payload = postJson ? Buffer.from(postJson, "utf8") : undefined;
  return new Promise<{ status: number; body: string; redirect?: string }>((resolve, reject) => {
    const req = httpsRequest(url, {
      method: payload ? "POST" : "GET",
      family,
      agent,
      signal,
      lookup: (_host, _options, cb) => cb(null, address, family),
      headers: {
        "User-Agent": bot + "/1.0",
        Accept: payload ? "application/json" : "text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        ...(payload ? { "Content-Type": "application/json", "Content-Length": payload.length } : {}),
      },
    }, res => {
      const encoding = (res.headers["content-encoding"] ?? "").toLowerCase();
      const stream = encoding === "gzip" ? res.pipe(createGunzip())
        : encoding === "deflate" ? res.pipe(createInflate())
          : encoding === "br" ? res.pipe(createBrotliDecompress())
            : res;
      const chunks: Buffer[] = [];
      let size = 0;
      const onError = (err: Error) => { req.destroy(); reject(err); };
      res.on("error", onError);
      if (stream !== res) stream.on("error", onError);
      stream.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) req.destroy(Error("Page too large"));
        else chunks.push(chunk);
      });
      stream.on("end", () => resolve({
        status: res.statusCode ?? 0,
        body: Buffer.concat(chunks).toString("utf8"),
        redirect: res.headers.location,
      }));
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// Process-level bounded cache for parsed robots.txt policies so repeat lookups skip extra round-trips.
const robotsCache = new Map<string, { policy: ReturnType<typeof robotsParser>; expiresAt: number }>();
const robotsInFlight = new Map<string, Promise<ReturnType<typeof robotsParser>>>();

function getCachedRobots(origin: string) {
  const cached = robotsCache.get(origin);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    robotsCache.delete(origin);
    return undefined;
  }
  return cached.policy;
}

function setCachedRobots(origin: string, policy: ReturnType<typeof robotsParser>) {
  if (robotsCache.size >= ROBOTS_CACHE_MAX) {
    const oldest = robotsCache.keys().next().value;
    if (oldest) robotsCache.delete(oldest);
  }
  robotsCache.set(origin, { policy, expiresAt: Date.now() + ROBOTS_CACHE_TTL_MS });
}

function catalogReader(deadline: AbortSignal) {
  const agent = new Agent({ keepAlive: true, maxSockets: 4 });
  const dnsCache = new Map<string, { address: string; family: 4 | 6 }>();
  const lastVisit = new Map<string, number>();
  const originLocks = new Map<string, Promise<void>>();

  async function withOriginLock<T>(origin: string, fn: () => Promise<T>): Promise<T> {
    const prev = originLocks.get(origin) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>(resolve => { release = resolve; });
    originLocks.set(origin, prev.then(() => next));
    await prev;
    try { return await fn(); } finally { release(); }
  }

  async function getPolicy(url: URL, signal: AbortSignal) {
    const cached = getCachedRobots(url.origin);
    if (cached) return cached;
    let pending = robotsInFlight.get(url.origin);
    if (!pending) {
      pending = (async () => {
        const robots = new URL("/robots.txt", url);
        let response = await readPage(robots, signal, agent, dnsCache);
        let rulesUrl = robots;
        for (let hops = 0; response.status >= 300 && response.status < 400 && response.redirect && hops < 5; hops++) {
          rulesUrl = new URL(response.redirect, rulesUrl);
          if (rulesUrl.protocol === "http:") rulesUrl.protocol = "https:";
          response = await readPage(rulesUrl, signal, agent, dnsCache);
        }
        if (response.status !== 200 && response.status !== 404 && response.status !== 410) throw Error("Robots unavailable");
        const parsed = robotsParser(robots.href, response.status === 200 ? response.body : "");
        setCachedRobots(url.origin, parsed);
        return parsed;
      })().finally(() => { robotsInFlight.delete(url.origin); });
      robotsInFlight.set(url.origin, pending);
    }
    return pending;
  }

  async function visit(url: URL, redirects = 0): Promise<{ body: string; url: URL }> {
    const signal = AbortSignal.any([deadline, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
    const policy = await getPolicy(url, signal);
    if (policy.isAllowed(url.href, bot) === false) throw Error("Excluded by robots");
    const declaredDelay = (policy.getCrawlDelay(bot) ?? policy.getCrawlDelay("*") ?? 0) * 1000;
    if (declaredDelay > MAX_CRAWL_DELAY_MS) throw Error("Crawl delay too large");
    const delay = declaredDelay > 0 ? declaredDelay : DEFAULT_POLITE_DELAY_MS;
    const response = await withOriginLock(url.origin, async () => {
      const waitMs = Math.max(0, (lastVisit.get(url.origin) ?? 0) + delay - Date.now());
      if (waitMs > 0) await pause(waitMs, undefined, { signal });
      lastVisit.set(url.origin, Date.now());
      return readPage(url, signal, agent, dnsCache);
    });
    if (response.status >= 300 && response.status < 400 && response.redirect && redirects < 3) {
      const next = new URL(response.redirect, url);
      if (next.protocol === "http:") next.protocol = "https:";
      return visit(next, redirects + 1);
    }
    if (response.status !== 200) throw Error("Page unavailable");
    return { url, body: response.body };
  }

  async function postJson(url: URL, body: unknown): Promise<string> {
    const signal = AbortSignal.any([deadline, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
    const policy = await getPolicy(url, signal);
    if (policy.isAllowed(url.href, bot) === false) throw Error("Excluded by robots");
    const response = await withOriginLock(url.origin, () => readPage(url, signal, agent, dnsCache, JSON.stringify(body)));
    if (response.status !== 200) throw Error("API unavailable");
    return response.body;
  }

  return {
    visit,
    postJson,
    sitemaps: (url: URL): string[] => getCachedRobots(url.origin)?.getSitemaps() ?? [],
    close: () => agent.destroy(),
  };
}

export function departmentDegrees(html: string, page: URL, department: string): CatalogEntry[] {
  const $ = load(html);
  const degrees = new Map<string, CatalogEntry>();
  $("a[href]").each((_, el) => {
    const label = spacedText($, el);
    const award = /^(MS|M\.?S\.?|MSc|M\.?Sc\.?|MEng|M\.?Eng\.?|PhD|Ph\.?D\.?|MBA|MA|M\.?A\.?)\s+(?:degree|program(?:me)?)\b/i.exec(label);
    const rawHref = $(el).attr("href");
    if (!award || !rawHref) return;
    const url = URL.parse(rawHref, page);
    if (!url || !sameInstitutionDomain(url, page) || url.pathname === page.pathname || unrelated.test(label)
      || /\b(?:forms?|polic(?:y|ies)|handbook|exams?|funding|admissions?)\b/i.test(label)) return;
    url.protocol = "https:";
    const title = department + " — " + label;
    if (!degrees.has(url.href)) degrees.set(url.href, { title, url: url.href, level: "Graduate", kind: "degree" });
  });
  return [...degrees.values()];
}

export async function subjectDegrees(url: string, level: string, department?: string, campus?: string) {
  const reader = catalogReader(AbortSignal.timeout(9000));
  try {
    const page = await reader.visit(new URL(url));
    if (campus) return publishedCards(page.body, page.url).programs.map(entry => ({ ...entry, title: entry.title + " — " + campus }));
    if (department) return departmentDegrees(page.body, page.url, department);
    return catalogEntries(page.body, page.url, level).filter(entry => entry.kind === "degree");
  } finally {
    reader.close();
  }
}

export async function discoverCatalogs(website: string): Promise<CatalogIndex> {
  const home = new URL(website);
  home.protocol = "https:";
  const deadline = AbortSignal.timeout(DISCOVERY_DEADLINE_MS);
  const reader = catalogReader(deadline);
  try {
    const first = await reader.visit(home);
    const root = inspectCatalogPage(first.body, first.url);
    const queue = root.links.map(link => ({ ...link, depth: 1 }));
    const seen = new Set([normalizeUrlKey(first.url)]);
    const catalogs: CatalogLink[] = [];
    const entries: CatalogEntry[] = [];
    const hasLevelDegrees = (level: string) => entries.some(entry => entry.level === level && (entry.kind === "degree" || entry.kind === "subject"));
    let failed = false;
    const loadOpenSearch = async (html: string, pageUrl: URL): Promise<CatalogEntry[]> => {
      const es = openSearchConfig(html, pageUrl);
      if (!es) return [];
      try {
        const must: Record<string, unknown>[] = [{ match: { inProgramguide: "True" } }];
        if (es.institutionId) must.push({ match: { institution: es.institutionId } });
        const json = await reader.postJson(es.apiUrl, {
          size: 1000,
          _source: [
            "enQualificationDegreeLevel",
            "qualificationLanguageSet.qualificationLangu",
            "qualificationLanguageSet.qualificationTitleSet.description",
            "programSet.programId",
            "programSet.inProgramGuide",
          ],
          query: { bool: { must } },
        });
        return parseOpenSearchPrograms(json, es.origin, es.locale);
      } catch {
        failed = true;
        return [];
      }
    };
    if (root.verified) {
      const level = degreeLevel(root.title);
      catalogs.push({ url: first.url.href, title: root.title, level });
      let found = catalogEntries(first.body, first.url, level);
      if (!found.length) found = await loadOpenSearch(first.body, first.url);
      entries.push(...found);
      if (found.length >= 20 && hasLevelDegrees("Undergraduate") && hasLevelDegrees("Graduate")) {
        return { catalogs, entries, partial: false };
      }
    }

    // Inspect robots.txt sitemap when the homepage yields few/no catalog links.
    if ((!queue.length || !root.links.some(link => link.score >= 10)) && !root.verified) {
      const { campuses } = publishedCards(first.body, first.url);
      const sitemap = reader.sitemaps(first.url)
        .map(s => URL.parse(s))
        .find(url => url && (url.origin === first.url.origin || sameInstitutionDomain(url, first.url)));
      if (sitemap) {
        sitemap.protocol = "https:";
        try {
          const map = await reader.visit(sitemap);
          const $ = load(map.body, { xmlMode: true });
          const child = $("sitemap > loc").toArray()
            .map(node => URL.parse($(node).text().trim(), map.url))
            .find(url => url && sameInstitutionDomain(url, first.url) && /program(?:me)?s?|degrees?|courses?|catalog/i.test(url.pathname));
          if (child) child.protocol = "https:";
          const listing = child ? await reader.visit(child) : map;
          if (campuses.length) {
            const subjects = campusSubjects(listing.body, listing.url, campuses);
            entries.push(...subjects);
            const indexed = new Set(subjects.map(subject => subject.url));
            const listed = load(listing.body, { xmlMode: true });
            const directory = listed("url > loc").toArray()
              .map(node => URL.parse(listed(node).text().trim(), listing.url))
              .find(url => url?.origin === first.url.origin && /\/program(?:me)?s\/?$/i.test(url.pathname));
            if (directory && indexed.size) catalogs.push({ title: "Programs", url: directory.href, level: "General" });
            else catalogs.push(...campuses.filter(c => indexed.has(c.url)));
          }
          if (!catalogs.length) {
            for (const hint of sitemapCatalogHints(listing.body, listing.url)) {
              if (!seen.has(normalizeUrlKey(hint.url))) queue.push({ ...hint, depth: 1 });
            }
          }
        } catch { failed = true; }
      }
    }

    const priority = (link: typeof queue[number]) => {
      const level = degreeLevel(link.label + " " + link.url.pathname);
      const covered = level !== "General" && catalogs.some(entry => entry.level === level && hasLevelDegrees(level));
      const directDirectory = link.depth === 1 && /^(?:explore |discover |find )?(?:(?:undergraduate )?majors|graduate programs|postgraduate (?:courses|programmes)|master'?s? degrees)$/i.test(link.label);
      return link.score + (directDirectory && !covered ? 6 : 0) - (covered ? 8 : 0);
    };

    const doneCoveringLevels = () =>
      hasLevelDegrees("Undergraduate") && hasLevelDegrees("Graduate")
      && !queue.some(link => link.score >= 13 && !seen.has(normalizeUrlKey(link.url)));

    let pages = 0;
    const inFlightOrigins = new Set<string>();
    const active = new Set<Promise<void>>();

    const takeNext = () => {
      if (!queue.length || pages >= DISCOVERY_MAX_PAGES || deadline.aborted || doneCoveringLevels()) return undefined;
      queue.sort((a, b) => priority(b) - priority(a));
      // Pick the highest-priority candidate whose origin isn't already being fetched.
      let idx = queue.findIndex(item => !inFlightOrigins.has(item.url.origin));
      if (idx === -1) return undefined;
      while (idx !== -1 && seen.has(normalizeUrlKey(queue[idx].url))) {
        queue.splice(idx, 1);
        idx = queue.findIndex(item => !inFlightOrigins.has(item.url.origin));
      }
      if (idx === -1) return undefined;
      return queue.splice(idx, 1)[0];
    };

    const runCandidate = async (candidate: typeof queue[number]) => {
      inFlightOrigins.add(candidate.url.origin);
      try {
        const page = await reader.visit(candidate.url);
        seen.add(normalizeUrlKey(page.url));
        // Skip empty WAF/challenge responses without bypassing them.
        if (page.body.length < 1500 && /_Incapsula_Resource|cf-challenge|challenge-platform/i.test(page.body)) {
          failed = true;
          return;
        }
        const parsed = inspectCatalogPage(page.body, page.url);
        const level = degreeLevel(parsed.title + " " + candidate.label + " " + page.url.pathname);
        if (parsed.verified && !catalogs.some(link => normalizeUrlKey(new URL(link.url)) === normalizeUrlKey(page.url))) {
          catalogs.push({ url: page.url.href, title: parsed.title, level });
          let found = catalogEntries(page.body, page.url, level);
          // Support public OpenSearch/Elasticsearch programme-guide SPAs (e.g. KU Leuven).
          if (!found.length) {
            found = await loadOpenSearch(page.body, page.url);
          }
          entries.push(...found);
          // Stop crawling sub-pages once an API catalog already returned both UG and Grad degrees.
          if (found.length >= 20 && hasLevelDegrees("Undergraduate") && hasLevelDegrees("Graduate")) {
            queue.length = 0;
            return;
          }
          // If this verified page is a thin hub (< 5 entries), boost its level/search child links.
          const hubBoost = found.length < 5 ? 8 : 0;
          if (candidate.depth < 4) {
            for (const link of parsed.links) {
              if (seen.has(normalizeUrlKey(link.url))) continue;
              const isSubListing = /\/(?:bachelors?|masters?|phd|taught|research|search|list-of-|programmes|programs)(?:\/|$)/i.test(link.url.pathname)
                || /\b(?:bachelors?|masters?|phd|all |browse all|list of all|search|find a )\b/i.test(link.label);
              queue.push({ ...link, score: link.score + (isSubListing ? hubBoost : 0), depth: candidate.depth + 1 });
            }
          }
          return;
        }
        if (candidate.depth < 4) {
          for (const link of parsed.links) {
            if (!seen.has(normalizeUrlKey(link.url))) queue.push({ ...link, depth: candidate.depth + 1 });
          }
        }
      } catch {
        failed = true;
      } finally {
        inFlightOrigins.delete(candidate.url.origin);
      }
    };

    while ((queue.length && pages < DISCOVERY_MAX_PAGES && !deadline.aborted && !doneCoveringLevels()) || active.size > 0) {
      while (active.size < DISCOVERY_CONCURRENCY) {
        const candidate = takeNext();
        if (!candidate) break;
        seen.add(normalizeUrlKey(candidate.url));
        pages++;
        const task = runCandidate(candidate).finally(() => { active.delete(task); });
        active.add(task);
      }
      if (!active.size) break;
      await Promise.race(active);
    }

    // Deduplicate entries while keeping order.
    const uniqueEntries = new Map<string, CatalogEntry>();
    for (const entry of entries) {
      const key = entry.kind + "\0" + normalizeUrlKey(new URL(entry.url)) + "\0" + entry.title.toLowerCase();
      if (!uniqueEntries.has(key)) uniqueEntries.set(key, entry);
    }
    const coveredBoth = uniqueEntries.size > 0 && hasLevelDegrees("Undergraduate") && hasLevelDegrees("Graduate");
    return {
      catalogs,
      entries: [...uniqueEntries.values()],
      partial: failed || deadline.aborted || (!coveredBoth && queue.length > 0),
    };
  } finally {
    reader.close();
  }
}

export { matchAndRankPrograms };

export async function searchCatalogPrograms(index: CatalogIndex, query: string, getSubject = subjectDegrees) {
  query = query.trim().toLowerCase();
  const programs = new Map<string, { item: CatalogLink; score: number }>();
  const subjects = new Map<string, { entry: CatalogEntry; score: number }>();
  for (const entry of index.entries) {
    const name = entry.title.toLowerCase();
    const score = programScore(name, query);
    if (entry.kind === "degree" && score > 0) {
      const key = entry.url + entry.title;
      if ((programs.get(key)?.score ?? 0) < score) programs.set(key, { item: { title: entry.title, url: entry.url, level: entry.level }, score });
    }
    if (entry.kind === "subject" && (score > 0 || query.includes(name))) {
      const sScore = score || 100;
      if ((subjects.get(entry.url)?.score ?? 0) < sScore) subjects.set(entry.url, { entry, score: sScore });
    }
  }
  let partial = index.partial;
  const groups = [...subjects.values()]
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, 6);
  // Fetch matching subject/department pages in parallel for much faster searches.
  const settled = await Promise.allSettled(
    groups.map(({ entry }) => getSubject(entry.url, entry.level, entry.department, entry.campus)),
  );
  for (const result of settled) {
    if (result.status === "rejected") {
      partial = true;
      continue;
    }
    for (const degree of result.value) {
      const score = programScore(degree.title, query);
      if (score > 0) {
        const key = degree.url + degree.title;
        if ((programs.get(key)?.score ?? 0) < score) {
          programs.set(key, { item: { title: degree.title, url: degree.url, level: degree.level }, score });
        }
      }
    }
  }
  const ranked = [...programs.values()]
    .sort((a, b) => b.score - a.score)
    .map(entry => entry.item);
  return { programs: ranked, partial };
}

import {
  inferAerospaceSector,
  loadBoardOpenings,
  parseBoardUrl,
  resolveEmployerDomain,
  type BoardProvider,
  type JobBoardConfig,
} from "./jobBoards.ts";

export interface DiscoveredBoard extends JobBoardConfig {
  source: "hn" | "listings" | "probe" | "aerospace";
  openingsCount?: number;
}

export const AEROSPACE_AUTO_PROBE_COMPANIES: string[] = [
  "Firefly Aerospace",
  "Impulse Space",
  "Muon Space",
  "K2 Space",
  "Planet Labs",
  "Loft Orbital",
  "Orbex",
  "Skyrora",
  "D-Orbit",
  "Exotrail",
  "ZeroAvia",
  "Joby Aviation",
  "Beta Technologies",
  "Wisk",
  "Heart Aerospace",
  "Quantum Systems",
  "Destinus",
  "Evolved Aerospace",
  "True Anomaly",
  "Mach Industries",
  "Castelion",
  "Epirus",
  "Pyka",
  "Capella Space",
  "Umbra",
  "BlackSky",
  "Spire Global",
  "Sierra Space",
  "Axiom Space",
  "Redwire",
  "Safran",
  "ArianeGroup",
  "Thales",
  "OHB",
  "Vertical Aerospace",
];

const HN_ATS_QUERIES: Array<{ query: string; label: string }> = [
  { query: "greenhouse.io aerospace", label: "Greenhouse Aerospace" },
  { query: "ashbyhq.com aerospace", label: "Ashby Aerospace" },
  { query: "lever.co aerospace", label: "Lever Aerospace" },
  { query: "greenhouse.io space", label: "Greenhouse Space" },
  { query: "ashbyhq.com defense", label: "Ashby Defense" },
  { query: "greenhouse.io", label: "Greenhouse" },
  { query: "ashbyhq.com", label: "Ashby" },
  { query: "lever.co", label: "Lever" },
  { query: "myworkdayjobs.com", label: "Workday" },
  { query: "smartrecruiters.com", label: "SmartRecruiters" },
  { query: "workable.com", label: "Workable" },
];

const GITHUB_LISTING_FEEDS = [
  "https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json",
  "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
  "https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json",
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x2F;/gi, "/")
    .replace(/&#47;/g, "/")
    .replace(/&#x3A;/gi, ":")
    .replace(/&#58;/g, ":")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;/gi, "'");
}

export function extractHnCompanyLabel(commentText: string): string | undefined {
  const decoded = decodeHtmlEntities(commentText)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!decoded) return undefined;
  const firstPart = decoded.split(/\s+\|\s+|\s+—\s+|\s+-\s+/)[0]?.trim() || "";
  if (!firstPart || firstPart.length > 60 || /^https?:\/\//i.test(firstPart)) {
    return undefined;
  }
  const cleaned = firstPart.replace(/\([^)]*\)/g, "").trim();
  return cleaned.length >= 2 && cleaned.length <= 50 ? cleaned : undefined;
}

export function extractBoardUrlsFromText(text: string): string[] {
  const decoded = decodeHtmlEntities(text);
  const matches = decoded.match(
    /https:\/\/[a-z0-9.-]*(?:greenhouse\.io|myworkdayjobs\.com|lever\.co|ashbyhq\.com|smartrecruiters\.com|workable\.com)\/[^\s"'<>)\],;]+/gi
  );
  return matches ?? [];
}

function addIfValidBoard(
  targetMap: Map<string, DiscoveredBoard>,
  rawUrl: string,
  source: DiscoveredBoard["source"],
  labelHint?: string,
  existingUrls?: Set<string>
): void {
  try {
    const parsed = parseBoardUrl(rawUrl);
    const lowerUrl = parsed.canonicalUrl.toLowerCase();
    if (existingUrls?.has(lowerUrl) || targetMap.has(lowerUrl)) {
      return;
    }
    const label = labelHint?.trim() || parsed.defaultLabel;
    const domain = resolveEmployerDomain(label, parsed.canonicalUrl, rawUrl);
    const sector = inferAerospaceSector(label, undefined, parsed.canonicalUrl);
    targetMap.set(lowerUrl, {
      id: `${parsed.provider}:${parsed.canonicalUrl}`,
      provider: parsed.provider,
      label,
      url: parsed.canonicalUrl,
      domain,
      sector,
      source,
    });
  } catch {
    // Ignore non-board or malformed ATS URLs
  }
}

export async function discoverFromHackerNews(
  signal: AbortSignal,
  options: { existingUrls?: Set<string>; request?: typeof fetch; limit?: number } = {}
): Promise<DiscoveredBoard[]> {
  const request = options.request ?? fetch;
  const cap = options.limit ?? 120;
  const discovered = new Map<string, DiscoveredBoard>();

  const settled = await Promise.allSettled(
    HN_ATS_QUERIES.map(async ({ query }) => {
      const url = `https://hn.algolia.com/api/v1/search_by_date?tags=comment&query=${encodeURIComponent(
        query
      )}&hitsPerPage=50`;
      const res = await request(url, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.hits) ? data.hits : [];
    })
  );

  for (const outcome of settled) {
    if (outcome.status !== "fulfilled") continue;
    for (const hit of outcome.value as Array<{ comment_text?: string }>) {
      if (discovered.size >= cap) break;
      const text = typeof hit?.comment_text === "string" ? hit.comment_text : "";
      if (!text) continue;
      const companyHint = extractHnCompanyLabel(text);
      const urls = extractBoardUrlsFromText(text);
      for (const href of urls) {
        addIfValidBoard(discovered, href, "hn", companyHint, options.existingUrls);
        if (discovered.size >= cap) break;
      }
    }
  }

  return [...discovered.values()];
}

export async function discoverFromListingsFeeds(
  signal: AbortSignal,
  options: { existingUrls?: Set<string>; request?: typeof fetch; limit?: number } = {}
): Promise<DiscoveredBoard[]> {
  const request = options.request ?? fetch;
  const cap = options.limit ?? 200;
  const discovered = new Map<string, DiscoveredBoard>();

  const settled = await Promise.allSettled(
    GITHUB_LISTING_FEEDS.map(async (feedUrl) => {
      const res = await request(feedUrl, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    })
  );

  for (const outcome of settled) {
    if (outcome.status !== "fulfilled") continue;
    for (const item of outcome.value as Array<{
      url?: string;
      company_name?: string;
      active?: boolean;
    }>) {
      if (discovered.size >= cap) break;
      if (item?.active === false || typeof item?.url !== "string") continue;
      addIfValidBoard(
        discovered,
        item.url,
        "listings",
        typeof item.company_name === "string" ? item.company_name : undefined,
        options.existingUrls
      );
    }
  }

  return [...discovered.values()];
}

export function buildCompanySlugCandidates(companyName: string): string[] {
  const full = companyName
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim();
  if (!full) return [];
  const stripped = full
    .replace(/\b(?:inc|llc|ltd|corp|co)\b/g, "")
    .trim();
  const candidates: string[] = [];
  for (const variant of [full, stripped]) {
    if (!variant) continue;
    const compact = variant.replace(/[\s-]+/g, "");
    const hyphenated = variant.replace(/\s+/g, "-").replace(/-+/g, "-");
    if (compact.length >= 2) candidates.push(compact);
    if (hyphenated.length >= 2) candidates.push(hyphenated);
  }
  return [...new Set(candidates)].slice(0, 3);
}

const PROBE_TEMPLATES: Array<{
  provider: Exclude<BoardProvider, "workday">;
  buildUrl: (slug: string) => string;
}> = [
  { provider: "greenhouse", buildUrl: (s) => `https://boards.greenhouse.io/${s}` },
  { provider: "ashby", buildUrl: (s) => `https://jobs.ashbyhq.com/${s}` },
  { provider: "lever", buildUrl: (s) => `https://jobs.lever.co/${s}` },
  { provider: "smartrecruiters", buildUrl: (s) => `https://jobs.smartrecruiters.com/${s}` },
  { provider: "workable", buildUrl: (s) => `https://apply.workable.com/${s}` },
];

export async function probeCompaniesOnAts(
  companyNames: string[],
  signal: AbortSignal,
  options: { existingUrls?: Set<string>; request?: typeof fetch } = {}
): Promise<DiscoveredBoard[]> {
  const request = options.request ?? fetch;
  const uniqueNames = [
    ...new Set(
      companyNames
        .map((n) => n.trim())
        .filter((n) => n.length >= 2 && n.length <= 60)
    ),
  ].slice(0, 12);

  const probeTasks: Array<{ label: string; url: string }> = [];
  for (const name of uniqueNames) {
    const slugs = buildCompanySlugCandidates(name);
    for (const slug of slugs) {
      for (const tpl of PROBE_TEMPLATES) {
        const candidateUrl = tpl.buildUrl(slug);
        if (!options.existingUrls?.has(candidateUrl.toLowerCase())) {
          probeTasks.push({ label: name, url: candidateUrl });
        }
      }
    }
  }

  const settled = await Promise.allSettled(
    probeTasks.map(async (task) => {
      const res = await loadBoardOpenings(
        task.url,
        signal,
        { label: task.label, offset: 0, limit: 1 },
        request
      );
      const count = res.totalAvailable ?? res.jobs.length;
      if (count <= 0 && res.jobs.length === 0) return null;
      const domain = resolveEmployerDomain(task.label, res.board.canonicalUrl);
      const sector = inferAerospaceSector(task.label, undefined, res.board.canonicalUrl);
      return {
        id: `${res.board.provider}:${res.board.canonicalUrl}`,
        provider: res.board.provider,
        label: task.label,
        url: res.board.canonicalUrl,
        domain,
        sector,
        source: "probe" as const,
        openingsCount: count,
      };
    })
  );

  const foundByUrl = new Map<string, DiscoveredBoard>();
  for (const outcome of settled) {
    if (outcome.status !== "fulfilled" || !outcome.value) continue;
    const key = outcome.value.url.toLowerCase();
    if (!foundByUrl.has(key)) {
      foundByUrl.set(key, outcome.value);
    }
  }

  return [...foundByUrl.values()];
}

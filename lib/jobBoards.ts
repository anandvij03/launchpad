export type BoardProvider =
  | "greenhouse"
  | "workday"
  | "lever"
  | "ashby"
  | "smartrecruiters"
  | "workable";

export const ALL_BOARD_PROVIDERS: BoardProvider[] = [
  "greenhouse",
  "workday",
  "lever",
  "ashby",
  "smartrecruiters",
  "workable",
];

export type Opening = {
  id: number | string;
  title: string;
  location: string;
  url: string;
  employer: string;
  published?: string;
  department?: string;
  provider?: BoardProvider;
  boardUrl?: string;
};

export interface JobBoardConfig {
  id: string;
  provider: BoardProvider;
  label: string;
  url: string;
}

export interface BoardDirectoryPack {
  id: string;
  name: string;
  description: string;
  boards: JobBoardConfig[];
}

export interface BoardStatus {
  id: string;
  provider: BoardProvider;
  label: string;
  url: string;
  ok: boolean;
  count: number;
  totalAvailable?: number;
  hasMore: boolean;
  nextOffset: number;
  error?: string;
}

export interface LoadBoardOptions {
  label?: string;
  searchText?: string;
  offset?: number;
  limit?: number;
  knownTotal?: number;
}

export interface LoadBoardResult {
  board: ParsedBoardTarget;
  jobs: Opening[];
  totalAvailable?: number;
  hasMore: boolean;
  nextOffset: number;
}

export interface ParsedBoardTarget {
  provider: BoardProvider;
  canonicalUrl: string;
  apiEndpoint: string;
  defaultLabel: string;
  slug?: string;
  workdayTenant?: string;
  workdaySite?: string;
}

export const BOARD_PROVIDER_META: Record<
  BoardProvider,
  { label: string; exampleUrl: string }
> = {
  greenhouse: {
    label: "Greenhouse",
    exampleUrl: "https://boards.greenhouse.io/databricks",
  },
  workday: {
    label: "Workday",
    exampleUrl: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
  },
  lever: {
    label: "Lever",
    exampleUrl: "https://jobs.lever.co/spotify",
  },
  ashby: {
    label: "Ashby",
    exampleUrl: "https://jobs.ashbyhq.com/openai",
  },
  smartrecruiters: {
    label: "SmartRecruiters",
    exampleUrl: "https://jobs.smartrecruiters.com/Visa",
  },
  workable: {
    label: "Workable",
    exampleUrl: "https://apply.workable.com/acme",
  },
};

export const STARTER_JOB_BOARDS: JobBoardConfig[] = [
  // Greenhouse
  {
    id: "gh:databricks",
    provider: "greenhouse",
    label: "Databricks",
    url: "https://boards.greenhouse.io/databricks",
  },
  {
    id: "gh:stripe",
    provider: "greenhouse",
    label: "Stripe",
    url: "https://boards.greenhouse.io/stripe",
  },
  {
    id: "gh:anthropic",
    provider: "greenhouse",
    label: "Anthropic",
    url: "https://job-boards.greenhouse.io/anthropic",
  },
  {
    id: "gh:cloudflare",
    provider: "greenhouse",
    label: "Cloudflare",
    url: "https://boards.greenhouse.io/cloudflare",
  },
  {
    id: "gh:figma",
    provider: "greenhouse",
    label: "Figma",
    url: "https://job-boards.greenhouse.io/figma",
  },
  {
    id: "gh:scaleai",
    provider: "greenhouse",
    label: "Scale AI",
    url: "https://boards.greenhouse.io/scaleai",
  },
  {
    id: "gh:isaraerospace",
    provider: "greenhouse",
    label: "Isar Aerospace",
    url: "https://job-boards.eu.greenhouse.io/isaraerospace",
  },
  // Ashby
  {
    id: "ab:openai",
    provider: "ashby",
    label: "OpenAI",
    url: "https://jobs.ashbyhq.com/openai",
  },
  {
    id: "ab:notion",
    provider: "ashby",
    label: "Notion",
    url: "https://jobs.ashbyhq.com/notion",
  },
  {
    id: "ab:vercel",
    provider: "ashby",
    label: "Vercel",
    url: "https://jobs.ashbyhq.com/vercel",
  },
  {
    id: "ab:linear",
    provider: "ashby",
    label: "Linear",
    url: "https://jobs.ashbyhq.com/linear",
  },
  {
    id: "ab:huggingface",
    provider: "ashby",
    label: "Hugging Face",
    url: "https://jobs.ashbyhq.com/huggingface",
  },
  // Workday
  {
    id: "wd:nvidia:NVIDIAExternalCareerSite",
    provider: "workday",
    label: "NVIDIA",
    url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
  },
  {
    id: "wd:salesforce:External_Career_Site",
    provider: "workday",
    label: "Salesforce",
    url: "https://salesforce.wd12.myworkdayjobs.com/External_Career_Site",
  },
  {
    id: "wd:intel:External",
    provider: "workday",
    label: "Intel",
    url: "https://intel.wd1.myworkdayjobs.com/External",
  },
  {
    id: "wd:adobe:external_experienced",
    provider: "workday",
    label: "Adobe",
    url: "https://adobe.wd5.myworkdayjobs.com/external_experienced",
  },
  // Lever
  {
    id: "lv:palantir",
    provider: "lever",
    label: "Palantir",
    url: "https://jobs.lever.co/palantir",
  },
  {
    id: "lv:spotify",
    provider: "lever",
    label: "Spotify",
    url: "https://jobs.lever.co/spotify",
  },
  // SmartRecruiters
  {
    id: "sr:Visa",
    provider: "smartrecruiters",
    label: "Visa",
    url: "https://jobs.smartrecruiters.com/Visa",
  },
  {
    id: "sr:BoschGroup",
    provider: "smartrecruiters",
    label: "Bosch Group",
    url: "https://jobs.smartrecruiters.com/BoschGroup",
  },
];

export const CURATED_BOARD_PACKS: BoardDirectoryPack[] = [
  {
    id: "ai-labs",
    name: "AI & Foundation Labs",
    description: "OpenAI, Anthropic, Hugging Face, Scale AI, Databricks, NVIDIA",
    boards: [
      { id: "ab:openai", provider: "ashby", label: "OpenAI", url: "https://jobs.ashbyhq.com/openai" },
      { id: "gh:anthropic", provider: "greenhouse", label: "Anthropic", url: "https://job-boards.greenhouse.io/anthropic" },
      { id: "ab:huggingface", provider: "ashby", label: "Hugging Face", url: "https://jobs.ashbyhq.com/huggingface" },
      { id: "gh:scaleai", provider: "greenhouse", label: "Scale AI", url: "https://boards.greenhouse.io/scaleai" },
      { id: "gh:databricks", provider: "greenhouse", label: "Databricks", url: "https://boards.greenhouse.io/databricks" },
      { id: "wd:nvidia:NVIDIAExternalCareerSite", provider: "workday", label: "NVIDIA", url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite" },
    ],
  },
  {
    id: "cloud-devtools",
    name: "Cloud, Infra & DevTools",
    description: "Vercel, Supabase, Linear, Retool, Cloudflare, Fivetran, Mattermost",
    boards: [
      { id: "ab:vercel", provider: "ashby", label: "Vercel", url: "https://jobs.ashbyhq.com/vercel" },
      { id: "ab:supabase", provider: "ashby", label: "Supabase", url: "https://jobs.ashbyhq.com/supabase" },
      { id: "ab:linear", provider: "ashby", label: "Linear", url: "https://jobs.ashbyhq.com/linear" },
      { id: "ab:retool", provider: "ashby", label: "Retool", url: "https://jobs.ashbyhq.com/retool" },
      { id: "gh:cloudflare", provider: "greenhouse", label: "Cloudflare", url: "https://boards.greenhouse.io/cloudflare" },
      { id: "lv:fivetran", provider: "lever", label: "Fivetran", url: "https://jobs.lever.co/fivetran" },
      { id: "lv:mattermost", provider: "lever", label: "Mattermost", url: "https://jobs.lever.co/mattermost" },
    ],
  },
  {
    id: "enterprise-brands",
    name: "Enterprise & Global Tech",
    description: "Salesforce, Intel, Adobe, Workday, LinkedIn, Bosch Group, Adidas",
    boards: [
      { id: "wd:salesforce:External_Career_Site", provider: "workday", label: "Salesforce", url: "https://salesforce.wd12.myworkdayjobs.com/External_Career_Site" },
      { id: "wd:intel:External", provider: "workday", label: "Intel", url: "https://intel.wd1.myworkdayjobs.com/External" },
      { id: "wd:adobe:external_experienced", provider: "workday", label: "Adobe", url: "https://adobe.wd5.myworkdayjobs.com/external_experienced" },
      { id: "wd:workday:Workday_Jobs", provider: "workday", label: "Workday", url: "https://workday.wd5.myworkdayjobs.com/Workday_Jobs" },
      { id: "sr:LinkedIn", provider: "smartrecruiters", label: "LinkedIn", url: "https://jobs.smartrecruiters.com/LinkedIn" },
      { id: "sr:BoschGroup", provider: "smartrecruiters", label: "Bosch Group", url: "https://jobs.smartrecruiters.com/BoschGroup" },
      { id: "sr:adidas", provider: "smartrecruiters", label: "Adidas", url: "https://jobs.smartrecruiters.com/adidas" },
    ],
  },
  {
    id: "fintech-product",
    name: "Fintech, Product & Media",
    description: "Stripe, Ramp, Coinbase, Visa, Notion, Figma, Spotify, Reddit, Discord, Palantir, Isar Aerospace",
    boards: [
      { id: "gh:stripe", provider: "greenhouse", label: "Stripe", url: "https://boards.greenhouse.io/stripe" },
      { id: "ab:ramp", provider: "ashby", label: "Ramp", url: "https://jobs.ashbyhq.com/ramp" },
      { id: "gh:coinbase", provider: "greenhouse", label: "Coinbase", url: "https://boards.greenhouse.io/coinbase" },
      { id: "sr:Visa", provider: "smartrecruiters", label: "Visa", url: "https://jobs.smartrecruiters.com/Visa" },
      { id: "ab:notion", provider: "ashby", label: "Notion", url: "https://jobs.ashbyhq.com/notion" },
      { id: "gh:figma", provider: "greenhouse", label: "Figma", url: "https://job-boards.greenhouse.io/figma" },
      { id: "lv:spotify", provider: "lever", label: "Spotify", url: "https://jobs.lever.co/spotify" },
      { id: "gh:reddit", provider: "greenhouse", label: "Reddit", url: "https://boards.greenhouse.io/reddit" },
      { id: "gh:discord", provider: "greenhouse", label: "Discord", url: "https://boards.greenhouse.io/discord" },
      { id: "lv:palantir", provider: "lever", label: "Palantir", url: "https://jobs.lever.co/palantir" },
      { id: "gh:isaraerospace", provider: "greenhouse", label: "Isar Aerospace", url: "https://job-boards.eu.greenhouse.io/isaraerospace" },
    ],
  },
];

export const ALL_DIRECTORY_BOARDS: JobBoardConfig[] = (() => {
  const seen = new Map<string, JobBoardConfig>();
  for (const board of [...STARTER_JOB_BOARDS, ...CURATED_BOARD_PACKS.flatMap((p) => p.boards)]) {
    if (!seen.has(board.url)) seen.set(board.url, board);
  }
  return [...seen.values()];
})();

function humanizeSlug(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function parseBoardUrl(input: string): ParsedBoardTarget {
  const value = input.trim();
  if (!value) {
    throw new Error(
      "Enter a Greenhouse, Workday, Lever, Ashby, SmartRecruiters, or Workable careers URL."
    );
  }

  const parsed = URL.parse(value.includes("://") ? value : `https://${value}`);
  if (!parsed || parsed.protocol !== "https:") {
    throw new Error("Enter an HTTPS board URL for a supported career board.");
  }

  const host = parsed.hostname.toLowerCase();

  // 1. Greenhouse
  if (/^(?:job-boards(?:\.eu)?|boards)\.greenhouse\.io$/.test(host)) {
    const match = /^\/([\w-]+)(?:\/jobs\/\d+)?\/?$/.exec(parsed.pathname);
    if (!match) {
      throw new Error("Enter a valid Greenhouse board URL, such as https://boards.greenhouse.io/stripe.");
    }
    const slug = match[1];
    return {
      provider: "greenhouse",
      canonicalUrl: `https://${host}/${slug}`,
      apiEndpoint: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`,
      defaultLabel: humanizeSlug(slug),
    };
  }

  // 2. Workday (*.wdN.myworkdayjobs.com[/<locale>]/<site>)
  const wdHostMatch = /^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com$/.exec(host);
  if (wdHostMatch) {
    const tenant = wdHostMatch[1];
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length === 0) {
      throw new Error(
        `Enter a Workday site path, such as https://${host}/External_Career_Site.`
      );
    }
    const first = segments[0];
    const hasLocale = /^[a-z]{2}(?:-[A-Z]{2}|-[a-z]{2})$/i.test(first);
    const site = hasLocale ? segments[1] : first;
    if (!site || site === "job" || site === "details") {
      throw new Error(
        `Enter a Workday site path, such as https://${host}/External_Career_Site.`
      );
    }
    return {
      provider: "workday",
      canonicalUrl: `https://${host}/${site}`,
      apiEndpoint: `https://${host}/wday/cxs/${encodeURIComponent(tenant)}/${encodeURIComponent(site)}/jobs`,
      defaultLabel: humanizeSlug(tenant),
      workdayTenant: tenant,
      workdaySite: site,
    };
  }

  // 3. Lever (jobs.lever.co/<slug> or jobs.eu.lever.co/<slug>)
  const leverHostMatch = /^jobs(?:\.(eu))?\.lever\.co$/.exec(host);
  if (leverHostMatch) {
    const isEu = Boolean(leverHostMatch[1]);
    const match = /^\/([\w.-]+)(?:\/[\w-]+)?\/?$/.exec(parsed.pathname);
    if (!match) {
      throw new Error("Enter a valid Lever board URL, such as https://jobs.lever.co/spotify.");
    }
    const slug = match[1];
    const apiHost = isEu ? "api.eu.lever.co" : "api.lever.co";
    return {
      provider: "lever",
      canonicalUrl: `https://${host}/${slug}`,
      apiEndpoint: `https://${apiHost}/v0/postings/${encodeURIComponent(slug)}?mode=json`,
      defaultLabel: humanizeSlug(slug),
    };
  }

  // 4. Ashby (jobs.ashbyhq.com/<slug>)
  if (host === "jobs.ashbyhq.com") {
    const match = /^\/([\w.-]+)(?:\/[\w.-]+)*\/?$/.exec(parsed.pathname);
    if (!match) {
      throw new Error("Enter a valid Ashby board URL, such as https://jobs.ashbyhq.com/openai.");
    }
    const slug = match[1];
    return {
      provider: "ashby",
      canonicalUrl: `https://jobs.ashbyhq.com/${slug}`,
      apiEndpoint: `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`,
      defaultLabel: humanizeSlug(slug),
      slug,
    };
  }

  // 5. SmartRecruiters (jobs.smartrecruiters.com/<company> or careers.smartrecruiters.com/<company>)
  if (/^(?:jobs|careers|www)\.smartrecruiters\.com$/.test(host)) {
    const match = /^\/([\w.-]+)(?:\/.*)?$/.exec(parsed.pathname);
    if (!match) {
      throw new Error(
        "Enter a valid SmartRecruiters board URL, such as https://jobs.smartrecruiters.com/Visa."
      );
    }
    const slug = match[1];
    return {
      provider: "smartrecruiters",
      canonicalUrl: `https://jobs.smartrecruiters.com/${slug}`,
      apiEndpoint: `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings`,
      defaultLabel: humanizeSlug(slug),
      slug,
    };
  }

  // 6. Workable (apply.workable.com/<slug>)
  if (host === "apply.workable.com") {
    const match = /^\/([\w-]+)(?:\/j\/[\w-]+)?\/?$/.exec(parsed.pathname);
    if (!match) {
      throw new Error(
        "Enter a valid Workable board URL, such as https://apply.workable.com/acme."
      );
    }
    const slug = match[1];
    return {
      provider: "workable",
      canonicalUrl: `https://apply.workable.com/${slug}`,
      apiEndpoint: `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(slug)}`,
      defaultLabel: humanizeSlug(slug),
      slug,
    };
  }

  throw new Error(
    "Unsupported board host. Supports Greenhouse, Workday, Lever, Ashby, SmartRecruiters, and Workable URLs."
  );
}

function normalizeWorkdayPublished(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed) && Number.isFinite(Date.parse(trimmed))) {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  const now = Date.now();
  if (lower.includes("today")) {
    return new Date(now).toISOString().slice(0, 10);
  }
  if (lower.includes("yesterday")) {
    return new Date(now - 86_400_000).toISOString().slice(0, 10);
  }
  const daysMatch = /(\d+)\+?\s+day/i.exec(lower);
  if (daysMatch) {
    const days = parseInt(daysMatch[1], 10);
    if (Number.isFinite(days)) {
      return new Date(now - days * 86_400_000).toISOString().slice(0, 10);
    }
  }
  return undefined;
}

const GREENHOUSE_CACHE_TTL_MS = 120_000;
const GREENHOUSE_CACHE_MAX_ENTRIES = 60;
const greenhouseBoardCache = new Map<
  string,
  { expiresAt: number; jobs: Opening[] }
>();

function readGreenhouseCache(cacheKey: string): Opening[] | null {
  const hit = greenhouseBoardCache.get(cacheKey);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    greenhouseBoardCache.delete(cacheKey);
    return null;
  }
  return hit.jobs;
}

function writeGreenhouseCache(cacheKey: string, jobs: Opening[]): void {
  if (greenhouseBoardCache.size >= GREENHOUSE_CACHE_MAX_ENTRIES) {
    const oldestKey = greenhouseBoardCache.keys().next().value;
    if (oldestKey) greenhouseBoardCache.delete(oldestKey);
  }
  greenhouseBoardCache.set(cacheKey, {
    expiresAt: Date.now() + GREENHOUSE_CACHE_TTL_MS,
    jobs,
  });
}

function matchesSearchText(job: Opening, searchText?: string): boolean {
  const term = searchText?.trim().toLowerCase();
  if (!term) return true;
  const haystack = `${job.title} ${job.employer} ${job.location} ${job.department || ""}`.toLowerCase();
  return haystack.includes(term);
}

function sliceBoardListResult(
  board: ParsedBoardTarget,
  allJobs: Opening[],
  searchText: string | undefined,
  offset: number,
  limit: number | undefined
): LoadBoardResult {
  const filtered = searchText?.trim()
    ? allJobs.filter((job) => matchesSearchText(job, searchText))
    : allJobs;
  const totalAvailable = filtered.length;
  const jobs = limit !== undefined ? filtered.slice(offset, offset + limit) : filtered;
  const nextOffset = offset + jobs.length;

  return {
    board,
    jobs,
    totalAvailable,
    hasMore: nextOffset < totalAvailable,
    nextOffset,
  };
}

export async function loadBoardOpenings(
  input: string,
  signal: AbortSignal,
  options: LoadBoardOptions = {},
  request: typeof fetch = fetch
): Promise<LoadBoardResult> {
  const target = parseBoardUrl(input);
  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  const hasExplicitLimit = typeof options.limit === "number" && Number.isFinite(options.limit);
  const limit = hasExplicitLimit ? Math.max(1, Math.min(100, Math.floor(options.limit!))) : undefined;
  const employerOverride = options.label?.trim() || "";
  const cacheKey = `${target.apiEndpoint}::${employerOverride}`;

  if (target.provider === "greenhouse") {
    const cachedJobs = request === fetch ? readGreenhouseCache(cacheKey) : null;
    let resolvedJobs: Opening[];

    if (cachedJobs) {
      resolvedJobs = cachedJobs;
    } else {
      const response = await request(target.apiEndpoint, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (response.status === 404) {
        throw new Error("Board not found. Check the Greenhouse board URL.");
      }
      if (!response.ok) {
        throw new Error("Greenhouse could not load this board.");
      }
      const data = await response.json();
      if (!Array.isArray(data?.jobs)) {
        throw new Error("Greenhouse returned an unreadable board.");
      }
      const parsedJobs: Opening[] = data.jobs.map(
        (job: {
          id?: number;
          title?: string;
          absolute_url?: string;
          location?: { name?: string };
          company_name?: string;
          first_published?: string;
          departments?: Array<{ name?: string }>;
        }) => {
          const url = URL.parse(job?.absolute_url ?? "");
          if (typeof job?.id !== "number" || typeof job.title !== "string" || url?.protocol !== "https:") {
            throw new Error("Greenhouse returned an unreadable posting.");
          }
          const employer =
            employerOverride ||
            job.company_name?.trim() ||
            target.defaultLabel;
          return {
            id: job.id,
            title: job.title,
            url: url.href,
            location: job.location?.name ?? "",
            employer,
            published: job.first_published,
            department: job.departments?.[0]?.name || undefined,
            provider: "greenhouse" as const,
            boardUrl: target.canonicalUrl,
          };
        }
      );
      if (request === fetch) {
        writeGreenhouseCache(cacheKey, parsedJobs);
      }
      resolvedJobs = parsedJobs;
    }

    return sliceBoardListResult(target, resolvedJobs, options.searchText, offset, limit);
  }

  if (target.provider === "ashby") {
    const cachedJobs = request === fetch ? readGreenhouseCache(cacheKey) : null;
    let resolvedJobs: Opening[];

    if (cachedJobs) {
      resolvedJobs = cachedJobs;
    } else {
      const response = await request(target.apiEndpoint, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (response.status === 404) {
        throw new Error("Ashby job board not found.");
      }
      if (!response.ok) {
        throw new Error(`Ashby could not load this board (${response.status}).`);
      }
      const data = await response.json();
      if (!Array.isArray(data?.jobs)) {
        throw new Error("Ashby returned an unreadable board.");
      }
      const employer = employerOverride || target.defaultLabel;
      const parsedJobs: Opening[] = [];
      for (const item of data.jobs as Array<{
        id?: string;
        title?: string;
        location?: string;
        department?: string;
        team?: string;
        isListed?: boolean;
        isRemote?: boolean;
        workplaceType?: string;
        publishedAt?: string;
        jobUrl?: string;
        applyUrl?: string;
      }>) {
        if (item?.isListed === false || typeof item?.title !== "string") continue;
        const parsedUrl = URL.parse(item.jobUrl || item.applyUrl || "");
        if (!parsedUrl || parsedUrl.protocol !== "https:") continue;
        const loc =
          item.location?.trim() ||
          (item.isRemote ? "Remote" : item.workplaceType || "");
        parsedJobs.push({
          id: `ab:${item.id || parsedUrl.pathname}`,
          title: item.title,
          location: loc,
          department: item.department || item.team || undefined,
          url: parsedUrl.href,
          employer,
          published: item.publishedAt,
          provider: "ashby",
          boardUrl: target.canonicalUrl,
        });
      }
      if (request === fetch) {
        writeGreenhouseCache(cacheKey, parsedJobs);
      }
      resolvedJobs = parsedJobs;
    }

    return sliceBoardListResult(target, resolvedJobs, options.searchText, offset, limit);
  }

  if (target.provider === "smartrecruiters") {
    const srUrl = new URL(target.apiEndpoint);
    const effectiveLimit = limit ?? 20;
    srUrl.searchParams.set("limit", String(effectiveLimit));
    srUrl.searchParams.set("offset", String(offset));
    if (options.searchText?.trim()) {
      srUrl.searchParams.set("q", options.searchText.trim());
    }

    const response = await request(srUrl.toString(), {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (response.status === 404) {
      throw new Error("SmartRecruiters career site not found.");
    }
    if (!response.ok) {
      throw new Error(`SmartRecruiters returned status ${response.status}.`);
    }
    const data = await response.json();
    if (!Array.isArray(data?.content)) {
      throw new Error("SmartRecruiters returned an unreadable job feed.");
    }
    const slug = target.slug || "";
    const jobs: Opening[] = [];
    for (const item of data.content as Array<{
      id?: string;
      name?: string;
      releasedDate?: string;
      company?: { identifier?: string; name?: string };
      department?: { label?: string };
      location?: { city?: string; region?: string; country?: string; remote?: boolean };
    }>) {
      if (typeof item?.id !== "string" || typeof item?.name !== "string") continue;
      const companyId = item.company?.identifier || slug;
      const postingUrl = URL.parse(
        `https://jobs.smartrecruiters.com/${encodeURIComponent(companyId)}/${encodeURIComponent(item.id)}`
      );
      if (!postingUrl) continue;
      const locParts = [
        item.location?.city,
        item.location?.region,
        item.location?.country?.toUpperCase(),
      ].filter(Boolean);
      const locationStr =
        locParts.length > 0
          ? item.location?.remote
            ? `${locParts.join(", ")} (Remote)`
            : locParts.join(", ")
          : item.location?.remote
            ? "Remote"
            : "";
      jobs.push({
        id: `sr:${item.id}`,
        title: item.name,
        location: locationStr,
        department: item.department?.label || undefined,
        url: postingUrl.href,
        employer: employerOverride || item.company?.name?.trim() || target.defaultLabel,
        published: item.releasedDate,
        provider: "smartrecruiters",
        boardUrl: target.canonicalUrl,
      });
    }
    const rawCount = data.content.length;
    const totalAvailable =
      typeof data.totalFound === "number" && Number.isFinite(data.totalFound)
        ? data.totalFound
        : options.knownTotal;
    const nextOffset = offset + rawCount;
    const hasMore =
      rawCount > 0 &&
      (totalAvailable !== undefined ? nextOffset < totalAvailable : rawCount >= effectiveLimit);

    return {
      board: target,
      jobs,
      totalAvailable,
      hasMore,
      nextOffset,
    };
  }

  if (target.provider === "workable") {
    const cachedJobs = request === fetch ? readGreenhouseCache(cacheKey) : null;
    let resolvedJobs: Opening[];

    if (cachedJobs) {
      resolvedJobs = cachedJobs;
    } else {
      const response = await request(target.apiEndpoint, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (response.status === 404) {
        throw new Error("Workable career board not found.");
      }
      if (!response.ok) {
        throw new Error(`Workable returned status ${response.status}.`);
      }
      const data = await response.json();
      if (!Array.isArray(data?.jobs)) {
        throw new Error("Workable returned an unreadable job feed.");
      }
      const employer = employerOverride || data.name?.trim() || target.defaultLabel;
      const slug = target.slug || "";
      const parsedJobs: Opening[] = [];
      for (const item of data.jobs as Array<{
        title?: string;
        shortcode?: string;
        url?: string;
        department?: string;
        published_on?: string;
        telecommuting?: boolean;
        city?: string;
        state?: string;
        country?: string;
        location?: { city?: string; region?: string; country?: string };
      }>) {
        if (typeof item?.title !== "string") continue;
        const fallbackUrl = item.shortcode
          ? `https://apply.workable.com/${encodeURIComponent(slug)}/j/${encodeURIComponent(item.shortcode)}`
          : "";
        const parsedUrl = URL.parse(item.url || fallbackUrl);
        if (!parsedUrl || parsedUrl.protocol !== "https:") continue;
        const city = item.city || item.location?.city;
        const region = item.state || item.location?.region;
        const country = item.country || item.location?.country;
        const locParts = [city, region, country].filter(Boolean);
        const locationStr =
          locParts.length > 0 ? locParts.join(", ") : item.telecommuting ? "Remote" : "";
        parsedJobs.push({
          id: `wk:${item.shortcode || parsedUrl.pathname}`,
          title: item.title,
          location: locationStr,
          department: item.department || undefined,
          url: parsedUrl.href,
          employer,
          published: item.published_on,
          provider: "workable",
          boardUrl: target.canonicalUrl,
        });
      }
      if (request === fetch) {
        writeGreenhouseCache(cacheKey, parsedJobs);
      }
      resolvedJobs = parsedJobs;
    }

    return sliceBoardListResult(target, resolvedJobs, options.searchText, offset, limit);
  }

  if (target.provider === "workday") {
    const response = await request(target.apiEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        appliedFacets: {},
        limit: 20,
        offset,
        searchText: options.searchText?.trim() || "",
      }),
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (response.status === 404) {
      throw new Error("Workday career site not found.");
    }
    if (!response.ok) {
      throw new Error(`Workday returned status ${response.status}.`);
    }
    const data = await response.json();
    if (!Array.isArray(data?.jobPostings)) {
      throw new Error("Workday returned an unreadable job feed.");
    }
    const rawCount = data.jobPostings.length;
    const reportedTotal =
      typeof data.total === "number" && (data.total > 0 || offset === 0)
        ? data.total
        : undefined;
    const totalAvailable = reportedTotal ?? options.knownTotal;
    const nextOffset = offset + rawCount;
    const hasMore =
      rawCount === 20 &&
      (totalAvailable === undefined || nextOffset < totalAvailable);

    const employer = options.label?.trim() || target.defaultLabel;
    const jobs: Opening[] = [];
    for (const item of data.jobPostings as Array<{
      title?: string;
      externalPath?: string;
      locationsText?: string;
      postedOn?: string;
      bulletFields?: string[];
    }>) {
      if (typeof item?.title !== "string" || typeof item?.externalPath !== "string") {
        continue;
      }
      const cleanPath = item.externalPath.startsWith("/")
        ? item.externalPath
        : `/${item.externalPath}`;
      const jobUrl = URL.parse(`${target.canonicalUrl}${cleanPath}`);
      if (!jobUrl || jobUrl.protocol !== "https:") continue;
      jobs.push({
        id: `wd:${item.bulletFields?.[0] || cleanPath}`,
        title: item.title,
        location: item.locationsText || "",
        url: jobUrl.href,
        employer,
        published: normalizeWorkdayPublished(item.postedOn),
        provider: "workday",
        boardUrl: target.canonicalUrl,
      });
    }
    return {
      board: target,
      jobs,
      totalAvailable,
      hasMore,
      nextOffset,
    };
  }

  // Lever (supports skip & limit natively on /v0/postings)
  const leverUrl = new URL(target.apiEndpoint);
  if (limit !== undefined) {
    leverUrl.searchParams.set("limit", String(limit));
  }
  if (offset > 0) {
    leverUrl.searchParams.set("skip", String(offset));
  }
  const response = await request(leverUrl.toString(), {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (response.status === 404) {
    throw new Error("Board not found. Check the Lever board URL.");
  }
  if (!response.ok) {
    throw new Error(`Lever could not load this board (${response.status}).`);
  }
  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error("Lever returned an unreadable board.");
  }
  const employer = options.label?.trim() || target.defaultLabel;
  const jobs: Opening[] = [];
  for (const item of data as Array<{
    id?: string;
    text?: string;
    hostedUrl?: string;
    applyUrl?: string;
    createdAt?: number;
    categories?: {
      location?: string;
      team?: string;
      department?: string;
      commitment?: string;
    };
  }>) {
    const rawUrl = item?.hostedUrl || item?.applyUrl || "";
    const parsedUrl = URL.parse(rawUrl);
    if (!parsedUrl || parsedUrl.protocol !== "https:" || typeof item?.text !== "string") {
      continue;
    }
    const normalizedJob: Opening = {
      id: `lv:${item.id || parsedUrl.pathname}`,
      title: item.text,
      location: item.categories?.location || "",
      department: item.categories?.department || item.categories?.team || undefined,
      url: parsedUrl.href,
      employer,
      published:
        typeof item.createdAt === "number" && Number.isFinite(item.createdAt)
          ? new Date(item.createdAt).toISOString()
          : undefined,
      provider: "lever",
      boardUrl: target.canonicalUrl,
    };
    if (matchesSearchText(normalizedJob, options.searchText)) {
      jobs.push(normalizedJob);
    }
  }
  const rawCount = data.length;
  const nextOffset = offset + rawCount;
  const effectivePageSize = limit ?? 100;
  const hasMore = rawCount >= effectivePageSize;
  return {
    board: target,
    jobs,
    totalAvailable: hasMore ? undefined : nextOffset,
    hasMore,
    nextOffset,
  };
}

export async function loadMultipleBoards(
  boards: Array<{
    id?: string;
    url: string;
    label?: string;
    offset?: number;
    knownTotal?: number;
  }>,
  signal: AbortSignal,
  options: { searchText?: string; limit?: number; request?: typeof fetch } = {}
): Promise<{ jobs: Opening[]; boardStatuses: BoardStatus[] }> {
  const request = options.request ?? fetch;
  const settled = await Promise.allSettled(
    boards.map(async (entry) => {
      const target = parseBoardUrl(entry.url);
      const label = entry.label?.trim() || target.defaultLabel;
      const result = await loadBoardOpenings(
        entry.url,
        signal,
        {
          label,
          searchText: options.searchText,
          offset: entry.offset,
          limit: options.limit,
          knownTotal: entry.knownTotal,
        },
        request
      );
      return {
        id: entry.id || target.canonicalUrl,
        provider: target.provider,
        label,
        url: target.canonicalUrl,
        jobs: result.jobs,
        totalAvailable: result.totalAvailable,
        hasMore: result.hasMore,
        nextOffset: result.nextOffset,
      };
    })
  );

  const deduped = new Map<string, Opening>();
  const boardStatuses: BoardStatus[] = [];

  settled.forEach((outcome, index) => {
    const entry = boards[index];
    if (outcome.status === "fulfilled") {
      const { id, provider, label, url, jobs, totalAvailable, hasMore, nextOffset } =
        outcome.value;
      boardStatuses.push({
        id,
        provider,
        label,
        url,
        ok: true,
        count: jobs.length,
        totalAvailable,
        hasMore,
        nextOffset,
      });
      for (const job of jobs) {
        if (!deduped.has(job.url)) {
          deduped.set(job.url, job);
        }
      }
    } else {
      let provider: BoardProvider = "greenhouse";
      let canonicalUrl = entry.url;
      let fallbackLabel = entry.label || entry.url;
      try {
        const parsed = parseBoardUrl(entry.url);
        provider = parsed.provider;
        canonicalUrl = parsed.canonicalUrl;
        fallbackLabel = entry.label?.trim() || parsed.defaultLabel;
      } catch {
        // invalid URL
      }
      boardStatuses.push({
        id: entry.id || canonicalUrl,
        provider,
        label: fallbackLabel,
        url: canonicalUrl,
        ok: false,
        count: 0,
        totalAvailable: entry.knownTotal,
        hasMore: false,
        nextOffset: entry.offset ?? 0,
        error:
          outcome.reason instanceof Error
            ? outcome.reason.message
            : "Board temporarily unavailable.",
      });
    }
  });

  const jobs = [...deduped.values()].sort((a, b) => {
    const ta = a.published ? Date.parse(a.published) : 0;
    const tb = b.published ? Date.parse(b.published) : 0;
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });

  return { jobs, boardStatuses };
}

export function filterOpenings(
  jobs: Opening[],
  query: string,
  location = "",
  options: { provider?: "all" | BoardProvider; employer?: string } = {}
): Opening[] {
  const term = query.trim().toLowerCase();
  const providerFilter = options.provider || "all";
  const employerFilter = options.employer || "";

  return jobs.filter((job) => {
    if (providerFilter !== "all" && job.provider && job.provider !== providerFilter) {
      return false;
    }
    if (employerFilter && job.employer !== employerFilter) {
      return false;
    }
    if (location && job.location !== location) {
      return false;
    }
    if (!term) return true;
    const haystack = `${job.title} ${job.employer} ${job.location} ${job.department || ""}`.toLowerCase();
    return haystack.includes(term);
  });
}

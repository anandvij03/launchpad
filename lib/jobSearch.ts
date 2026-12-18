import type { BoardProvider, Opening } from "./jobBoards";

const europeanCountries = "AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT MD MC ME NL MK NO PL PT RO SM RS SK SI ES SE CH TR UA GB VA RU".split(" ");

const PROVIDER_DOMAINS: Record<BoardProvider, string[]> = {
  greenhouse: ["greenhouse.io"],
  workday: ["myworkdayjobs.com"],
  lever: ["lever.co"],
  ashby: ["ashbyhq.com"],
  smartrecruiters: ["smartrecruiters.com"],
  workable: ["workable.com"],
};

export function jobSearchPayload(
  title: string,
  region: string,
  board: "all" | BoardProvider = "all"
) {
  const terms = title.trim().toLowerCase().split(/\s+/);
  const patterns = terms.map((term) => {
    if (/^intern(?:s|ship|ships)?$/.test(term)) return "\\bintern(?:s|ship|ships)?\\b";
    return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  const countries = region === "europe" ? europeanCountries : region ? [region.toUpperCase()] : [];
  const payload: Record<string, unknown> = {
    limit: 10,
    page: 0,
    posted_at_max_age_days: 90,
    is_closed: false,
    job_title_pattern_and: patterns,
    job_country_code_or: countries,
  };
  if (board !== "all") {
    payload.url_domain_or = PROVIDER_DOMAINS[board];
  }
  return payload;
}

type ProviderJob = {
  id?: number;
  job_title?: string;
  company?: string;
  location?: string;
  date_posted?: string;
  final_url?: string;
  url?: string;
};

function inferProviderFromUrl(href: string): BoardProvider | undefined {
  const lower = href.toLowerCase();
  if (lower.includes("greenhouse.io")) return "greenhouse";
  if (lower.includes("myworkdayjobs.com")) return "workday";
  if (lower.includes("lever.co")) return "lever";
  if (lower.includes("ashbyhq.com")) return "ashby";
  if (lower.includes("smartrecruiters.com")) return "smartrecruiters";
  if (lower.includes("workable.com")) return "workable";
  return undefined;
}

export function searchResults(payload: { data?: ProviderJob[] }): Opening[] {
  if (!Array.isArray(payload?.data)) throw Error("Invalid search response");
  const jobs = new Map<string, Opening>();
  for (const item of payload.data) {
    const url = [item?.final_url, item?.url]
      .map((value) => URL.parse(value ?? ""))
      .find((link) => link?.protocol === "https:");
    if (!url || typeof item.id !== "number" || !item.job_title || !item.company) continue;
    const sourceUrl = item.url || url.href;
    jobs.set(url.href, {
      id: item.id,
      title: item.job_title,
      employer: item.company,
      location: item.location || "",
      published: item.date_posted,
      url: url.href,
      provider: inferProviderFromUrl(sourceUrl) ?? inferProviderFromUrl(url.href),
    });
  }
  return [...jobs.values()];
}

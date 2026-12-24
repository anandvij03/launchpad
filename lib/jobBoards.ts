export type BoardProvider =
  | "greenhouse"
  | "workday"
  | "lever"
  | "ashby"
  | "smartrecruiters"
  | "workable";

export type AerospaceSector =
  | "launch"
  | "space"
  | "defense"
  | "aviation"
  | "primes"
  | "deeptech";

export const ALL_AEROSPACE_SECTORS: AerospaceSector[] = [
  "launch",
  "space",
  "defense",
  "aviation",
  "primes",
  "deeptech",
];

export const SECTOR_META: Record<
  AerospaceSector,
  { label: string; shortLabel: string; description: string }
> = {
  launch: {
    label: "Launch & Propulsion",
    shortLabel: "Launch & Prop",
    description: "Orbital rockets, rocket engines, hypersonics & propulsion systems",
  },
  space: {
    label: "Space & Satellites",
    shortLabel: "Space & Sat",
    description: "Spacecraft, orbital stations, SAR constellations & space manufacturing",
  },
  defense: {
    label: "Defense & Autonomy",
    shortLabel: "Defense & Auto",
    description: "Autonomous systems, UAV interceptors, AI defense & precision manufacturing",
  },
  aviation: {
    label: "Aviation & eVTOL",
    shortLabel: "Aviation & eVTOL",
    description: "Electric vertical flight, supersonic jets & autonomous drone delivery",
  },
  primes: {
    label: "Primes & Aero Engines",
    shortLabel: "Primes & Engines",
    description: "Global aircraft OEMs, jet propulsion primes & aerospace tier-1 leaders",
  },
  deeptech: {
    label: "Deep Tech & Robotics",
    shortLabel: "Deep Tech",
    description: "AI, silicon, industrial robotics & engineering software",
  },
};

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
  employerDomain?: string;
  logoUrl?: string;
  sector?: AerospaceSector;
  compensation?: string;
  employmentType?: string;
  workplaceType?: string;
};

export interface OpeningDetail {
  url: string;
  title?: string;
  employer?: string;
  location?: string;
  department?: string;
  published?: string;
  employmentType?: string;
  workplaceType?: string;
  compensation?: string;
  applyUrl?: string;
  logoUrl?: string;
  sections: Array<{ heading?: string; body: string }>;
  descriptionText: string;
}

export interface JobBoardConfig {
  id: string;
  provider: BoardProvider;
  label: string;
  url: string;
  domain?: string;
  sector?: AerospaceSector;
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
  // Launch & Propulsion (Greenhouse)
  {
    id: "gh:spacex",
    provider: "greenhouse",
    label: "SpaceX",
    url: "https://boards.greenhouse.io/spacex",
    domain: "spacex.com",
    sector: "launch",
  },
  {
    id: "gh:rocketlab",
    provider: "greenhouse",
    label: "Rocket Lab",
    url: "https://boards.greenhouse.io/rocketlab",
    domain: "rocketlabusa.com",
    sector: "launch",
  },
  {
    id: "gh:relativity",
    provider: "greenhouse",
    label: "Relativity Space",
    url: "https://boards.greenhouse.io/relativity",
    domain: "relativityspace.com",
    sector: "launch",
  },
  {
    id: "gh:isaraerospace",
    provider: "greenhouse",
    label: "Isar Aerospace",
    url: "https://job-boards.eu.greenhouse.io/isaraerospace",
    domain: "isaraerospace.com",
    sector: "launch",
  },
  {
    id: "gh:stokespace",
    provider: "greenhouse",
    label: "Stoke Space",
    url: "https://boards.greenhouse.io/stokespace",
    domain: "stokespace.com",
    sector: "launch",
  },
  {
    id: "gh:ursamajor",
    provider: "greenhouse",
    label: "Ursa Major",
    url: "https://job-boards.greenhouse.io/ursamajor",
    domain: "ursamajor.com",
    sector: "launch",
  },
  // Space & Satellites
  {
    id: "gh:vast",
    provider: "greenhouse",
    label: "Vast",
    url: "https://boards.greenhouse.io/vast",
    domain: "vastspace.com",
    sector: "space",
  },
  {
    id: "gh:astranis",
    provider: "greenhouse",
    label: "Astranis",
    url: "https://job-boards.greenhouse.io/astranis",
    domain: "astranis.com",
    sector: "space",
  },
  {
    id: "gh:samaraaerospace",
    provider: "greenhouse",
    label: "Samara Aerospace",
    url: "https://boards.greenhouse.io/samaraaerospace",
    domain: "samaraaerospace.com",
    sector: "space",
  },
  {
    id: "ab:the-exploration-company",
    provider: "ashby",
    label: "The Exploration Company",
    url: "https://jobs.ashbyhq.com/the-exploration-company",
    domain: "explorationcompany.com",
    sector: "space",
  },
  {
    id: "ab:apex",
    provider: "ashby",
    label: "Apex",
    url: "https://jobs.ashbyhq.com/apex",
    domain: "apexspace.com",
    sector: "space",
  },
  {
    id: "ab:iceye",
    provider: "ashby",
    label: "ICEYE",
    url: "https://jobs.ashbyhq.com/iceye",
    domain: "iceye.com",
    sector: "space",
  },
  {
    id: "ab:varda",
    provider: "ashby",
    label: "Varda Space",
    url: "https://jobs.ashbyhq.com/varda",
    domain: "varda.com",
    sector: "space",
  },
  // Defense & Autonomy
  {
    id: "gh:anduril",
    provider: "greenhouse",
    label: "Anduril",
    url: "https://boards.greenhouse.io/anduril",
    domain: "anduril.com",
    sector: "defense",
  },
  {
    id: "gh:helsing",
    provider: "greenhouse",
    label: "Helsing",
    url: "https://boards.greenhouse.io/helsing",
    domain: "helsing.ai",
    sector: "defense",
  },
  {
    id: "ab:hadrian",
    provider: "ashby",
    label: "Hadrian",
    url: "https://jobs.ashbyhq.com/hadrian",
    domain: "hadrian.co",
    sector: "defense",
  },
  {
    id: "ab:saronic",
    provider: "ashby",
    label: "Saronic",
    url: "https://jobs.ashbyhq.com/saronic",
    domain: "saronic.com",
    sector: "defense",
  },
  {
    id: "ab:shieldai",
    provider: "ashby",
    label: "Shield AI",
    url: "https://jobs.ashbyhq.com/shieldai",
    domain: "shield.ai",
    sector: "defense",
  },
  {
    id: "ab:cambridgeaerospace",
    provider: "ashby",
    label: "Cambridge Aerospace",
    url: "https://jobs.ashbyhq.com/cambridgeaerospace",
    domain: "cambridgeaerospace.com",
    sector: "defense",
  },
  {
    id: "lv:palantir",
    provider: "lever",
    label: "Palantir",
    url: "https://jobs.lever.co/palantir",
    domain: "palantir.com",
    sector: "defense",
  },
  // Aviation, eVTOL & Next-Gen Flight
  {
    id: "gh:archeraviation",
    provider: "greenhouse",
    label: "Archer Aviation",
    url: "https://boards.greenhouse.io/archeraviation",
    domain: "archer.com",
    sector: "aviation",
  },
  {
    id: "gh:flyzipline",
    provider: "greenhouse",
    label: "Zipline",
    url: "https://boards.greenhouse.io/flyzipline",
    domain: "flyzipline.com",
    sector: "aviation",
  },
  {
    id: "gh:skydio",
    provider: "greenhouse",
    label: "Skydio",
    url: "https://job-boards.greenhouse.io/skydio",
    domain: "skydio.com",
    sector: "aviation",
  },
  {
    id: "gh:boomsupersonic",
    provider: "greenhouse",
    label: "Boom Supersonic",
    url: "https://job-boards.greenhouse.io/boomsupersonic",
    domain: "boomsupersonic.com",
    sector: "aviation",
  },
  {
    id: "gh:hermeus",
    provider: "greenhouse",
    label: "Hermeus",
    url: "https://job-boards.greenhouse.io/hermeus",
    domain: "hermeus.com",
    sector: "aviation",
  },
  {
    id: "ab:airbound",
    provider: "ashby",
    label: "Airbound",
    url: "https://jobs.ashbyhq.com/airbound",
    domain: "airbound.co",
    sector: "aviation",
  },
  {
    id: "sr:CycloTech",
    provider: "smartrecruiters",
    label: "CycloTech",
    url: "https://jobs.smartrecruiters.com/CycloTech",
    domain: "cyclotech.at",
    sector: "aviation",
  },
  // Global Aerospace Primes & Engines
  {
    id: "wd:blueorigin:BlueOrigin",
    provider: "workday",
    label: "Blue Origin",
    url: "https://blueorigin.wd5.myworkdayjobs.com/BlueOrigin",
    domain: "blueorigin.com",
    sector: "launch",
  },
  {
    id: "wd:boeing:EXTERNAL_CAREERS",
    provider: "workday",
    label: "Boeing",
    url: "https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS",
    domain: "boeing.com",
    sector: "primes",
  },
  {
    id: "wd:ag:Airbus",
    provider: "workday",
    label: "Airbus",
    url: "https://ag.wd3.myworkdayjobs.com/Airbus",
    domain: "airbus.com",
    sector: "primes",
  },
  {
    id: "wd:geaerospace:GE_ExternalSite",
    provider: "workday",
    label: "GE Aerospace",
    url: "https://geaerospace.wd5.myworkdayjobs.com/GE_ExternalSite",
    domain: "geaerospace.com",
    sector: "primes",
  },
  {
    id: "wd:rollsroyce:professional",
    provider: "workday",
    label: "Rolls-Royce",
    url: "https://rollsroyce.wd3.myworkdayjobs.com/professional",
    domain: "rolls-royce.com",
    sector: "primes",
  },
  {
    id: "wd:globalhr:REC_RTX_Ext_Gateway",
    provider: "workday",
    label: "RTX (Raytheon / P&W)",
    url: "https://globalhr.wd5.myworkdayjobs.com/REC_RTX_Ext_Gateway",
    domain: "rtx.com",
    sector: "primes",
  },
  // AI, Software, Cloud, Hardware & Enterprise (kept broad for all engineers)
  {
    id: "wd:nvidia:NVIDIAExternalCareerSite",
    provider: "workday",
    label: "NVIDIA",
    url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite",
    domain: "nvidia.com",
    sector: "deeptech",
  },
  {
    id: "ab:openai",
    provider: "ashby",
    label: "OpenAI",
    url: "https://jobs.ashbyhq.com/openai",
    domain: "openai.com",
    sector: "deeptech",
  },
  {
    id: "gh:anthropic",
    provider: "greenhouse",
    label: "Anthropic",
    url: "https://job-boards.greenhouse.io/anthropic",
    domain: "anthropic.com",
    sector: "deeptech",
  },
  {
    id: "gh:databricks",
    provider: "greenhouse",
    label: "Databricks",
    url: "https://boards.greenhouse.io/databricks",
    domain: "databricks.com",
    sector: "deeptech",
  },
  {
    id: "gh:scaleai",
    provider: "greenhouse",
    label: "Scale AI",
    url: "https://boards.greenhouse.io/scaleai",
    domain: "scale.com",
    sector: "deeptech",
  },
  {
    id: "ab:huggingface",
    provider: "ashby",
    label: "Hugging Face",
    url: "https://jobs.ashbyhq.com/huggingface",
    domain: "huggingface.co",
    sector: "deeptech",
  },
  {
    id: "gh:stripe",
    provider: "greenhouse",
    label: "Stripe",
    url: "https://boards.greenhouse.io/stripe",
    domain: "stripe.com",
    sector: "deeptech",
  },
  {
    id: "gh:cloudflare",
    provider: "greenhouse",
    label: "Cloudflare",
    url: "https://boards.greenhouse.io/cloudflare",
    domain: "cloudflare.com",
    sector: "deeptech",
  },
  {
    id: "gh:figma",
    provider: "greenhouse",
    label: "Figma",
    url: "https://job-boards.greenhouse.io/figma",
    domain: "figma.com",
    sector: "deeptech",
  },
  {
    id: "ab:notion",
    provider: "ashby",
    label: "Notion",
    url: "https://jobs.ashbyhq.com/notion",
    domain: "notion.so",
    sector: "deeptech",
  },
  {
    id: "ab:vercel",
    provider: "ashby",
    label: "Vercel",
    url: "https://jobs.ashbyhq.com/vercel",
    domain: "vercel.com",
    sector: "deeptech",
  },
  {
    id: "ab:linear",
    provider: "ashby",
    label: "Linear",
    url: "https://jobs.ashbyhq.com/linear",
    domain: "linear.app",
    sector: "deeptech",
  },
  {
    id: "ab:supabase",
    provider: "ashby",
    label: "Supabase",
    url: "https://jobs.ashbyhq.com/supabase",
    domain: "supabase.com",
    sector: "deeptech",
  },
  {
    id: "ab:ramp",
    provider: "ashby",
    label: "Ramp",
    url: "https://jobs.ashbyhq.com/ramp",
    domain: "ramp.com",
    sector: "deeptech",
  },
  {
    id: "gh:coinbase",
    provider: "greenhouse",
    label: "Coinbase",
    url: "https://boards.greenhouse.io/coinbase",
    domain: "coinbase.com",
    sector: "deeptech",
  },
  {
    id: "gh:reddit",
    provider: "greenhouse",
    label: "Reddit",
    url: "https://boards.greenhouse.io/reddit",
    domain: "reddit.com",
    sector: "deeptech",
  },
  {
    id: "gh:discord",
    provider: "greenhouse",
    label: "Discord",
    url: "https://boards.greenhouse.io/discord",
    domain: "discord.com",
    sector: "deeptech",
  },
  {
    id: "lv:spotify",
    provider: "lever",
    label: "Spotify",
    url: "https://jobs.lever.co/spotify",
    domain: "spotify.com",
    sector: "deeptech",
  },
  {
    id: "wd:salesforce:External_Career_Site",
    provider: "workday",
    label: "Salesforce",
    url: "https://salesforce.wd12.myworkdayjobs.com/External_Career_Site",
    domain: "salesforce.com",
    sector: "deeptech",
  },
  {
    id: "wd:intel:External",
    provider: "workday",
    label: "Intel",
    url: "https://intel.wd1.myworkdayjobs.com/External",
    domain: "intel.com",
    sector: "deeptech",
  },
  {
    id: "wd:adobe:external_experienced",
    provider: "workday",
    label: "Adobe",
    url: "https://adobe.wd5.myworkdayjobs.com/external_experienced",
    domain: "adobe.com",
    sector: "deeptech",
  },
  {
    id: "sr:Visa",
    provider: "smartrecruiters",
    label: "Visa",
    url: "https://jobs.smartrecruiters.com/Visa",
    domain: "visa.com",
    sector: "deeptech",
  },
  {
    id: "sr:BoschGroup",
    provider: "smartrecruiters",
    label: "Bosch Group",
    url: "https://jobs.smartrecruiters.com/BoschGroup",
    domain: "bosch.com",
    sector: "deeptech",
  },
];

export const CURATED_BOARD_PACKS: BoardDirectoryPack[] = [
  {
    id: "launch-propulsion",
    name: "Launch & Propulsion",
    description: "SpaceX, Blue Origin, Rocket Lab, Relativity Space, Isar Aerospace, Stoke Space, Ursa Major",
    boards: STARTER_JOB_BOARDS.filter((b) => b.sector === "launch"),
  },
  {
    id: "space-satellites",
    name: "Space & Satellites",
    description: "Vast, Astranis, Samara Aerospace, The Exploration Company, Apex, ICEYE, Varda Space",
    boards: STARTER_JOB_BOARDS.filter((b) => b.sector === "space"),
  },
  {
    id: "defense-autonomy",
    name: "Defense & Autonomy",
    description: "Anduril, Helsing, Hadrian, Saronic, Shield AI, Cambridge Aerospace, Palantir",
    boards: STARTER_JOB_BOARDS.filter((b) => b.sector === "defense"),
  },
  {
    id: "aviation-evtol",
    name: "Aviation, eVTOL & Drones",
    description: "Archer Aviation, Zipline, Skydio, Boom Supersonic, Hermeus, Airbound, CycloTech",
    boards: STARTER_JOB_BOARDS.filter((b) => b.sector === "aviation"),
  },
  {
    id: "aero-primes",
    name: "Global Aerospace Primes",
    description: "Boeing, Airbus, GE Aerospace, Rolls-Royce, RTX (Raytheon / Pratt & Whitney / Collins)",
    boards: STARTER_JOB_BOARDS.filter((b) => b.sector === "primes"),
  },
  {
    id: "deeptech-ai",
    name: "Deep Tech & Robotics",
    description: "NVIDIA, OpenAI, Anthropic, Scale AI, Databricks, Bosch Group",
    boards: [
      { id: "wd:nvidia:NVIDIAExternalCareerSite", provider: "workday", label: "NVIDIA", url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite", domain: "nvidia.com", sector: "deeptech" },
      { id: "ab:openai", provider: "ashby", label: "OpenAI", url: "https://jobs.ashbyhq.com/openai", domain: "openai.com", sector: "deeptech" },
      { id: "gh:anthropic", provider: "greenhouse", label: "Anthropic", url: "https://job-boards.greenhouse.io/anthropic", domain: "anthropic.com", sector: "deeptech" },
      { id: "gh:scaleai", provider: "greenhouse", label: "Scale AI", url: "https://boards.greenhouse.io/scaleai", domain: "scale.com", sector: "deeptech" },
      { id: "gh:databricks", provider: "greenhouse", label: "Databricks", url: "https://boards.greenhouse.io/databricks", domain: "databricks.com", sector: "deeptech" },
      { id: "sr:BoschGroup", provider: "smartrecruiters", label: "Bosch Group", url: "https://jobs.smartrecruiters.com/BoschGroup", domain: "bosch.com", sector: "deeptech" },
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

const COMPANY_DOMAIN_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = {
    // Additional aerospace & tech domains for auto-sourced boards
    "firefly aerospace": "fireflyspace.com",
    "firefly": "fireflyspace.com",
    "impulse space": "impulsespace.com",
    "muon space": "muonspace.com",
    "k2 space": "k2space.com",
    "planet labs": "planet.com",
    "planet": "planet.com",
    "loft orbital": "loftorbital.com",
    "orbex": "orbex.space",
    "skyrora": "skyrora.com",
    "d-orbit": "dorbit.space",
    "dorbit": "dorbit.space",
    "exotrail": "exotrail.com",
    "rocket factory augsburg": "rfa.space",
    "rfa": "rfa.space",
    "zeroavia": "zeroavia.com",
    "joby aviation": "jobyaviation.com",
    "joby": "jobyaviation.com",
    "beta technologies": "beta.team",
    "wisk": "wisk.aero",
    "heart aerospace": "heartaerospace.com",
    "quantum systems": "quantum-systems.com",
    "destinus": "destinus.com",
    "sierra space": "sierraspace.com",
    "axiom space": "axiomspace.com",
    "redwire": "redwirespace.com",
    "blacksky": "blacksky.com",
    "spire global": "spire.com",
    "capella space": "capellaspace.com",
    "umbra": "umbra.space",
    "true anomaly": "trueanomaly.space",
    "mach industries": "machindustries.com",
    "castelion": "castelion.com",
    "epirus": "epirusinc.com",
    "pyka": "flypyka.com",
    "wing": "wing.com",
    "safran": "safran-group.com",
    "arianegroup": "ariane.group",
    "thales": "thalesgroup.com",
    "ohb": "ohb.de",
    "gulfstream": "gulfstream.com",
    "leonardo": "leonardo.com",
    "lockheed martin": "lockheedmartin.com",
    "northrop grumman": "northropgrumman.com",
    "l3harris": "l3harris.com",
    "honeywell": "honeywell.com",
    "honeywell aerospace": "aerospace.honeywell.com",
    "embraer": "embraer.com",
    "raytheon": "rtx.com",
    "pratt & whitney": "prattwhitney.com",
    "collins aerospace": "collinsaerospace.com",
    "vertical aerospace": "vertical-aerospace.com",
    "stripe": "stripe.com",
    "figma": "figma.com",
    "cloudflare": "cloudflare.com",
    "notion": "notion.so",
    "vercel": "vercel.com",
    "linear": "linear.app",
    "hugging face": "huggingface.co",
    "spotify": "spotify.com",
    "salesforce": "salesforce.com",
    "intel": "intel.com",
    "adobe": "adobe.com",
    "visa": "visa.com",
    "coinbase": "coinbase.com",
    "ramp": "ramp.com",
    "reddit": "reddit.com",
    "discord": "discord.com",
    "supabase": "supabase.com",
    "retool": "retool.com",
  };
  for (const board of ALL_DIRECTORY_BOARDS) {
    if (board.domain) {
      map[board.label.toLowerCase()] = board.domain;
    }
  }
  return map;
})();

const COMPANY_SECTOR_BY_URL: Map<string, AerospaceSector> = new Map(
  ALL_DIRECTORY_BOARDS.filter((b) => b.sector).map((b) => [b.url.toLowerCase(), b.sector!])
);

const GENERIC_ATS_HOST_RE =
  /(?:greenhouse\.io|myworkdayjobs\.com|lever\.co|ashbyhq\.com|smartrecruiters\.com|workable\.com|linkedin\.com|indeed\.com|glassdoor\.com)$/i;

export function resolveEmployerDomain(
  employer: string,
  boardUrl?: string,
  jobUrl?: string
): string | undefined {
  const key = employer.trim().toLowerCase();
  if (key && COMPANY_DOMAIN_MAP[key]) return COMPANY_DOMAIN_MAP[key];
  const compact = key.replace(/\b(?:inc|llc|ltd|corp|co|gmbh|ag|sa|plc)\b\.?/g, "").trim();
  if (compact && COMPANY_DOMAIN_MAP[compact]) return COMPANY_DOMAIN_MAP[compact];

  // Try extracting non-ATS hostname directly from jobUrl or boardUrl
  for (const candidate of [jobUrl, boardUrl]) {
    if (!candidate) continue;
    const parsed = URL.parse(candidate);
    if (!parsed) continue;
    const host = parsed.hostname.toLowerCase().replace(/^www\.|^careers\.|^jobs\./, "");
    if (host && !GENERIC_ATS_HOST_RE.test(host) && host.includes(".")) {
      return host;
    }
  }
  return undefined;
}

export function inferAerospaceSector(
  employer: string,
  title?: string,
  boardUrl?: string
): AerospaceSector {
  if (boardUrl) {
    const known = COMPANY_SECTOR_BY_URL.get(boardUrl.toLowerCase());
    if (known) return known;
  }
  const text = `${employer} ${title || ""}`.toLowerCase();
  if (/\b(?:rocket|propulsion|thruster|launcher|orbital launch|cryogenic|raptor|merlin|combustion|hypersonic|ramjet|scramjet)\b/.test(text)) {
    return "launch";
  }
  if (/\b(?:satellite|spacecraft|orbital|space station|constellation|lunar|mars|astro|avionics|gnc|payload|telemetry|orbit)\b/.test(text)) {
    return "space";
  }
  if (/\b(?:defense|defence|autonomous|uav|uas|drone|interceptor|radar|electronic warfare|missile|tactical|munition|sonar|maritime autonomy)\b/.test(text)) {
    return "defense";
  }
  if (/\b(?:evtol|vtol|aircraft|aviation|flight test|aerodynamic|supersonic|airframe|airworthiness|rotorcraft|helicopter|turbine|airliner)\b/.test(text)) {
    return "aviation";
  }
  if (/\b(?:boeing|airbus|lockheed|northrop|raytheon|rtx|rolls-royce|ge aerospace|safran|thales|leonardo|gulfstream|embraer|honeywell|l3harris|bae systems)\b/.test(text)) {
    return "primes";
  }
  return "deeptech";
}

export function buildEmployerLogoUrl(domain?: string): string | undefined {
  if (!domain) return undefined;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
}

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
  const limit = hasExplicitLimit ? Math.max(1, Math.min(250, Math.floor(options.limit!))) : undefined;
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
        employmentType?: string;
        compensation?: { compensationTierSummary?: string };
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
        const opening: Opening = {
          id: `ab:${item.id || parsedUrl.pathname}`,
          title: item.title,
          location: loc,
          department: item.department || item.team || undefined,
          url: parsedUrl.href,
          employer,
          published: item.publishedAt,
          provider: "ashby",
          boardUrl: target.canonicalUrl,
        };
        if (item.compensation?.compensationTierSummary) {
          opening.compensation = item.compensation.compensationTierSummary;
        }
        if (item.employmentType) {
          opening.employmentType = item.employmentType;
        }
        if (item.workplaceType) {
          opening.workplaceType = item.workplaceType;
        } else if (item.isRemote) {
          opening.workplaceType = "Remote";
        }
        parsedJobs.push(opening);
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
    domain?: string;
    sector?: AerospaceSector;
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
      const enrichedJobs: Opening[] = result.jobs.map((job) => {
        const employerDomain =
          job.employerDomain ||
          entry.domain ||
          resolveEmployerDomain(job.employer, target.canonicalUrl, job.url);
        const logoUrl = job.logoUrl || buildEmployerLogoUrl(employerDomain);
        const sector =
          job.sector ||
          entry.sector ||
          inferAerospaceSector(job.employer, job.title, target.canonicalUrl);
        return {
          ...job,
          employerDomain,
          logoUrl,
          sector,
        };
      });
      return {
        id: entry.id || target.canonicalUrl,
        provider: target.provider,
        label,
        url: target.canonicalUrl,
        jobs: enrichedJobs,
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
  options: {
    provider?: "all" | BoardProvider;
    employer?: string;
    sector?: "all" | AerospaceSector;
  } = {}
): Opening[] {
  const term = query.trim().toLowerCase();
  const providerFilter = options.provider || "all";
  const employerFilter = options.employer || "";
  const sectorFilter = options.sector || "all";

  return jobs.filter((job) => {
    if (providerFilter !== "all" && job.provider && job.provider !== providerFilter) {
      return false;
    }
    if (sectorFilter !== "all" && job.sector && job.sector !== sectorFilter) {
      return false;
    }
    if (employerFilter && job.employer !== employerFilter) {
      return false;
    }
    if (location && job.location !== location) {
      return false;
    }
    if (!term) return true;
    const haystack = `${job.title} ${job.employer} ${job.location} ${job.department || ""} ${job.sector ? SECTOR_META[job.sector]?.label : ""}`.toLowerCase();
    return haystack.includes(term);
  });
}

function decodeHtmlEntitiesOnce(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&bull;/gi, "•")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : "";
    });
}

export function htmlToPlainText(raw?: string | null): string {
  if (!raw) return "";
  // Greenhouse often double-escapes HTML tags (&lt;p&gt;...&lt;/p&gt;), so decode once first
  const decodedFirst = /&lt;(?:p|div|ul|ol|li|br|h[1-6]|strong|em|b|i|a)\b/i.test(raw)
    ? decodeHtmlEntitiesOnce(raw)
    : raw;

  const text = decodedFirst
    .replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|section|article|blockquote|tr)>/gi, "\n\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<h[1-6]\b[^>]*>/gi, "\n\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/li>/gi, "")
    .replace(/<\/(?:ul|ol)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");

  return decodeHtmlEntitiesOnce(text)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parsePostingDetailUrl(input: string): {
  provider: BoardProvider;
  apiEndpoint: string;
  canonicalUrl: string;
  jobId?: string;
} {
  const parsed = URL.parse(input.trim());
  if (!parsed || parsed.protocol !== "https:") {
    throw new Error("Posting URL must use HTTPS.");
  }
  const host = parsed.hostname.toLowerCase();

  // Greenhouse: /<slug>/jobs/<id>
  if (/^(?:job-boards(?:\.eu)?|boards)\.greenhouse\.io$/.test(host)) {
    const match = /^\/([\w-]+)\/jobs\/(\d+)\/?$/.exec(parsed.pathname);
    if (!match) throw new Error("Not a valid Greenhouse job posting URL.");
    const [, slug, jobId] = match;
    return {
      provider: "greenhouse",
      apiEndpoint: `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs/${encodeURIComponent(jobId)}`,
      canonicalUrl: parsed.href,
      jobId,
    };
  }

  // Lever: /<slug>/<postingId>
  const leverMatch = /^jobs(?:\.(eu))?\.lever\.co$/.exec(host);
  if (leverMatch) {
    const isEu = Boolean(leverMatch[1]);
    const match = /^\/([\w.-]+)\/([\w-]+)\/?$/.exec(parsed.pathname);
    if (!match) throw new Error("Not a valid Lever job posting URL.");
    const [, slug, postingId] = match;
    const apiHost = isEu ? "api.eu.lever.co" : "api.lever.co";
    return {
      provider: "lever",
      apiEndpoint: `https://${apiHost}/v0/postings/${encodeURIComponent(slug)}/${encodeURIComponent(postingId)}`,
      canonicalUrl: parsed.href,
      jobId: postingId,
    };
  }

  // Ashby: /<slug>/<jobId>
  if (host === "jobs.ashbyhq.com") {
    const match = /^\/([\w.-]+)\/([\w.-]+)\/?/.exec(parsed.pathname);
    if (!match) throw new Error("Not a valid Ashby job posting URL.");
    const [, slug, jobId] = match;
    return {
      provider: "ashby",
      apiEndpoint: `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`,
      canonicalUrl: parsed.href,
      jobId,
    };
  }

  // SmartRecruiters: /<company>/<postingId>
  if (/^(?:jobs|careers|www)\.smartrecruiters\.com$/.test(host)) {
    const match = /^\/([\w.-]+)\/([\w-]+)\/?$/.exec(parsed.pathname);
    if (!match) throw new Error("Not a valid SmartRecruiters job posting URL.");
    const [, company, postingId] = match;
    return {
      provider: "smartrecruiters",
      apiEndpoint: `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company)}/postings/${encodeURIComponent(postingId)}`,
      canonicalUrl: parsed.href,
      jobId: postingId,
    };
  }

  // Workable: /<slug>/j/<shortcode>
  if (host === "apply.workable.com") {
    const match = /^\/([\w-]+)\/j\/([\w-]+)\/?$/.exec(parsed.pathname);
    if (!match) throw new Error("Not a valid Workable job posting URL.");
    const [, slug, shortcode] = match;
    return {
      provider: "workable",
      apiEndpoint: `https://apply.workable.com/api/v2/accounts/${encodeURIComponent(slug)}/jobs/${encodeURIComponent(shortcode)}`,
      canonicalUrl: parsed.href,
      jobId: shortcode,
    };
  }

  // Workday: <tenant>.<wdN>.myworkdayjobs.com[/locale]/<site>/job/...
  const wdHostMatch = /^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com$/.exec(host);
  if (wdHostMatch) {
    const tenant = wdHostMatch[1];
    const segments = parsed.pathname.split("/").filter(Boolean);
    const hasLocale = segments[0] && /^[a-z]{2}(?:-[A-Z]{2}|-[a-z]{2})$/i.test(segments[0]);
    const siteIdx = hasLocale ? 1 : 0;
    const site = segments[siteIdx];
    const rest = segments.slice(siteIdx + 1);
    if (!site || rest[0] !== "job" || rest.length < 2) {
      throw new Error("Not a valid Workday job posting URL.");
    }
    const jobPath = rest.map((s) => encodeURIComponent(s)).join("/");
    return {
      provider: "workday",
      apiEndpoint: `https://${host}/wday/cxs/${encodeURIComponent(tenant)}/${encodeURIComponent(site)}/${jobPath}`,
      canonicalUrl: parsed.href,
      jobId: rest[rest.length - 1],
    };
  }

  throw new Error("Live job details are only available for supported career board hosts.");
}

export async function loadPostingDetail(
  inputUrl: string,
  signal: AbortSignal,
  request: typeof fetch = fetch
): Promise<OpeningDetail> {
  const target = parsePostingDetailUrl(inputUrl);

  const response = await request(target.apiEndpoint, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Could not load full job details (${response.status}).`);
  }

  const data = await response.json();

  if (target.provider === "greenhouse") {
    const body = htmlToPlainText(data?.content);
    return {
      url: target.canonicalUrl,
      title: typeof data?.title === "string" ? data.title : undefined,
      employer: typeof data?.company_name === "string" ? data.company_name : undefined,
      location: typeof data?.location?.name === "string" ? data.location.name : undefined,
      department: Array.isArray(data?.departments) ? data.departments[0]?.name : undefined,
      published: typeof data?.first_published === "string" ? data.first_published : undefined,
      applyUrl: typeof data?.absolute_url === "string" ? data.absolute_url : target.canonicalUrl,
      sections: body ? [{ body }] : [],
      descriptionText: body,
    };
  }

  if (target.provider === "lever") {
    const sections: Array<{ heading?: string; body: string }> = [];
    const intro = htmlToPlainText(data?.descriptionPlain || data?.description);
    if (intro) sections.push({ body: intro });
    if (Array.isArray(data?.lists)) {
      for (const list of data.lists as Array<{ text?: string; content?: string }>) {
        const listBody = htmlToPlainText(list?.content);
        if (listBody) {
          sections.push({
            heading: typeof list?.text === "string" ? list.text.trim() : undefined,
            body: listBody,
          });
        }
      }
    }
    const extra = htmlToPlainText(data?.additionalPlain || data?.additional);
    if (extra) sections.push({ heading: "Additional Information", body: extra });

    const sr = data?.salaryRange;
    const compensation =
      sr && typeof sr.min === "number" && typeof sr.max === "number"
        ? `${sr.currency || ""} ${sr.min.toLocaleString()} – ${sr.max.toLocaleString()}${sr.interval ? ` / ${sr.interval}` : ""}`.trim()
        : undefined;

    return {
      url: target.canonicalUrl,
      title: typeof data?.text === "string" ? data.text : undefined,
      location: typeof data?.categories?.location === "string" ? data.categories.location : undefined,
      department: data?.categories?.department || data?.categories?.team || undefined,
      employmentType: typeof data?.categories?.commitment === "string" ? data.categories.commitment : undefined,
      workplaceType: typeof data?.workplaceType === "string" ? data.workplaceType : undefined,
      compensation,
      published:
        typeof data?.createdAt === "number" && Number.isFinite(data.createdAt)
          ? new Date(data.createdAt).toISOString()
          : undefined,
      applyUrl:
        typeof data?.applyUrl === "string"
          ? data.applyUrl
          : typeof data?.hostedUrl === "string"
            ? data.hostedUrl
            : target.canonicalUrl,
      sections,
      descriptionText: sections.map((s) => (s.heading ? `${s.heading}\n${s.body}` : s.body)).join("\n\n"),
    };
  }

  if (target.provider === "ashby") {
    const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
    const match = jobs.find(
      (j: { id?: string; jobUrl?: string; applyUrl?: string }) =>
        (target.jobId && j?.id === target.jobId) ||
        j?.jobUrl === target.canonicalUrl ||
        j?.applyUrl === target.canonicalUrl
    );
    if (!match) {
      throw new Error("This Ashby posting is no longer listed.");
    }
    const body = htmlToPlainText(match.descriptionPlain || match.descriptionHtml);
    return {
      url: target.canonicalUrl,
      title: typeof match.title === "string" ? match.title : undefined,
      location: typeof match.location === "string" ? match.location : match.isRemote ? "Remote" : undefined,
      department: match.department || match.team || undefined,
      employmentType: typeof match.employmentType === "string" ? match.employmentType : undefined,
      workplaceType: typeof match.workplaceType === "string" ? match.workplaceType : match.isRemote ? "Remote" : undefined,
      compensation: match.compensation?.compensationTierSummary || undefined,
      published: typeof match.publishedAt === "string" ? match.publishedAt : undefined,
      applyUrl: match.applyUrl || match.jobUrl || target.canonicalUrl,
      sections: body ? [{ body }] : [],
      descriptionText: body,
    };
  }

  if (target.provider === "smartrecruiters") {
    const rawSections = data?.jobAd?.sections ?? {};
    const sectionOrder: Array<[string, string]> = [
      ["companyDescription", "About the Company"],
      ["jobDescription", "Job Description"],
      ["qualifications", "Qualifications"],
      ["additionalInformation", "Additional Information"],
    ];
    const sections: Array<{ heading?: string; body: string }> = [];
    for (const [key, fallbackHeading] of sectionOrder) {
      const sec = rawSections[key];
      if (!sec || typeof sec.text !== "string") continue;
      const body = htmlToPlainText(sec.text);
      if (body) {
        sections.push({
          heading: typeof sec.title === "string" && sec.title.trim() ? sec.title.trim() : fallbackHeading,
          body,
        });
      }
    }
    const loc = data?.location;
    const locParts = [loc?.city, loc?.region, loc?.country?.toUpperCase()].filter(Boolean);
    return {
      url: target.canonicalUrl,
      title: typeof data?.name === "string" ? data.name : undefined,
      employer: typeof data?.company?.name === "string" ? data.company.name : undefined,
      location: locParts.length > 0 ? locParts.join(", ") : loc?.remote ? "Remote" : undefined,
      department: data?.department?.label || undefined,
      employmentType: data?.typeOfEmployment?.label || undefined,
      workplaceType: loc?.remote ? "Remote" : undefined,
      published: typeof data?.releasedDate === "string" ? data.releasedDate : undefined,
      applyUrl: typeof data?.applyUrl === "string" ? data.applyUrl : target.canonicalUrl,
      sections,
      descriptionText: sections.map((s) => (s.heading ? `${s.heading}\n${s.body}` : s.body)).join("\n\n"),
    };
  }

  if (target.provider === "workable") {
    const sections: Array<{ heading?: string; body: string }> = [];
    const desc = htmlToPlainText(data?.description);
    if (desc) sections.push({ heading: "Job Description", body: desc });
    const reqs = htmlToPlainText(data?.requirements);
    if (reqs) sections.push({ heading: "Requirements", body: reqs });
    const benefits = htmlToPlainText(data?.benefits);
    if (benefits) sections.push({ heading: "Benefits", body: benefits });
    const loc = data?.location;
    const locParts = [loc?.city, loc?.region, loc?.country].filter(Boolean);
    return {
      url: target.canonicalUrl,
      title: typeof data?.title === "string" ? data.title : undefined,
      location: locParts.length > 0 ? locParts.join(", ") : undefined,
      department: typeof data?.department === "string" ? data.department : undefined,
      employmentType: typeof data?.employment_type === "string" ? data.employment_type : undefined,
      workplaceType: typeof data?.workplace_type === "string" ? data.workplace_type : undefined,
      published: typeof data?.published === "string" ? data.published : undefined,
      applyUrl: typeof data?.url === "string" ? data.url : target.canonicalUrl,
      logoUrl: typeof data?.company_logo_url === "string" ? data.company_logo_url : undefined,
      sections,
      descriptionText: sections.map((s) => (s.heading ? `${s.heading}\n${s.body}` : s.body)).join("\n\n"),
    };
  }

  // Workday
  const info = data?.jobPostingInfo ?? {};
  const body = htmlToPlainText(info.jobDescription);
  return {
    url: target.canonicalUrl,
    title: typeof info.title === "string" ? info.title : undefined,
    location: typeof info.location === "string" ? info.location : undefined,
    employmentType: typeof info.timeType === "string" ? info.timeType : undefined,
    published: normalizeWorkdayPublished(info.postedOn),
    applyUrl: typeof info.externalUrl === "string" ? info.externalUrl : target.canonicalUrl,
    sections: body ? [{ body }] : [],
    descriptionText: body,
  };
}

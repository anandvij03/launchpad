export type CommunityLevel = "graduate" | "undergraduate" | "both";
export type AliasKind = "discipline" | "program" | "institution";

export type AliasScope = "global" | "tracker";
export type AliasStatus = "active" | "revoked";

export interface AliasEntry {
  aliasNormalized: string;
  canonicalSlug: string;
  canonicalLabel: string;
  kind: AliasKind;
  scope?: AliasScope;
  status?: AliasStatus;
}

export interface CanonicalCommunitySummary {
  slug: string;
  name: string;
  level: CommunityLevel;
  categorySlug: string;
  degreeGroup: string;
  activeCycle: string;
  isLive: boolean;
  aliases?: string[];
}

export interface DuplicateMatch {
  community: CanonicalCommunitySummary;
  kind: "exact_purpose" | "high_similarity";
  score: number;
  reason: string;
}

/**
 * Default seed equivalences stored cleanly as data (mirrored into Convex
 * `community_aliases` so moderators can add/share new aliases without redeploying).
 */
export const DEFAULT_DISCIPLINE_GROUPS: {
  canonicalSlug: string;
  canonicalLabel: string;
  aliases: string[];
}[] = [
  {
    canonicalSlug: "aerospace-engineering",
    canonicalLabel: "Aerospace Engineering",
    aliases: [
      "aeroastro",
      "aero astro",
      "aero/astro",
      "aeronautics and astronautics",
      "aeronautics & astronautics",
      "aeronautical engineering",
      "astronautical engineering",
      "aerospace engineering",
      "aerospace",
      "ae",
      "aae",
    ],
  },
  {
    canonicalSlug: "life-sciences",
    canonicalLabel: "Life Sciences & Biosciences",
    aliases: [
      "bio",
      "biophd",
      "biosci",
      "bioscience",
      "biosciences",
      "biology",
      "biological sciences",
      "life science",
      "life sciences",
      "biomed",
      "biomedical sciences",
    ],
  },
  {
    canonicalSlug: "computer-science",
    canonicalLabel: "Computer Science",
    aliases: ["cs", "compsci", "comp sci", "computer science", "computing"],
  },
  {
    canonicalSlug: "artificial-intelligence",
    canonicalLabel: "Artificial Intelligence & ML",
    aliases: ["ai", "ml", "machine learning", "artificial intelligence", "deep learning"],
  },
  {
    canonicalSlug: "mechanical-engineering",
    canonicalLabel: "Mechanical Engineering",
    aliases: ["meche", "me", "mechanical engineering", "mech eng"],
  },
  {
    canonicalSlug: "electrical-engineering",
    canonicalLabel: "Electrical & Computer Engineering",
    aliases: [
      "ee",
      "ece",
      "eecs",
      "electrical engineering",
      "electrical and computer engineering",
    ],
  },
  {
    canonicalSlug: "chemical-engineering",
    canonicalLabel: "Chemical Engineering",
    aliases: ["cheme", "che", "chemical engineering"],
  },
  {
    canonicalSlug: "materials-science",
    canonicalLabel: "Materials Science & Engineering",
    aliases: [
      "matsci",
      "mse",
      "material science",
      "material science and engineering",
      "materials science",
      "materials science and engineering",
    ],
  },
  {
    canonicalSlug: "biomedical-engineering",
    canonicalLabel: "Biomedical Engineering",
    aliases: ["bme", "bioeng", "bioengineering", "biomedical engineering"],
  },
  {
    canonicalSlug: "robotics",
    canonicalLabel: "Robotics & Autonomous Systems",
    aliases: ["robotics", "autonomous systems", "robotic engineering"],
  },
  {
    canonicalSlug: "neuroscience",
    canonicalLabel: "Neuroscience",
    aliases: ["neuro", "neuroscience", "neurobiology", "neural science"],
  },
  {
    canonicalSlug: "physics",
    canonicalLabel: "Physics",
    aliases: ["phys", "physics", "applied physics"],
  },
  {
    canonicalSlug: "astronomy-astrophysics",
    canonicalLabel: "Astronomy & Astrophysics",
    aliases: ["astro", "astronomy", "astrophysics"],
  },
  {
    canonicalSlug: "economics",
    canonicalLabel: "Economics",
    aliases: ["econ", "economics", "econometrics"],
  },
  {
    canonicalSlug: "statistics",
    canonicalLabel: "Statistics & Biostatistics",
    aliases: ["stats", "stat", "statistics", "biostatistics", "biostats"],
  },
  {
    canonicalSlug: "mathematics",
    canonicalLabel: "Mathematics",
    aliases: ["math", "maths", "mathematics", "applied math", "applied mathematics"],
  },
  {
    canonicalSlug: "social-sciences",
    canonicalLabel: "Social Sciences",
    aliases: ["social science", "social sciences", "political science", "public policy", "sociology", "criminology"],
  },
  {
    canonicalSlug: "medicine-health",
    canonicalLabel: "Medicine & Clinical Health",
    aliases: ["med", "medicine", "md"],
  },
  {
    canonicalSlug: "psychology",
    canonicalLabel: "Psychology & Cognitive Science",
    aliases: [
      "psych",
      "psychology",
      "clinical psych",
      "clinical psychology",
      "counseling psychology",
      "developmental psychology",
      "cognitive psychology",
      "cognitive science",
      "behavioral science",
      "behavioral sciences",
      "i o psychology",
      "general psychology",
      "school psychology",
      "psyd",
    ],
  },
  {
    canonicalSlug: "chemistry",
    canonicalLabel: "Chemistry & Chemical Biology",
    aliases: ["chem", "chemistry", "chemical biology", "organic chemistry", "physical chemistry"],
  },
  {
    canonicalSlug: "civil-engineering",
    canonicalLabel: "Civil & Environmental Engineering",
    aliases: [
      "cee",
      "civil engineering",
      "environmental engineering",
      "civil and environmental engineering",
      "structural engineering",
    ],
  },
  {
    canonicalSlug: "earth-science",
    canonicalLabel: "Earth, Atmospheric & Ocean Science",
    aliases: [
      "geology",
      "geosciences",
      "earth science",
      "earth sciences",
      "atmospheric science",
      "oceanography",
      "environment",
      "environmental science",
      "environmental sciences",
    ],
  },
  {
    canonicalSlug: "information-science",
    canonicalLabel: "Information Science & HCI",
    aliases: [
      "info sci",
      "information science",
      "information studies",
      "hci",
      "human computer interaction",
      "library science",
      "library sciences",
    ],
  },
  {
    canonicalSlug: "business-management",
    canonicalLabel: "Business, Finance & Management",
    aliases: ["business", "management", "finance", "marketing", "organizational behavior", "business school"],
  },
  {
    canonicalSlug: "public-health",
    canonicalLabel: "Public Health & Epidemiology",
    aliases: ["public health", "mph", "epidemiology", "population health", "global health"],
  },
  {
    canonicalSlug: "nursing",
    canonicalLabel: "Nursing & Health Sciences",
    aliases: ["nursing", "health sciences", "health science"],
  },
  {
    canonicalSlug: "social-work",
    canonicalLabel: "Social Work & Welfare",
    aliases: ["social work", "social welfare", "human dev", "human development"],
  },
  {
    canonicalSlug: "education",
    canonicalLabel: "Education",
    aliases: ["education", "ed", "edd", "educational psychology"],
  },
  {
    canonicalSlug: "architecture-design",
    canonicalLabel: "Architecture, Urban Planning & Design",
    aliases: ["architecture", "urban planning", "design", "design and architecture"],
  },
  {
    canonicalSlug: "english-literature",
    canonicalLabel: "English & Comparative Literature",
    aliases: ["english", "comp lit", "comparative literature", "creative writing", "literature"],
  },
  {
    canonicalSlug: "philosophy",
    canonicalLabel: "Philosophy",
    aliases: ["phil", "philosophy"],
  },
  {
    canonicalSlug: "history",
    canonicalLabel: "History & Art History",
    aliases: ["history", "art history", "archaeology", "anthropology"],
  },
  {
    canonicalSlug: "linguistics",
    canonicalLabel: "Linguistics & Communication",
    aliases: ["linguistics", "communication", "media", "film and media"],
  },
  {
    canonicalSlug: "music-arts",
    canonicalLabel: "Music & Performing Arts",
    aliases: ["music", "performing arts", "studio art", "arts administration"],
  },
  {
    canonicalSlug: "veterinary-medicine",
    canonicalLabel: "Veterinary Medicine",
    aliases: ["vet", "veterinary", "veterinary medicine", "dvm"],
  },
  {
    canonicalSlug: "humanities",
    canonicalLabel: "Humanities & Law",
    aliases: ["humanities", "law", "jd", "religion", "theology"],
  },
];

export const DISCIPLINE_OPTIONS = DEFAULT_DISCIPLINE_GROUPS.map((g) => ({
  slug: g.canonicalSlug,
  label: g.canonicalLabel,
}));

export const DEGREE_GROUPS_BY_LEVEL: Record<
  Exclude<CommunityLevel, "both">,
  { slug: string; label: string }[]
> = {
  graduate: [
    { slug: "phd", label: "PhD / Doctoral" },
    { slug: "psyd", label: "PsyD" },
    { slug: "masters", label: "Master's (MS / MA / MEng)" },
    { slug: "md-phd", label: "MD / PhD (MSTP)" },
    { slug: "fellowship", label: "Graduate Fellowship" },
    { slug: "postdoc", label: "Postdoc" },
  ],
  undergraduate: [
    { slug: "bachelors", label: "Bachelor's Admissions" },
    { slug: "internship-reu", label: "REU / Summer Research / Internship" },
    { slug: "transfer", label: "Transfer Admissions" },
    { slug: "fellowship", label: "Undergraduate Fellowship" },
  ],
};

export type CitizenshipCode = "domestic_only" | "international_only" | "both" | "unknown";

/** Commutative union merge so domestic + international from separate sources become "both". */
export function mergeCitizenship(a: CitizenshipCode, b: CitizenshipCode): CitizenshipCode {
  if (a === "both" || b === "both") return "both";
  if (a === "unknown") return b;
  if (b === "unknown") return a;
  if (a === b) return a;
  return "both";
}

/**
 * Built-in institution abbreviations so cross-sheet merges unify
 * "MIT" == "Massachusetts Institute of Technology", "UCSD" == "UC San Diego", etc.
 */
export const DEFAULT_INSTITUTION_GROUPS: {
  canonicalSlug: string;
  canonicalLabel: string;
  aliases: string[];
}[] = [
  {
    canonicalSlug: "massachusetts-institute-of-technology",
    canonicalLabel: "Massachusetts Institute of Technology",
    aliases: ["mit", "mass institute of technology", "massachusetts institute of technology"],
  },
  {
    canonicalSlug: "california-institute-of-technology",
    canonicalLabel: "California Institute of Technology",
    aliases: ["caltech", "california institute of technology"],
  },
  {
    canonicalSlug: "university-of-california-berkeley",
    canonicalLabel: "University of California, Berkeley",
    aliases: ["ucb", "uc berkeley", "berkeley", "cal", "university of california berkeley"],
  },
  {
    canonicalSlug: "university-of-california-los-angeles",
    canonicalLabel: "University of California, Los Angeles",
    aliases: ["ucla", "uc los angeles", "university of california los angeles"],
  },
  {
    canonicalSlug: "university-of-california-san-diego",
    canonicalLabel: "University of California, San Diego",
    aliases: ["ucsd", "uc san diego", "university of california san diego"],
  },
  {
    canonicalSlug: "university-of-california-san-francisco",
    canonicalLabel: "University of California, San Francisco",
    aliases: ["ucsf", "uc san francisco", "university of california san francisco"],
  },
  {
    canonicalSlug: "university-of-california-davis",
    canonicalLabel: "University of California, Davis",
    aliases: ["ucd", "uc davis", "university of california davis"],
  },
  {
    canonicalSlug: "university-of-california-irvine",
    canonicalLabel: "University of California, Irvine",
    aliases: ["uci", "uc irvine", "university of california irvine"],
  },
  {
    canonicalSlug: "university-of-california-santa-barbara",
    canonicalLabel: "University of California, Santa Barbara",
    aliases: ["ucsb", "uc santa barbara", "university of california santa barbara"],
  },
  {
    canonicalSlug: "university-of-california-santa-cruz",
    canonicalLabel: "University of California, Santa Cruz",
    aliases: ["ucsc", "uc santa cruz", "university of california santa cruz"],
  },
  {
    canonicalSlug: "university-of-california-riverside",
    canonicalLabel: "University of California, Riverside",
    aliases: ["ucr", "uc riverside", "university of california riverside"],
  },
  {
    canonicalSlug: "johns-hopkins-university",
    canonicalLabel: "Johns Hopkins University",
    aliases: ["jhu", "johns hopkins", "hopkins", "johns hopkins university"],
  },
  {
    canonicalSlug: "washington-university-in-st-louis",
    canonicalLabel: "Washington University in St. Louis",
    aliases: ["washu", "wustl", "washington university in st louis", "washington university st louis"],
  },
  {
    canonicalSlug: "university-of-pennsylvania",
    canonicalLabel: "University of Pennsylvania",
    aliases: ["upenn", "penn", "university of pennsylvania"],
  },
  {
    canonicalSlug: "university-of-michigan",
    canonicalLabel: "University of Michigan",
    aliases: ["umich", "u of m", "university of michigan", "university of michigan ann arbor"],
  },
  {
    canonicalSlug: "university-of-washington",
    canonicalLabel: "University of Washington",
    aliases: ["uw", "udub", "university of washington", "university of washington seattle"],
  },
  {
    canonicalSlug: "university-of-wisconsin-madison",
    canonicalLabel: "University of Wisconsin-Madison",
    aliases: ["uw madison", "wisconsin", "university of wisconsin", "university of wisconsin madison"],
  },
  {
    canonicalSlug: "university-of-north-carolina-at-chapel-hill",
    canonicalLabel: "University of North Carolina at Chapel Hill",
    aliases: ["unc", "unc chapel hill", "university of north carolina at chapel hill", "university of north carolina chapel hill"],
  },
  {
    canonicalSlug: "university-of-southern-california",
    canonicalLabel: "University of Southern California",
    aliases: ["usc", "university of southern california"],
  },
  {
    canonicalSlug: "new-york-university",
    canonicalLabel: "New York University",
    aliases: ["nyu", "new york university"],
  },
  {
    canonicalSlug: "ut-southwestern",
    canonicalLabel: "UT Southwestern Medical Center",
    aliases: ["utsw", "ut southwestern", "university of texas southwestern", "ut southwestern medical center"],
  },
  {
    canonicalSlug: "university-of-illinois-urbana-champaign",
    canonicalLabel: "University of Illinois Urbana-Champaign",
    aliases: ["uiuc", "university of illinois", "university of illinois urbana champaign", "university of illinois at urbana champaign"],
  },
  {
    canonicalSlug: "georgia-institute-of-technology",
    canonicalLabel: "Georgia Institute of Technology",
    aliases: ["gatech", "georgia tech", "georgia institute of technology"],
  },
  {
    canonicalSlug: "carnegie-mellon-university",
    canonicalLabel: "Carnegie Mellon University",
    aliases: ["cmu", "carnegie mellon", "carnegie mellon university"],
  },
  {
    canonicalSlug: "arizona-state-university",
    canonicalLabel: "Arizona State University",
    aliases: ["asu", "arizona state", "arizona state university"],
  },
  {
    canonicalSlug: "pennsylvania-state-university",
    canonicalLabel: "Pennsylvania State University",
    aliases: ["psu", "penn state", "pennsylvania state university"],
  },
  {
    canonicalSlug: "ohio-state-university",
    canonicalLabel: "Ohio State University",
    aliases: ["osu", "ohio state", "ohio state university", "the ohio state university"],
  },
  {
    canonicalSlug: "texas-a-and-m-university",
    canonicalLabel: "Texas A&M University",
    aliases: ["tamu", "texas a and m", "texas a and m university"],
  },
  {
    canonicalSlug: "university-of-pittsburgh",
    canonicalLabel: "University of Pittsburgh",
    aliases: ["pitt", "university of pittsburgh"],
  },
  {
    canonicalSlug: "university-of-virginia",
    canonicalLabel: "University of Virginia",
    aliases: ["uva", "university of virginia"],
  },
  {
    canonicalSlug: "university-of-maryland",
    canonicalLabel: "University of Maryland",
    aliases: ["umd", "university of maryland", "university of maryland college park"],
  },
  {
    canonicalSlug: "university-of-minnesota",
    canonicalLabel: "University of Minnesota",
    aliases: ["umn", "university of minnesota", "university of minnesota twin cities"],
  },
  {
    canonicalSlug: "stanford-university",
    canonicalLabel: "Stanford University",
    aliases: ["stanford", "stanford university"],
  },
  {
    canonicalSlug: "harvard-university",
    canonicalLabel: "Harvard University",
    aliases: ["harvard", "harvard university"],
  },
  {
    canonicalSlug: "yale-university",
    canonicalLabel: "Yale University",
    aliases: ["yale", "yale university"],
  },
  {
    canonicalSlug: "columbia-university",
    canonicalLabel: "Columbia University",
    aliases: ["columbia", "columbia university"],
  },
  {
    canonicalSlug: "princeton-university",
    canonicalLabel: "Princeton University",
    aliases: ["princeton", "princeton university"],
  },
  {
    canonicalSlug: "cornell-university",
    canonicalLabel: "Cornell University",
    aliases: ["cornell", "cornell university"],
  },
  {
    canonicalSlug: "duke-university",
    canonicalLabel: "Duke University",
    aliases: ["duke", "duke university"],
  },
  {
    canonicalSlug: "brown-university",
    canonicalLabel: "Brown University",
    aliases: ["brown", "brown university"],
  },
  {
    canonicalSlug: "emory-university",
    canonicalLabel: "Emory University",
    aliases: ["emory", "emory university"],
  },
  {
    canonicalSlug: "vanderbilt-university",
    canonicalLabel: "Vanderbilt University",
    aliases: ["vanderbilt", "vanderbilt university"],
  },
  {
    canonicalSlug: "northwestern-university",
    canonicalLabel: "Northwestern University",
    aliases: ["northwestern", "northwestern university"],
  },
  {
    canonicalSlug: "university-of-chicago",
    canonicalLabel: "University of Chicago",
    aliases: ["uchicago", "university of chicago"],
  },
];

const STOPWORDS = new Set([
  "and",
  "or",
  "for",
  "the",
  "of",
  "in",
  "to",
  "a",
  "an",
  "admissions",
  "admission",
  "tracker",
  "tracking",
  "sheet",
  "spreadsheet",
  "community",
  "group",
  "hub",
  "portal",
  "updates",
  "update",
  "results",
  "result",
  "decisions",
  "decision",
  "wave",
  "waves",
  "cycle",
  "fall",
  "spring",
  "winter",
  "summer",
  "application",
  "applications",
  "apps",
  "list",
  "directory",
  "official",
  "global",
  "programs",
  "program",
  "department",
  "dept",
  "grad",
  "graduate",
]);

const DEGREE_SYNONYMS: Record<string, string> = {
  doctoral: "phd",
  doctorate: "phd",
  dphil: "phd",
  phds: "phd",
  phd: "phd",
  psyd: "psyd",
  ms: "masters",
  msc: "masters",
  ma: "masters",
  map: "masters",
  meng: "masters",
  master: "masters",
  masters: "masters",
  ug: "undergraduate",
  undergrad: "undergraduate",
  undergraduates: "undergraduate",
  bachelor: "bachelors",
  bachelors: "bachelors",
  reu: "internship",
  reus: "internship",
  intern: "internship",
  interns: "internship",
  internships: "internship",
  internship: "internship",
};

/** Unicode-safe, full-length normalization for identity comparisons (never truncated). */
export function normalizeIdentityText(raw: string): string {
  return raw
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[\s/_,.:;()[\]{}]+/g, " ")
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Full-length, Unicode-safe identity slug (never sliced to 80 chars). */
export function normalizeIdentitySlug(raw: string): string {
  return normalizeIdentityText(raw)
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

export function normalizeTextKey(raw: string): string {
  return raw
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[/_,.:;()[\]{}]+/g, " ")
    .replace(/\b20\d{2}\b/g, " ")
    .replace(/\b\d{2}-\d{2}\b/g, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugifyCanonical(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export function normalizeCycle(raw: string): string {
  const digits = raw.trim().match(/\d{4}/g) ?? [];
  if (digits.length >= 2) return `${digits[0]}-${digits[1]}`;
  if (digits.length === 1) return digits[0];
  const short = raw.trim().match(/^(\d{2})\s*[-/]\s*(\d{2})$/);
  if (short) return `20${short[1]}-20${short[2]}`;
  return slugifyCanonical(raw);
}

function buildDisciplineLookup(customAliases: AliasEntry[] = []): Map<string, { slug: string; label: string }> {
  const map = new Map<string, { slug: string; label: string }>();
  for (const g of DEFAULT_DISCIPLINE_GROUPS) {
    map.set(normalizeTextKey(g.canonicalSlug.replace(/-/g, " ")), {
      slug: g.canonicalSlug,
      label: g.canonicalLabel,
    });
    map.set(normalizeTextKey(g.canonicalLabel), {
      slug: g.canonicalSlug,
      label: g.canonicalLabel,
    });
    for (const a of g.aliases) {
      map.set(normalizeTextKey(a), {
        slug: g.canonicalSlug,
        label: g.canonicalLabel,
      });
    }
  }
  for (const entry of customAliases) {
    if (entry.kind !== "discipline" && entry.kind !== "program") continue;
    map.set(normalizeTextKey(entry.aliasNormalized), {
      slug: entry.canonicalSlug,
      label: entry.canonicalLabel,
    });
  }
  return map;
}

/**
 * Resolves a free-text discipline or program name (e.g. "AeroAstro", "Aeronautics & Astronautics")
 * to its canonical slug and label using the built-in map plus dynamic DB aliases.
 */
export function resolveCanonicalDiscipline(
  raw: string,
  customAliases: AliasEntry[] = []
): { slug: string; label: string; matchedAlias: boolean } | null {
  const lookup = buildDisciplineLookup(customAliases);
  const norm = normalizeTextKey(raw);
  if (!norm) return null;

  const direct = lookup.get(norm);
  if (direct) return { ...direct, matchedAlias: true };

  // Strip degree & boilerplate words and try exact phrase match again
  const cleanedTokens = norm
    .split(" ")
    .filter((tok) => tok && !STOPWORDS.has(tok) && !DEGREE_SYNONYMS[tok]);
  const cleanedPhrase = cleanedTokens.join(" ");
  if (cleanedPhrase) {
    const exactCleaned = lookup.get(cleanedPhrase);
    if (exactCleaned) return { ...exactCleaned, matchedAlias: true };
  }

  // Longest alias phrase contained inside input (e.g. "MIT AeroAstro PhD" -> "aerospace-engineering")
  const keysByLength = Array.from(lookup.keys()).sort((a, b) => b.length - a.length);
  const padded = ` ${cleanedPhrase} `;
  for (const alias of keysByLength) {
    if (alias.length < 2) continue;
    if (padded.includes(` ${alias} `)) {
      const hit = lookup.get(alias);
      if (hit) return { ...hit, matchedAlias: true };
    }
  }
  return null;
}

export function buildCanonicalKey(input: {
  level: CommunityLevel;
  categorySlug: string;
  degreeGroup: string;
  cycle: string;
}): string {
  const strictCycle = normalizeCycleStrict(input.cycle) ?? normalizeCycle(input.cycle);
  return [
    input.level,
    normalizeIdentitySlug(input.categorySlug),
    normalizeIdentitySlug(input.degreeGroup),
    strictCycle,
  ].join("/");
}

/** Strict cycle grammar returning null for malformed values ("2027" or "2027-2028"). */
export function normalizeCycleStrict(raw: string): string | null {
  const trimmed = raw.trim();
  const fullRange = trimmed.match(/^(20\d{2})\s*[-/]\s*(20\d{2})$/);
  if (fullRange) {
    const start = Number(fullRange[1]);
    const end = Number(fullRange[2]);
    if (end !== start + 1) return null;
    return `${start}-${end}`;
  }
  const shortRange = trimmed.match(/^(\d{2})\s*[-/]\s*(\d{2})$/);
  if (shortRange) {
    const start = 2000 + Number(shortRange[1]);
    const end = 2000 + Number(shortRange[2]);
    if (end !== start + 1) return null;
    return `${start}-${end}`;
  }
  if (/^20\d{2}$/.test(trimmed)) return trimmed;
  return null;
}

const COUNTRY_PARENTHETICAL_RE =
  /^(usa?|u\.?s\.?a?\.?|united states|uk|u\.?k\.?|united kingdom|canada|germany|switzerland|austria|spain|portugal|sweden|japan|israel|europe|france|netherlands|australia|china|india)$/i;

/**
 * Resolves an institution name to a full-length canonical campus slug.
 * - Matches full campus-qualified names FIRST ("University of California (Davis)" ->
 *   "university-of-california-davis", NOT "university-of-california").
 * - Strips a trailing parenthetical ONLY when it is strictly a known country/region label
 *   (or explicitly covered by a campus alias).
 * - Never truncates identity slugs to 80 chars.
 */
export function resolveCanonicalInstitution(
  raw: string,
  customAliases: AliasEntry[] = []
): { slug: string; label: string; matchedAlias: boolean } {
  const fullNorm = normalizeIdentityText(raw).replace(/^the\s+/, "");
  const fullSlug = normalizeIdentitySlug(fullNorm || raw);
  if (!fullNorm) return { slug: fullSlug, label: raw.trim(), matchedAlias: false };

  const activeInstAliases = customAliases.filter(
    (a) => a.kind === "institution" && a.status !== "revoked"
  );

  // 1. Check full campus-qualified string first (before stripping any parenthetical)
  for (const a of activeInstAliases) {
    if (normalizeIdentityText(a.aliasNormalized).replace(/^the\s+/, "") === fullNorm) {
      return { slug: a.canonicalSlug, label: a.canonicalLabel, matchedAlias: true };
    }
  }
  for (const g of DEFAULT_INSTITUTION_GROUPS) {
    if (g.canonicalSlug === fullSlug) {
      return { slug: g.canonicalSlug, label: g.canonicalLabel, matchedAlias: true };
    }
    if (g.aliases.some((alias) => normalizeIdentityText(alias) === fullNorm)) {
      return { slug: g.canonicalSlug, label: g.canonicalLabel, matchedAlias: true };
    }
  }

  // 2. Strip trailing parenthetical ONLY if it is a known country/region qualifier
  const parenMatch = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch && COUNTRY_PARENTHETICAL_RE.test(parenMatch[2].trim())) {
    const strippedNorm = normalizeIdentityText(parenMatch[1]).replace(/^the\s+/, "");
    const strippedSlug = normalizeIdentitySlug(strippedNorm);
    for (const a of activeInstAliases) {
      if (normalizeIdentityText(a.aliasNormalized).replace(/^the\s+/, "") === strippedNorm) {
        return { slug: a.canonicalSlug, label: a.canonicalLabel, matchedAlias: true };
      }
    }
    for (const g of DEFAULT_INSTITUTION_GROUPS) {
      if (g.canonicalSlug === strippedSlug) {
        return { slug: g.canonicalSlug, label: g.canonicalLabel, matchedAlias: true };
      }
      if (g.aliases.some((alias) => normalizeIdentityText(alias) === strippedNorm)) {
        return { slug: g.canonicalSlug, label: g.canonicalLabel, matchedAlias: true };
      }
    }
    return { slug: strippedSlug, label: parenMatch[1].trim(), matchedAlias: false };
  }

  return { slug: fullSlug, label: raw.trim(), matchedAlias: false };
}

export interface CampusGeography {
  countryCode: string;
  country: string;
  region: string;
}

const US_CAMPUS_SLUGS = new Set([
  "massachusetts-institute-of-technology",
  "california-institute-of-technology",
  "university-of-california-berkeley",
  "university-of-california-los-angeles",
  "university-of-california-san-diego",
  "university-of-california-san-francisco",
  "university-of-california-davis",
  "university-of-california-irvine",
  "university-of-california-santa-barbara",
  "university-of-california-santa-cruz",
  "university-of-california-riverside",
  "johns-hopkins-university",
  "washington-university-in-st-louis",
  "university-of-pennsylvania",
  "university-of-michigan",
  "university-of-washington",
  "university-of-wisconsin-madison",
  "university-of-north-carolina-at-chapel-hill",
  "university-of-southern-california",
  "new-york-university",
  "ut-southwestern",
  "university-of-illinois-urbana-champaign",
  "georgia-institute-of-technology",
  "carnegie-mellon-university",
  "arizona-state-university",
  "pennsylvania-state-university",
  "ohio-state-university",
  "texas-a-and-m-university",
  "university-of-pittsburgh",
  "university-of-virginia",
  "university-of-maryland",
  "university-of-minnesota",
  "stanford-university",
  "harvard-university",
  "yale-university",
  "columbia-university",
  "princeton-university",
  "cornell-university",
  "duke-university",
  "brown-university",
  "emory-university",
  "vanderbilt-university",
  "northwestern-university",
  "university-of-chicago",
  "max-planck-florida",
  "bowling-green-state-university",
  "case-western-reserve-university",
  "chatham-university",
  "northeastern",
  "binghamton-university",
]);

/** Curated campus-level geography lookup (returns null instead of fabricating "Unknown"). */
export function resolveCampusGeography(institutionSlug: string): CampusGeography | null {
  if (US_CAMPUS_SLUGS.has(institutionSlug)) {
    return { countryCode: "US", country: "United States", region: "North America" };
  }
  return null;
}

const PROGRAM_TOKEN_SYNONYMS: Record<string, string> = {
  psych: "psychology",
  eng: "engineering",
  engr: "engineering",
  sci: "science",
  bio: "biology",
  biochem: "biochemistry",
  biophys: "biophysics",
  micro: "microbiology",
  immuno: "immunology",
  neuro: "neuroscience",
  stats: "statistics",
  stat: "statistics",
  maths: "mathematics",
  math: "mathematics",
  econ: "economics",
  comp: "computational",
  material: "materials",
  dev: "developmental",
  behav: "behavioral",
  env: "environmental",
};

/**
 * Unambiguous global 1:1 program synonyms ONLY.
 * Ambiguous short codes ("AE", "ME", "BioEng") and distinct degrees
 * ("Aeronautical Engineering" vs "Astronautical Engineering") are intentionally
 * NOT collapsed globally — add them via scoped tracker/institution aliases when confirmed.
 */
export const PROGRAM_EQUIVALENCE_GROUPS: {
  canonicalSlug: string;
  aliases: string[];
}[] = [
  {
    canonicalSlug: "aerospace-engineering",
    aliases: [
      "aeroastro",
      "aero astro",
      "aero/astro",
      "aeronautics and astronautics",
      "aeronautics & astronautics",
      "aerospace engineering",
      "aerospace",
      "aae",
    ],
  },
  {
    canonicalSlug: "mechanical-engineering",
    aliases: ["meche", "mech eng", "mechanical engineering"],
  },
  {
    canonicalSlug: "computer-science",
    aliases: ["cs", "compsci", "comp sci", "computer science"],
  },
  {
    canonicalSlug: "chemical-engineering",
    aliases: ["cheme", "chemical engineering"],
  },
  {
    canonicalSlug: "materials-science",
    aliases: [
      "matsci",
      "mse",
      "material science",
      "material science and engineering",
      "materials science",
      "materials science and engineering",
    ],
  },
  {
    canonicalSlug: "biomedical-engineering",
    aliases: ["bme", "biomedical engineering"],
  },
  {
    canonicalSlug: "electrical-and-computer-engineering",
    aliases: ["ece", "electrical and computer engineering"],
  },
  {
    canonicalSlug: "electrical-engineering",
    aliases: ["ee", "electrical engineering"],
  },
  {
    canonicalSlug: "civil-and-environmental-engineering",
    aliases: ["cee", "civil and environmental engineering"],
  },
  {
    canonicalSlug: "computational-biology",
    aliases: ["comp bio", "computational biology"],
  },
  {
    canonicalSlug: "molecular-and-cell-biology",
    aliases: [
      "mcb",
      "molecular and cell biology",
      "molecular and cellular biology",
      "cell and molecular biology",
      "cellular and molecular biology",
    ],
  },
  {
    canonicalSlug: "ecology-and-evolutionary-biology",
    aliases: ["eeb", "ecology and evolutionary biology"],
  },
];

function buildProgramEquivalenceLookup(customAliases: AliasEntry[] = []): Map<string, string> {
  const map = new Map<string, string>();
  for (const g of PROGRAM_EQUIVALENCE_GROUPS) {
    map.set(normalizeTextKey(g.canonicalSlug.replace(/-/g, " ")), g.canonicalSlug);
    for (const a of g.aliases) {
      map.set(normalizeTextKey(a), g.canonicalSlug);
    }
  }
  for (const entry of customAliases) {
    if (entry.kind !== "program" || entry.status === "revoked") continue;
    map.set(normalizeTextKey(entry.aliasNormalized), entry.canonicalSlug);
  }
  return map;
}

/**
 * Full-length, Unicode-safe program identity key (never truncated to 80 chars).
 */
export function buildCanonicalProgramKey(
  institutionName: string,
  programName: string,
  customAliases: AliasEntry[] = []
): string {
  const instSlug = resolveCanonicalInstitution(institutionName, customAliases).slug;
  const equivLookup = buildProgramEquivalenceLookup(customAliases);
  const rawNorm = normalizeIdentityText(programName);
  const cleanedTokens = rawNorm
    .split(" ")
    .filter((tok) => tok && !STOPWORDS.has(tok) && !DEGREE_SYNONYMS[tok]);
  const cleanedPhrase = cleanedTokens.join(" ");

  const exactHit =
    equivLookup.get(rawNorm) ?? (cleanedPhrase ? equivLookup.get(cleanedPhrase) : undefined);
  if (exactHit) {
    return `${instSlug}::${exactHit}`;
  }

  const normalizedTokens = cleanedTokens.map((tok) => PROGRAM_TOKEN_SYNONYMS[tok] ?? tok);
  const progSlug = normalizeIdentitySlug(normalizedTokens.join(" ") || programName);
  return `${instSlug}::${progSlug}`;
}

export function tokenizePurpose(
  name: string,
  customAliases: AliasEntry[] = []
): Set<string> {
  const norm = normalizeTextKey(name);
  if (!norm) return new Set();

  const tokens = new Set<string>();
  const resolvedDiscipline = resolveCanonicalDiscipline(name, customAliases);
  if (resolvedDiscipline) {
    tokens.add(resolvedDiscipline.slug);
  }

  for (const raw of norm.split(" ")) {
    if (!raw || raw.length < 2) continue;
    if (STOPWORDS.has(raw)) continue;
    const deg = DEGREE_SYNONYMS[raw];
    if (deg) {
      tokens.add(deg);
      continue;
    }
    const perToken = resolveCanonicalDiscipline(raw, customAliases);
    if (perToken) {
      tokens.add(perToken.slug);
    } else if (!resolvedDiscipline) {
      tokens.add(raw);
    }
  }
  return tokens;
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Checks whether a proposed tracker duplicates a REAL live tracker:
 * 1. Exact canonical key match (same level + canonical discipline + degreeGroup + cycle) => blocked.
 * 2. Name resolves to the exact same canonical discipline in the same level/degree/cycle
 *    (e.g. "AeroAstro PhD" vs "Aerospace Engineering PhD") => blocked.
 * 3. Same level + cycle + high token overlap (Jaccard >= 0.55) => warning.
 */
export function findDuplicateCommunities(
  proposal: {
    name: string;
    level: CommunityLevel;
    categorySlug: string;
    degreeGroup: string;
    cycle: string;
  },
  existing: CanonicalCommunitySummary[],
  customAliases: AliasEntry[] = []
): DuplicateMatch[] {
  const liveOnly = existing.filter((c) => c.isLive);
  const resolvedFromName = resolveCanonicalDiscipline(proposal.name, customAliases);
  const effectiveCategorySlug = resolvedFromName?.slug ?? proposal.categorySlug;

  const proposedKey = buildCanonicalKey({
    level: proposal.level,
    categorySlug: proposal.categorySlug,
    degreeGroup: proposal.degreeGroup,
    cycle: proposal.cycle,
  });
  const proposedNameKey = buildCanonicalKey({
    level: proposal.level,
    categorySlug: effectiveCategorySlug,
    degreeGroup: proposal.degreeGroup,
    cycle: proposal.cycle,
  });
  const proposedTokens = tokenizePurpose(proposal.name, customAliases);
  const proposedCycle = normalizeCycle(proposal.cycle);

  const matches: DuplicateMatch[] = [];

  for (const comm of liveOnly) {
    const existingKey = buildCanonicalKey({
      level: comm.level,
      categorySlug: comm.categorySlug,
      degreeGroup: comm.degreeGroup,
      cycle: comm.activeCycle,
    });

    if (proposedKey === existingKey || (resolvedFromName && proposedNameKey === existingKey)) {
      const viaAlias = proposedKey !== existingKey && resolvedFromName;
      matches.push({
        community: comm,
        kind: "exact_purpose",
        score: 1,
        reason: viaAlias
          ? `"${proposal.name.trim()}" maps to the same field (${resolvedFromName.label}) as ${comm.name}.`
          : `Same level (${comm.level}), field, type, and cycle (${comm.activeCycle}).`,
      });
      continue;
    }

    const levelsOverlap =
      proposal.level === "both" ||
      comm.level === "both" ||
      proposal.level === comm.level;
    if (!levelsOverlap) continue;

    if (proposedCycle && normalizeCycle(comm.activeCycle) !== proposedCycle) {
      continue;
    }

    const existingTokens = tokenizePurpose(comm.name, customAliases);
    const sim = jaccardSimilarity(proposedTokens, existingTokens);
    if (sim >= 0.55) {
      matches.push({
        community: comm,
        kind: "high_similarity",
        score: sim,
        reason: `Equivalent or overlapping keywords (${Math.round(sim * 100)}%) in the same level and cycle.`,
      });
    }
  }

  return matches.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "exact_purpose" ? -1 : 1;
    return b.score - a.score;
  });
}

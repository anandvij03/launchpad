import {
  buildCanonicalKey,
  buildCanonicalProgramKey,
  mergeCitizenship,
  normalizeCycle,
  normalizeTextKey,
  resolveCanonicalDiscipline,
  resolveCanonicalInstitution,
  slugifyCanonical,
  type AliasEntry,
  type CitizenshipCode,
  type CommunityLevel,
} from "../../convex/communityCanonical.ts";

/** Increment when header mapping, classification, or merge rules change to trigger re-parse. */
export const SYNC_PARSER_VERSION = 2;

export type SourceKind = "field_sheet" | "multi_field_master" | "directory";
export type SourceStatus = "active" | "archive" | "defunct";

export interface SourceSchemaHints {
  /** 1-based header row index when known (otherwise auto-detected from first 6 rows). */
  headerRow?: number;
  /** Default level when a sheet has no explicit level/degree column (e.g. REU = undergraduate). */
  defaultLevel: Exclude<CommunityLevel, "both">;
  /** Default degree group when a row omits degree type. */
  defaultDegreeGroup: string;
  /** Default discipline slug when a row omits field/program area. */
  defaultDisciplineSlug?: string;
  /** Explicit column overrides for quirks like blank A1 or overwritten B1 header. */
  columnOverrides?: Partial<Record<MappedColumnKey, number>>;
  /** Only set true when an external sheet has its own audited verification column. */
  trustVerifiedColumn?: boolean;
  /** Hint string shown in UI / logs explaining quirks found in the real sheet. */
  notes?: string;
}

export interface SheetSourceEntry {
  id: string;
  title: string;
  shortTitle: string;
  sheetId: string;
  url: string;
  gid?: string;
  tabName?: string;
  level: CommunityLevel;
  cycle: string;
  kind: SourceKind;
  status: SourceStatus;
  verifiedReadable: boolean;
  syncFrequency: "daily";
  schemaHints: SourceSchemaHints;
}

export interface SourceCitation {
  sourceId: string;
  sourceTitle: string;
  sourceUrl: string;
  sourceTab?: string;
  sheetId?: string;
  cycle: string;
  lastSyncedAt?: string;
}

export type MappedColumnKey =
  | "institution"
  | "program"
  | "field"
  | "degree"
  | "interviewsOut"
  | "prelimInterview"
  | "interviewVerified"
  | "inviteDate"
  | "interviewDatesText"
  | "interviewFormat"
  | "citizenship"
  | "contactMethod"
  | "timeline"
  | "notes";

/**
 * Verified public Google Sheets catalog.
 * Only sheets confirmed readable (or directly listed inside a verified sheet) appear here.
 */
export const SHEET_SOURCES: SheetSourceEntry[] = [
  // ---- Graduate 2027-2028 (active) ----
  {
    id: "bioscience-phd-2027-2028",
    title: "Bioscience PhD Admissions 2027-2028",
    shortTitle: "Bioscience PhD Sheet",
    sheetId: "1SrSQfrkiQ9shXQdyS6UDlXQD52ctWOay3-PbR5phBVI",
    url: "https://docs.google.com/spreadsheets/d/1SrSQfrkiQ9shXQdyS6UDlXQD52ctWOay3-PbR5phBVI/edit?gid=482261588#gid=482261588",
    gid: "482261588",
    tabName: "Biosciences",
    level: "graduate",
    cycle: "2027-2028",
    kind: "field_sheet",
    status: "active",
    verifiedReadable: true,
    syncFrequency: "daily",
    schemaHints: {
      headerRow: 2,
      defaultLevel: "graduate",
      defaultDegreeGroup: "phd",
      defaultDisciplineSlug: "life-sciences",
      trustVerifiedColumn: true,
      notes: "950 programs across 10 broad bioscience categories; interview verification tab tracked separately.",
    },
  },
  {
    id: "grad-master-2027-2028",
    title: "Graduate Admissions 2027-2028 (Master)",
    shortTitle: "Grad Master 2027-2028",
    sheetId: "18Ji4iQ9fx7sQy4bNB3wo8fC5VEpSu8ooLJihngiEhO4",
    url: "https://docs.google.com/spreadsheets/d/18Ji4iQ9fx7sQy4bNB3wo8fC5VEpSu8ooLJihngiEhO4/edit?usp=sharing",
    tabName: "Engineering",
    gid: "1878273883",
    level: "graduate",
    cycle: "2027-2028",
    kind: "multi_field_master",
    status: "active",
    verifiedReadable: true,
    syncFrequency: "daily",
    schemaHints: {
      defaultLevel: "graduate",
      defaultDegreeGroup: "phd",
      notes: "45 tabs including 38 discipline tabs. Default view is Q&A; CSV export per discipline tab is required.",
    },
  },
  {
    id: "psychology-grad-2027-2028",
    title: "Psychology Graduate Admissions 2027-2028",
    shortTitle: "Psychology 2027-2028",
    sheetId: "1NObcgE_cEQMRDV0bcVazLVLINLpgbTE3d-b6nVSRv-I",
    url: "https://docs.google.com/spreadsheets/d/1NObcgE_cEQMRDV0bcVazLVLINLpgbTE3d-b6nVSRv-I/edit?usp=sharing",
    gid: "0",
    tabName: "USA Programs (2027-2028)",
    level: "graduate",
    cycle: "2027-2028",
    kind: "field_sheet",
    status: "active",
    verifiedReadable: true,
    syncFrequency: "daily",
    schemaHints: {
      headerRow: 1,
      defaultLevel: "graduate",
      defaultDegreeGroup: "phd",
      defaultDisciplineSlug: "psychology",
      notes: "Mixes PhD, PsyD, and Masters in Degree Type; uses free-text Preliminary Interview? dates.",
    },
  },

  // ---- Undergraduate 2026 (active / inspected) ----
  {
    id: "reu-2026",
    title: "REU Spreadsheet 2026",
    shortTitle: "REU 2026 Sheet",
    sheetId: "1PT_iIJsD8DW1ge7XM4yffcFLCbSylOONEzcy_ZfE6Ow",
    url: "https://docs.google.com/spreadsheets/u/0/d/1PT_iIJsD8DW1ge7XM4yffcFLCbSylOONEzcy_ZfE6Ow/htmlview",
    tabName: "ALL REUs",
    level: "undergraduate",
    cycle: "2026",
    kind: "multi_field_master",
    status: "active",
    verifiedReadable: true,
    syncFrequency: "daily",
    schemaHints: {
      headerRow: 3,
      defaultLevel: "undergraduate",
      defaultDegreeGroup: "internship-reu",
      columnOverrides: { institution: 0, program: 3, field: 4 },
      notes: "Undergraduate REU/SURF/SROP tracker (1,113 rows); mixes disciplines via Field/Discipline with interview cues inside Timeline.",
    },
  },

  // ---- Directory & Graduate 2026-2027 (archive / reference) ----
  {
    id: "master-link-directory",
    title: "Grad Admissions Spreadsheets Directory",
    shortTitle: "Master Link Directory",
    sheetId: "1rTD_Kc-LLJmyvdRmhICj9ec9BDlWwrdBVQJp9xFoa4s",
    url: "https://docs.google.com/spreadsheets/d/1rTD_Kc-LLJmyvdRmhICj9ec9BDlWwrdBVQJp9xFoa4s/edit?usp=sharing",
    tabName: "2026-2027",
    level: "graduate",
    cycle: "2026-2027",
    kind: "directory",
    status: "archive",
    verifiedReadable: true,
    syncFrequency: "daily",
    schemaHints: {
      headerRow: 1,
      defaultLevel: "graduate",
      defaultDegreeGroup: "phd",
      notes: "Index linking 21 field-specific 2026-2027 graduate spreadsheets (no 2027-2028 tab yet).",
    },
  },
  {
    id: "engineering-grad-2026-2027",
    title: "Engineering Graduate Admissions 2026-2027",
    shortTitle: "Engineering 2026-2027",
    sheetId: "1hgXyaVbvuiI_-FzZD3Fuep38KZazRu1yw-MUALmlMpY",
    url: "https://docs.google.com/spreadsheets/d/1hgXyaVbvuiI_-FzZD3Fuep38KZazRu1yw-MUALmlMpY/edit?usp=sharing",
    tabName: "Engineering",
    level: "graduate",
    cycle: "2026-2027",
    kind: "multi_field_master",
    status: "defunct",
    verifiedReadable: true,
    syncFrequency: "daily",
    schemaHints: {
      headerRow: 1,
      defaultLevel: "graduate",
      defaultDegreeGroup: "phd",
      columnOverrides: { institution: 0, program: 1 },
      notes: "Marked defunct in directory. A1 is blank (institution) and B1 was overwritten with 'Chemical Engineering' (program/subfield). Mixes PhD, MS, and MA.",
    },
  },
  {
    id: "cs-infoscience-2026-2027",
    title: "Computer and Information Science Admissions 26-27",
    shortTitle: "CS & InfoSci 26-27",
    sheetId: "1IUzs9FuM4J_OGTI9MjZvCbpQ4vJwyH22BiiVmr7ub_8",
    url: "https://docs.google.com/spreadsheets/d/1IUzs9FuM4J_OGTI9MjZvCbpQ4vJwyH22BiiVmr7ub_8/edit?usp=sharing",
    level: "graduate",
    cycle: "2026-2027",
    kind: "field_sheet",
    status: "archive",
    verifiedReadable: false,
    syncFrequency: "daily",
    schemaHints: { defaultLevel: "graduate", defaultDegreeGroup: "phd", defaultDisciplineSlug: "computer-science" },
  },
  {
    id: "ece-2026-2027",
    title: "ECE Graduate Admissions 2026-2027",
    shortTitle: "ECE 2026-2027",
    sheetId: "1CztYkU6mLvOaLmmcIMFra-Sdedmjwy2ldzr6ajiPv0s",
    url: "https://docs.google.com/spreadsheets/d/1CztYkU6mLvOaLmmcIMFra-Sdedmjwy2ldzr6ajiPv0s/edit?gid=897187046#gid=897187046",
    gid: "897187046",
    level: "graduate",
    cycle: "2026-2027",
    kind: "field_sheet",
    status: "archive",
    verifiedReadable: false,
    syncFrequency: "daily",
    schemaHints: { defaultLevel: "graduate", defaultDegreeGroup: "phd", defaultDisciplineSlug: "electrical-engineering" },
  },
  {
    id: "bme-2026-2027",
    title: "BME Graduate Admissions 2026-2027",
    shortTitle: "BME 2026-2027",
    sheetId: "1xBej2dHrGHE2PrJvoWYUO4MS_bV3ByYdm-xWCayHzcM",
    url: "https://docs.google.com/spreadsheets/d/1xBej2dHrGHE2PrJvoWYUO4MS_bV3ByYdm-xWCayHzcM/edit?gid=897187046#gid=897187046",
    gid: "897187046",
    level: "graduate",
    cycle: "2026-2027",
    kind: "field_sheet",
    status: "archive",
    verifiedReadable: false,
    syncFrequency: "daily",
    schemaHints: { defaultLevel: "graduate", defaultDegreeGroup: "phd", defaultDisciplineSlug: "biomedical-engineering" },
  },
  {
    id: "physics-astro-qse-2026-2027",
    title: "PHYS/ASTRO/QSE Gradschool Admission 2026-2027",
    shortTitle: "Physics/Astro/QSE 26-27",
    sheetId: "1u8df2PsRTOgAjYPYTdO4caacuH8Gym2MLRO1VZCHDe8",
    url: "https://docs.google.com/spreadsheets/d/1u8df2PsRTOgAjYPYTdO4caacuH8Gym2MLRO1VZCHDe8/edit?usp=sharing",
    level: "graduate",
    cycle: "2026-2027",
    kind: "field_sheet",
    status: "archive",
    verifiedReadable: false,
    syncFrequency: "daily",
    schemaHints: { defaultLevel: "graduate", defaultDegreeGroup: "phd", defaultDisciplineSlug: "physics" },
  },
  {
    id: "chemistry-2026-2027",
    title: "Chemistry Grad Admissions 2026-2027",
    shortTitle: "Chemistry 2026-2027",
    sheetId: "1lSKhGEaDQH4kkn790MX9hmOWoSVsbohtjEjMcwdjRAM",
    url: "https://docs.google.com/spreadsheets/u/0/d/1lSKhGEaDQH4kkn790MX9hmOWoSVsbohtjEjMcwdjRAM/htmlview",
    level: "graduate",
    cycle: "2026-2027",
    kind: "field_sheet",
    status: "archive",
    verifiedReadable: false,
    syncFrequency: "daily",
    schemaHints: { defaultLevel: "graduate", defaultDegreeGroup: "phd", defaultDisciplineSlug: "chemistry" },
  },
  {
    id: "math-2026-2027",
    title: "Math Graduate Admissions 2026-2027",
    shortTitle: "Math 2026-2027",
    sheetId: "1QRb4I1n70sxoZjvWO9eU_CouhB5H45OGhObhvsbpVOM",
    url: "https://docs.google.com/spreadsheets/d/1QRb4I1n70sxoZjvWO9eU_CouhB5H45OGhObhvsbpVOM/edit?pli=1&gid=1625462087#gid=1625462087",
    gid: "1625462087",
    level: "graduate",
    cycle: "2026-2027",
    kind: "field_sheet",
    status: "archive",
    verifiedReadable: false,
    syncFrequency: "daily",
    schemaHints: { defaultLevel: "graduate", defaultDegreeGroup: "phd", defaultDisciplineSlug: "mathematics" },
  },
  {
    id: "public-health-2026-2027",
    title: "Public Health Graduate Admissions 2026-2027",
    shortTitle: "Public Health 26-27",
    sheetId: "1BrkDTuVYrSKwBZtcfv7utq_8gAWwIiJpqgMXjo5p_aU",
    url: "https://docs.google.com/spreadsheets/d/1BrkDTuVYrSKwBZtcfv7utq_8gAWwIiJpqgMXjo5p_aU/edit?gid=897187046#gid=897187046",
    gid: "897187046",
    level: "graduate",
    cycle: "2026-2027",
    kind: "field_sheet",
    status: "archive",
    verifiedReadable: false,
    syncFrequency: "daily",
    schemaHints: { defaultLevel: "graduate", defaultDegreeGroup: "phd", defaultDisciplineSlug: "public-health" },
  },
  {
    id: "earth-env-2026-2027",
    title: "Geology/Earth Science/Environment Graduate Admissions 2026-2027",
    shortTitle: "Earth/Env 2026-2027",
    sheetId: "1ojg6CvKWAA3FNPR-WSe2Zdz0lJlfr2JgGLa9RDSVV7E",
    url: "https://docs.google.com/spreadsheets/d/1ojg6CvKWAA3FNPR-WSe2Zdz0lJlfr2JgGLa9RDSVV7E/edit?usp=sharing",
    level: "graduate",
    cycle: "2026-2027",
    kind: "field_sheet",
    status: "archive",
    verifiedReadable: false,
    syncFrequency: "daily",
    schemaHints: { defaultLevel: "graduate", defaultDegreeGroup: "phd", defaultDisciplineSlug: "earth-science" },
  },
];

export function getSourceCitation(
  source: SheetSourceEntry,
  lastSyncedAt?: string
): SourceCitation {
  return {
    sourceId: source.id,
    sourceTitle: source.title,
    sourceUrl: source.url,
    sourceTab: source.tabName,
    sheetId: source.sheetId,
    cycle: source.cycle,
    lastSyncedAt,
  };
}

export function buildCsvExportUrl(source: {
  sheetId: string;
  gid?: string;
  tabName?: string;
}): string {
  if (source.gid) {
    return `https://docs.google.com/spreadsheets/d/${source.sheetId}/export?format=csv&gid=${encodeURIComponent(source.gid)}`;
  }
  if (source.tabName) {
    return `https://docs.google.com/spreadsheets/d/${source.sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(source.tabName)}`;
  }
  return `https://docs.google.com/spreadsheets/d/${source.sheetId}/export?format=csv`;
}

/** Pure RFC-4180 CSV parser (handles quoted commas, escaped quotes, and embedded newlines). */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows;
}

const HEADER_PATTERNS: [MappedColumnKey, RegExp[]][] = [
  ["institution", [/\b(academic )?institution\b/, /\buniversity\b/, /\bschool\b/]],
  ["program", [/\bprogram name\b/, /\bprogram\s*\/?\s*area\b/, /\bprogram\b/, /\bdiscipline\s*\/\s*topic\b/, /\bsubfield\b/, /\bdepartment\b/]],
  ["field", [/\bfield\s*\/?\s*discipline\b/, /\bbroad field\b/, /\bcategory\b/]],
  ["degree", [/\bdegree type\b/, /\bdegree level\b/, /\bdegree\b/]],
  ["prelimInterview", [/\bpreliminary interview\b/, /\bprelim interview\b/, /\bround 1\b/]],
  ["interviewsOut", [/\binterviews?\s*out\b/, /\binterview invited?\b/]],
  ["interviewVerified", [/\binterview verified\b/, /\bverified\b/]],
  ["inviteDate", [/\bdate of interview invitation\b/, /\binterview invite date\b/, /\binvite date\b/, /\bnotification date\b/]],
  ["interviewDatesText", [/\bofficial interview dates?\b/, /\binterview dates?\b/]],
  ["interviewFormat", [/\binterview method\b/, /\binterview format\b/, /\bformat\b/, /\bmodality\b/]],
  ["citizenship", [/\binternational\s*\/\s*domestic\b/, /\bdomestic\s*\/\s*international\b/, /\bcitizenship\b/, /\bapplicant type\b/]],
  ["contactMethod", [/\bcontact method\b/, /\bnotification method\b/]],
  ["timeline", [/\btimeline\b/]],
  ["notes", [/\badditional interview info\b/, /\badditional information\b/, /\bnotes?\b/]],
];

function scoreHeaderRow(row: string[]): number {
  let score = 0;
  for (const raw of row) {
    const h = raw.toLowerCase().trim();
    if (!h) continue;
    for (const [, regexes] of HEADER_PATTERNS) {
      if (regexes.some((re) => re.test(h))) {
        score += 1;
        break;
      }
    }
  }
  return score;
}

export function detectHeaderRowIndex(rows: string[][], hintHeaderRow?: number): number {
  if (hintHeaderRow && hintHeaderRow >= 1 && hintHeaderRow <= rows.length) {
    return hintHeaderRow - 1;
  }
  let bestIdx = 0;
  let bestScore = -1;
  const limit = Math.min(rows.length, 6);
  for (let i = 0; i < limit; i += 1) {
    const s = scoreHeaderRow(rows[i]);
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function mapHeaders(
  headerRow: string[],
  overrides?: Partial<Record<MappedColumnKey, number>>
): Partial<Record<MappedColumnKey, number>> {
  const map: Partial<Record<MappedColumnKey, number>> = { ...(overrides ?? {}) };
  for (let col = 0; col < headerRow.length; col += 1) {
    const raw = headerRow[col]?.toLowerCase().replace(/\s+/g, " ").trim();
    if (!raw) continue;
    for (const [key, regexes] of HEADER_PATTERNS) {
      if (map[key] !== undefined) continue;
      if (regexes.some((re) => re.test(raw))) {
        map[key] = col;
        break;
      }
    }
  }
  return map;
}

export interface NormalizedLevelDegree {
  level: Exclude<CommunityLevel, "both">;
  degreeGroup: string;
  degreeLabel: string;
}

/**
 * Deterministically separates Graduate vs Undergraduate and exact degree buckets
 * (PhD, PsyD, Master's, MD/PhD, REU/Internship, Bachelor's).
 */
export function classifyLevelAndDegree(
  rawDegree: string,
  rawProgram: string,
  hints: Pick<SourceSchemaHints, "defaultLevel" | "defaultDegreeGroup">
): NormalizedLevelDegree {
  const combined = `${rawDegree} ${rawProgram}`.toLowerCase();

  if (/\b(reu|surf|srop|undergrad(uate)? summer|summer research|internship)\b/.test(combined)) {
    return { level: "undergraduate", degreeGroup: "internship-reu", degreeLabel: "REU / Internship" };
  }
  if (/\b(b\.?s\.?|b\.?a\.?|bachelor'?s?|undergrad(uate)? admissions?)\b/.test(combined)) {
    return { level: "undergraduate", degreeGroup: "bachelors", degreeLabel: "Bachelor's" };
  }
  if (/\b(md\s*[-/]\s*phd|mstp)\b/.test(combined)) {
    return { level: "graduate", degreeGroup: "md-phd", degreeLabel: "MD/PhD" };
  }
  if (/\bpsy\.?d\.?\b/.test(combined)) {
    return { level: "graduate", degreeGroup: "psyd", degreeLabel: "PsyD" };
  }
  if (/\b(ph\.?d\.?|d\.?phil\.?|doctoral|doctorate)\b/.test(combined)) {
    return { level: "graduate", degreeGroup: "phd", degreeLabel: "PhD" };
  }
  if (/\b(master'?s?|m\.?s\.?|m\.?a\.?|m\.?eng\.?|m\.?sc\.?|m\.?a\.?p\.?|mph)\b/.test(combined)) {
    return { level: "graduate", degreeGroup: "masters", degreeLabel: "Masters" };
  }
  if (/\bpostdoc(toral)?\b/.test(combined)) {
    return { level: "graduate", degreeGroup: "postdoc", degreeLabel: "Postdoc" };
  }

  const normalizedDefault = slugifyCanonical(hints.defaultDegreeGroup);
  const labelMap: Record<string, string> = {
    phd: "PhD",
    psyd: "PsyD",
    masters: "Masters",
    "md-phd": "MD/PhD",
    postdoc: "Postdoc",
    "internship-reu": "REU / Internship",
    bachelors: "Bachelor's",
    transfer: "Transfer",
  };
  return {
    level: hints.defaultLevel,
    degreeGroup: normalizedDefault,
    degreeLabel: labelMap[normalizedDefault] ?? (rawDegree.trim() || "Other"),
  };
}

export function normalizeCitizenship(
  raw: string
): "domestic_only" | "international_only" | "both" | "unknown" {
  const s = raw.toLowerCase().trim();
  if (!s) return "unknown";
  if (s.includes("both") || (s.includes("dom") && s.includes("int"))) return "both";
  if (s.includes("int")) return "international_only";
  if (s.includes("dom")) return "domestic_only";
  return "unknown";
}

export function normalizeFormat(
  raw: string
): "virtual" | "in_person" | "hybrid" | "unknown" {
  const s = raw.toLowerCase().trim();
  if (!s) return "unknown";
  if (s.includes("hybrid")) return "hybrid";
  if (s.includes("virt") || s.includes("zoom") || s.includes("online") || s.includes("video")) {
    return "virtual";
  }
  if (s.includes("person") || s.includes("campus")) return "in_person";
  return "unknown";
}

function parseTruthyCheckbox(raw: string): boolean {
  const s = raw.toLowerCase().trim();
  return ["1", "true", "yes", "y", "☑", "✓", "✔", "x"].includes(s);
}

function extractFirstIsoDate(raw: string, cycle: string): string | undefined {
  const iso = raw.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];

  const slash = raw.match(/\b(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/(\d{2,4}))?\b/);
  if (!slash) return undefined;
  const month = Number(slash[1]);
  const day = Number(slash[2]);
  let year: number;
  if (slash[3]) {
    const rawYear = Number(slash[3]);
    year = rawYear < 100 ? 2000 + rawYear : rawYear;
  } else {
    const cycleYears = cycle.match(/\d{4}/g)?.map(Number) ?? [2027];
    const startYear = cycleYears[0];
    year = cycleYears.length >= 2 && month >= 9 ? startYear - 1 : startYear;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export interface ParsedInterviewSignals {
  interviewsOut: boolean;
  interviewVerified: boolean;
  inviteDate?: string;
  interviewDatesText?: string;
  format: "virtual" | "in_person" | "hybrid" | "unknown";
  round: "round_1" | "final_single" | "unknown";
}

/**
 * Extracts interview-only signals across checkbox sheets, Psychology free-text prelim cells,
 * and REU Timeline strings. Intentionally ignores acceptance/rejection columns.
 */
export function parseInterviewSignals(
  fields: {
    interviewsOut?: string;
    prelimInterview?: string;
    interviewVerified?: string;
    inviteDate?: string;
    interviewDatesText?: string;
    interviewFormat?: string;
    timeline?: string;
    notes?: string;
  },
  cycle: string
): ParsedInterviewSignals {
  const outRaw = fields.interviewsOut ?? "";
  const prelimRaw = fields.prelimInterview ?? "";
  const timelineRaw = fields.timeline ?? "";
  const dateRaw = fields.inviteDate ?? "";
  const noInterviewRe = /\b(no interview|haven'?t heard|nothing yet|not yet)\b/i;

  const prelimPositive =
    Boolean(prelimRaw.trim()) &&
    !noInterviewRe.test(prelimRaw) &&
    /\b(yes|received|invited?|invite|prelim|scheduled)\b/i.test(prelimRaw);

  const timelinePositive =
    Boolean(timelineRaw.trim()) &&
    !noInterviewRe.test(timelineRaw) &&
    /\binterview(ed|s| invite| invites| round)?\b/i.test(timelineRaw);

  const explicitDatePositive =
    Boolean(dateRaw.trim()) &&
    !noInterviewRe.test(dateRaw) &&
    Boolean(extractFirstIsoDate(dateRaw, cycle));

  const interviewsOut =
    parseTruthyCheckbox(outRaw) || prelimPositive || timelinePositive || explicitDatePositive;

  const round: "round_1" | "final_single" | "unknown" = prelimPositive
    ? "round_1"
    : fields.interviewDatesText?.trim() && interviewsOut
    ? "final_single"
    : "unknown";

  const inviteDate =
    extractFirstIsoDate(dateRaw, cycle) ??
    (prelimPositive ? extractFirstIsoDate(prelimRaw, cycle) : undefined) ??
    (timelinePositive ? extractFirstIsoDate(timelineRaw, cycle) : undefined);

  const combinedDates = fields.interviewDatesText?.trim()
    ? fields.interviewDatesText.trim().slice(0, 100)
    : timelinePositive
    ? timelineRaw.match(/interview[^\n.;]{0,60}/i)?.[0]?.trim().slice(0, 100)
    : undefined;

  return {
    interviewsOut,
    interviewVerified: interviewsOut && parseTruthyCheckbox(fields.interviewVerified ?? ""),
    inviteDate,
    interviewDatesText: combinedDates,
    format: normalizeFormat(fields.interviewFormat ?? ""),
    round,
  };
}

export interface RoutedSheetProgram {
  targetCanonicalKey: string;
  targetLevel: Exclude<CommunityLevel, "both">;
  targetDisciplineSlug: string;
  targetDisciplineLabel: string;
  targetDegreeGroup: string;
  targetDegreeLabel: string;
  cycle: string;
  institutionName: string;
  institutionSlug: string;
  programName: string;
  programCanonicalKey: string;
  interviewsOut: boolean;
  interviewVerified: boolean;
  interviewInviteDate?: string;
  interviewDatesText?: string;
  interviewFormat: "virtual" | "in_person" | "hybrid" | "unknown";
  interviewRound: "round_1" | "final_single" | "unknown";
  citizenship: "domestic_only" | "international_only" | "both" | "unknown";
  contactMethod?: string;
  notes?: string;
  source: SourceCitation;
}

/**
 * Normalizes and routes a single raw row from ANY source sheet to its canonical
 * `<level>/<discipline>/<degree_group>/<cycle>` board key.
 * Example: a "Chemical Engineering | Doctoral (Ph.D.)" row inside the "Engineering"
 * sheet routes to `graduate/chemical-engineering/phd/2026-2027`, while an REU row
 * routes to `undergraduate/<field>/internship-reu/2026`.
 */
export function routeSheetRow(
  row: string[],
  columnMap: Partial<Record<MappedColumnKey, number>>,
  source: SheetSourceEntry,
  customAliases: AliasEntry[] = [],
  syncedAt = new Date().toISOString().slice(0, 10)
): RoutedSheetProgram | null {
  const get = (key: MappedColumnKey) => {
    const idx = columnMap[key];
    return idx !== undefined ? (row[idx] ?? "").trim() : "";
  };

  const rawInstitution = get("institution");
  const rawProgram = get("program");
  const rawField = get("field");
  const rawDegree = get("degree");
  const institutionName = rawInstitution || rawProgram;

  if (!institutionName || institutionName.length < 2) return null;
  // Skip instruction, URL-only, or repeated header rows common in Reddit spreadsheets
  if (/^(\[?example|instruction|note:|template|https?:\/\/|academic institution$|university$|program name$)/i.test(institutionName)) {
    return null;
  }

  const programName = rawProgram || rawField || source.schemaHints.defaultDisciplineSlug || "General";
  const levelDeg = classifyLevelAndDegree(rawDegree, `${programName} ${rawField}`, source.schemaHints);

  // Try resolving discipline from most specific text (program/subfield) first, then broad field, then source default.
  const resolved =
    resolveCanonicalDiscipline(programName, customAliases) ??
    resolveCanonicalDiscipline(rawField, customAliases) ??
    (source.schemaHints.defaultDisciplineSlug
      ? resolveCanonicalDiscipline(source.schemaHints.defaultDisciplineSlug, customAliases)
      : null);

  const disciplineSlug = resolved?.slug ?? slugifyCanonical(rawField || programName || "general");
  const disciplineLabel = resolved?.label ?? (rawField || programName || "General");
  const cycle = normalizeCycle(source.cycle);
  const instResolved = resolveCanonicalInstitution(institutionName, customAliases);

  const targetCanonicalKey = buildCanonicalKey({
    level: levelDeg.level,
    categorySlug: disciplineSlug,
    degreeGroup: levelDeg.degreeGroup,
    cycle,
  });

  const interview = parseInterviewSignals(
    {
      interviewsOut: get("interviewsOut"),
      prelimInterview: get("prelimInterview"),
      interviewVerified: source.schemaHints.trustVerifiedColumn ? get("interviewVerified") : "",
      inviteDate: get("inviteDate"),
      interviewDatesText: get("interviewDatesText"),
      interviewFormat: get("interviewFormat"),
      timeline: get("timeline"),
      notes: get("notes"),
    },
    cycle
  );

  return {
    targetCanonicalKey,
    targetLevel: levelDeg.level,
    targetDisciplineSlug: disciplineSlug,
    targetDisciplineLabel: disciplineLabel,
    targetDegreeGroup: levelDeg.degreeGroup,
    targetDegreeLabel: levelDeg.degreeLabel,
    cycle,
    institutionName,
    institutionSlug: instResolved.slug,
    programName,
    programCanonicalKey: buildCanonicalProgramKey(institutionName, programName, customAliases),
    interviewsOut: interview.interviewsOut,
    interviewVerified: interview.interviewVerified,
    interviewInviteDate: interview.inviteDate,
    interviewDatesText: interview.interviewDatesText,
    interviewFormat: interview.format,
    interviewRound: interview.round,
    citizenship: normalizeCitizenship(get("citizenship")),
    contactMethod: get("contactMethod").slice(0, 40) || undefined,
    notes: get("notes").slice(0, 380) || undefined,
    source: getSourceCitation(source, syncedAt),
  };
}

/**
 * Commutative, order-independent aggregation of two normalized records sharing the
 * same (targetCanonicalKey, programCanonicalKey). Respects moderator precedence when
 * merging incoming sheet rows into an existing DB record.
 */
export function mergeProgramSignals(
  existing: {
    interviewsOut: boolean;
    interviewVerified: boolean;
    interviewInviteDate?: string;
    interviewDatesText?: string;
    interviewFormat: "virtual" | "in_person" | "hybrid" | "unknown";
    interviewRound: "round_1" | "final_single" | "unknown";
    citizenship: CitizenshipCode;
    contactMethod?: string;
    notes?: string;
    verificationSource?: "none" | "sheet" | "community_mod";
  },
  incoming: {
    interviewsOut: boolean;
    interviewVerified: boolean;
    interviewInviteDate?: string;
    interviewDatesText?: string;
    interviewFormat: "virtual" | "in_person" | "hybrid" | "unknown";
    interviewRound: "round_1" | "final_single" | "unknown";
    citizenship: CitizenshipCode;
    contactMethod?: string;
    notes?: string;
  }
) {
  const modLocked = existing.verificationSource === "community_mod";
  const nextOut = existing.interviewsOut || incoming.interviewsOut;
  const nextVerified = modLocked
    ? existing.interviewVerified
    : nextOut && (existing.interviewVerified || incoming.interviewVerified);

  // Commutative latest invite date (most recent wave date)
  const nextInviteDate =
    incoming.interviewInviteDate &&
    (!existing.interviewInviteDate ||
      incoming.interviewInviteDate > existing.interviewInviteDate)
      ? modLocked && existing.interviewInviteDate
        ? existing.interviewInviteDate
        : incoming.interviewInviteDate
      : existing.interviewInviteDate;

  // Format/round: preserve moderator-verified values; otherwise prefer known over unknown
  const nextFormat =
    existing.interviewFormat !== "unknown"
      ? existing.interviewFormat
      : incoming.interviewFormat;
  const nextRound =
    existing.interviewRound !== "unknown"
      ? existing.interviewRound
      : incoming.interviewRound;

  const nextVerificationSource: "none" | "sheet" | "community_mod" = modLocked
    ? "community_mod"
    : nextVerified
    ? "sheet"
    : existing.verificationSource ?? "none";

  return {
    interviewsOut: nextOut,
    interviewVerified: nextVerified,
    interviewInviteDate: nextInviteDate,
    interviewDatesText: existing.interviewDatesText ?? incoming.interviewDatesText,
    interviewFormat: nextFormat,
    interviewRound: nextRound,
    citizenship: mergeCitizenship(existing.citizenship, incoming.citizenship),
    contactMethod: existing.contactMethod ?? incoming.contactMethod,
    notes: existing.notes ?? incoming.notes,
    verificationSource: nextVerificationSource,
  };
}

/** Deduplicates and aggregates duplicate rows within the same source CSV before writing. */
export function dedupeRoutedPrograms(items: RoutedSheetProgram[]): {
  deduped: RoutedSheetProgram[];
  mergedCount: number;
} {
  const byKey = new Map<string, RoutedSheetProgram>();
  let mergedCount = 0;

  for (const item of items) {
    const compositeKey = `${item.targetCanonicalKey}||${item.programCanonicalKey}`;
    const existing = byKey.get(compositeKey);
    if (!existing) {
      byKey.set(compositeKey, item);
      continue;
    }
    mergedCount += 1;
    const merged = mergeProgramSignals(existing, item);
    byKey.set(compositeKey, {
      ...existing,
      interviewsOut: merged.interviewsOut,
      interviewVerified: merged.interviewVerified,
      interviewInviteDate: merged.interviewInviteDate,
      interviewDatesText: merged.interviewDatesText,
      interviewFormat: merged.interviewFormat,
      interviewRound: merged.interviewRound,
      citizenship: merged.citizenship,
      contactMethod: merged.contactMethod,
      notes: merged.notes,
    });
  }

  return { deduped: [...byKey.values()], mergedCount };
}

export function mergeSourceCitations(
  existing: SourceCitation[],
  incoming: SourceCitation
): SourceCitation[] {
  const byId = new Map<string, SourceCitation>();
  for (const c of existing) byId.set(c.sourceId, c);
  byId.set(incoming.sourceId, incoming);
  return [...byId.values()].sort((a, b) => a.sourceTitle.localeCompare(b.sourceTitle));
}

export function parseAndRouteSheetCsv(
  csvText: string,
  source: SheetSourceEntry,
  customAliases: AliasEntry[] = [],
  syncedAt = new Date().toISOString().slice(0, 10)
): {
  headerRowIndex: number;
  headers: string[];
  columnMap: Partial<Record<MappedColumnKey, number>>;
  routed: RoutedSheetProgram[];
  boardCounts: Record<string, number>;
  rawRowCount: number;
  dedupedWithinSourceCount: number;
} {
  const rows = parseCsv(csvText);
  if (rows.length === 0) {
    return {
      headerRowIndex: 0,
      headers: [],
      columnMap: {},
      routed: [],
      boardCounts: {},
      rawRowCount: 0,
      dedupedWithinSourceCount: 0,
    };
  }
  const headerRowIndex = detectHeaderRowIndex(rows, source.schemaHints.headerRow);
  const headers = rows[headerRowIndex] ?? [];
  const columnMap = mapHeaders(headers, source.schemaHints.columnOverrides);
  const rawRouted: RoutedSheetProgram[] = [];

  for (let i = headerRowIndex + 1; i < rows.length; i += 1) {
    const item = routeSheetRow(rows[i], columnMap, source, customAliases, syncedAt);
    if (!item) continue;
    rawRouted.push(item);
  }

  const { deduped, mergedCount } = dedupeRoutedPrograms(rawRouted);
  const boardCounts: Record<string, number> = {};
  for (const item of deduped) {
    boardCounts[item.targetCanonicalKey] = (boardCounts[item.targetCanonicalKey] ?? 0) + 1;
  }

  return {
    headerRowIndex,
    headers,
    columnMap,
    routed: deduped,
    boardCounts,
    rawRowCount: rawRouted.length,
    dedupedWithinSourceCount: mergedCount,
  };
}

export function normalizeSourceTitleForSearch(title: string): string {
  return normalizeTextKey(title);
}

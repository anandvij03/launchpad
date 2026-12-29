import {
  buildCanonicalKey,
  buildCanonicalProgramKey,
  mergeCitizenship,
  normalizeCycleStrict,
  normalizeIdentitySlug,
  normalizeTextKey,
  resolveCampusGeography,
  resolveCanonicalDiscipline,
  resolveCanonicalInstitution,
  type AliasEntry,
  type CitizenshipCode,
  type CommunityLevel,
} from "../../convex/communityCanonical.ts";

/** Increment when header mapping, classification, date parsing, or projection rules change. */
export const SYNC_PARSER_VERSION = 3;

export type SourceKind = "field_sheet" | "multi_field_master" | "directory";
export type SourceStatus = "active" | "archive" | "defunct";
export type DateSemantics = "cohort_cycle" | "application_season" | "explicit_year_only";
export type SchoolProjectMode = "separate" | "combined_program_name";
export type InterviewFormat = "virtual" | "in_person" | "hybrid" | "unknown";
export type InterviewRound = "round_1" | "final_single" | "unknown";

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

export interface HeaderAnchor {
  col: number;
  matches: string; // case-insensitive substring or regex pattern
}

export interface SourceSchemaHints {
  headerRow?: number;
  /** Fixed level/degree prevent row text (e.g. "PhD" inside an REU note) from misrouting. */
  fixedLevel?: Exclude<CommunityLevel, "both">;
  fixedDegreeGroup?: string;
  defaultLevel: Exclude<CommunityLevel, "both">;
  defaultDegreeGroup: string;
  defaultDisciplineSlug?: string;
  dateSemantics: DateSemantics;
  schoolProjectMode: SchoolProjectMode;
  columnOverrides?: Partial<Record<MappedColumnKey, number>>;
  requiredColumns: MappedColumnKey[];
  headerAnchors: HeaderAnchor[];
  trustVerifiedColumn?: boolean;
  configRevision: number;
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
  active?: boolean;
}

export interface PersistedSourceConfigDoc {
  source_id: string;
  title: string;
  sheet_id: string;
  url: string;
  gid?: string;
  tab_name?: string;
  kind: SourceKind;
  fixed_level?: Exclude<CommunityLevel, "both">;
  fixed_degree_group?: string;
  default_level: Exclude<CommunityLevel, "both">;
  default_degree_group: string;
  default_discipline_slug?: string;
  cycle: string;
  date_semantics: DateSemantics;
  school_project_mode: SchoolProjectMode;
  header_row?: number;
  column_overrides: Partial<Record<MappedColumnKey, number>>;
  required_columns: string[];
  header_anchors: HeaderAnchor[];
  trust_verified_column: boolean;
  config_revision: number;
}

/** Lossless conversion from registry entry to persisted DB document fields. */
export function sourceEntryToDocFields(src: SheetSourceEntry): PersistedSourceConfigDoc {
  return {
    source_id: src.id,
    title: src.title,
    sheet_id: src.sheetId,
    url: src.url,
    gid: src.gid,
    tab_name: src.tabName,
    kind: src.kind,
    fixed_level: src.schemaHints.fixedLevel,
    fixed_degree_group: src.schemaHints.fixedDegreeGroup,
    default_level: src.schemaHints.defaultLevel,
    default_degree_group: src.schemaHints.defaultDegreeGroup,
    default_discipline_slug: src.schemaHints.defaultDisciplineSlug,
    cycle: src.cycle,
    date_semantics: src.schemaHints.dateSemantics,
    school_project_mode: src.schemaHints.schoolProjectMode,
    header_row: src.schemaHints.headerRow,
    column_overrides: { ...(src.schemaHints.columnOverrides ?? {}) },
    required_columns: [...src.schemaHints.requiredColumns],
    header_anchors: src.schemaHints.headerAnchors.map((a) => ({ ...a })),
    trust_verified_column: Boolean(src.schemaHints.trustVerifiedColumn),
    config_revision: src.schemaHints.configRevision,
  };
}

/** Lossless reconstruction from persisted DB document fields back into parser config. */
export function sourceDocToEntry(doc: PersistedSourceConfigDoc): SheetSourceEntry {
  return {
    id: doc.source_id,
    title: doc.title,
    shortTitle: doc.title,
    sheetId: doc.sheet_id,
    url: doc.url,
    gid: doc.gid,
    tabName: doc.tab_name,
    level: doc.fixed_level ?? doc.default_level,
    cycle: doc.cycle,
    kind: doc.kind,
    status: "active",
    verifiedReadable: true,
    syncFrequency: "daily",
    schemaHints: {
      headerRow: doc.header_row,
      fixedLevel: doc.fixed_level,
      fixedDegreeGroup: doc.fixed_degree_group,
      defaultLevel: doc.default_level,
      defaultDegreeGroup: doc.default_degree_group,
      defaultDisciplineSlug: doc.default_discipline_slug,
      dateSemantics: doc.date_semantics,
      schoolProjectMode: doc.school_project_mode,
      columnOverrides: { ...doc.column_overrides },
      requiredColumns: doc.required_columns as MappedColumnKey[],
      headerAnchors: doc.header_anchors.map((a) => ({ ...a })),
      trustVerifiedColumn: doc.trust_verified_column,
      configRevision: doc.config_revision,
    },
  };
}

export const SHEET_SOURCES: SheetSourceEntry[] = [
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
      dateSemantics: "cohort_cycle",
      schoolProjectMode: "separate",
      requiredColumns: ["institution", "program"],
      headerAnchors: [],
      trustVerifiedColumn: true,
      configRevision: 1,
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
      dateSemantics: "cohort_cycle",
      schoolProjectMode: "separate",
      requiredColumns: ["institution", "program"],
      headerAnchors: [],
      configRevision: 1,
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
      dateSemantics: "cohort_cycle",
      schoolProjectMode: "separate",
      requiredColumns: ["institution", "program", "degree", "prelimInterview"],
      headerAnchors: [
        { col: 0, matches: "academic institution" },
        { col: 1, matches: "program" },
        { col: 2, matches: "degree" },
      ],
      configRevision: 1,
      notes: "Mixes PhD, PsyD, and Masters in Degree Type; uses free-text Preliminary Interview? dates.",
    },
  },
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
      fixedLevel: "undergraduate",
      fixedDegreeGroup: "internship-reu",
      defaultLevel: "undergraduate",
      defaultDegreeGroup: "internship-reu",
      dateSemantics: "explicit_year_only",
      schoolProjectMode: "combined_program_name",
      columnOverrides: { institution: 0, program: 3, field: 4 },
      requiredColumns: ["institution", "field"],
      headerAnchors: [
        { col: 0, matches: "program name" },
        { col: 4, matches: "field" },
      ],
      configRevision: 1,
      notes: "Fixed undergraduate/internship-reu. Combined school+program cell; interview dates parsed conservatively.",
    },
  },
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
      dateSemantics: "explicit_year_only",
      schoolProjectMode: "separate",
      requiredColumns: [],
      headerAnchors: [],
      configRevision: 1,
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
      dateSemantics: "application_season",
      schoolProjectMode: "separate",
      columnOverrides: { institution: 0, program: 1 },
      requiredColumns: ["institution", "program", "degree", "interviewsOut"],
      headerAnchors: [
        { col: 2, matches: "degree type" },
        { col: 3, matches: "interviews out" },
      ],
      configRevision: 1,
      notes: "Marked defunct in directory. A1 is blank (institution) and B1 was overwritten with 'Chemical Engineering' (program/subfield). Anchored on C1/D1.",
    },
  },
];

export function getSourceCitation(
  source: SheetSourceEntry,
  lastSyncedAt?: string,
  active = true
): SourceCitation {
  return {
    sourceId: source.id,
    sourceTitle: source.title,
    sourceUrl: source.url,
    sourceTab: source.tabName,
    sheetId: source.sheetId,
    cycle: source.cycle,
    lastSyncedAt,
    active,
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

export function parseCsv(input: string, maxCellLength = 2000): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const pushCell = () => {
    row.push(cell.trim().slice(0, maxCellLength));
    cell = "";
  };

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          if (cell.length < maxCellLength) cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else if (cell.length < maxCellLength) {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      pushCell();
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") i += 1;
      pushCell();
      rows.push(row);
      row = [];
    } else if (ch === "\n") {
      pushCell();
      rows.push(row);
      row = [];
    } else if (cell.length < maxCellLength) {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    pushCell();
    rows.push(row);
  }
  return rows;
}

const HEADER_PATTERNS: [MappedColumnKey, RegExp[]][] = [
  ["institution", [/\b(academic )?institution\b/, /\buniversity\b/, /\bschool\b/]],
  [
    "program",
    [
      /\bprogram name\b/,
      /\bprogram\s*\/?\s*area\b/,
      /\bprogram\b/,
      /\bdiscipline\s*\/\s*topic\b/,
      /\bsubfield\b/,
      /\bdepartment\b/,
    ],
  ],
  ["field", [/\bfield\s*\/?\s*discipline\b/, /\bbroad field\b/, /\bcategory\b/]],
  ["degree", [/\bdegree type\b/, /\bdegree level\b/, /\bdegree\b/]],
  ["prelimInterview", [/\bpreliminary interview\b/, /\bprelim interview\b/, /\bround 1\b/]],
  ["interviewsOut", [/\binterviews?\s*out\b/, /\binterview invited?\b/]],
  ["interviewVerified", [/\binterview verified\b/, /\bverified\b/]],
  [
    "inviteDate",
    [/\bdate of interview invitation\b/, /\binterview invite date\b/, /\binvite date\b/, /\bnotification date\b/],
  ],
  ["interviewDatesText", [/\bofficial interview dates?\b/, /\binterview dates?\b/]],
  ["interviewFormat", [/\binterview method\b/, /\binterview format\b/, /\bformat\b/, /\bmodality\b/]],
  [
    "citizenship",
    [/\binternational\s*\/\s*domestic\b/, /\bdomestic\s*\/\s*international\b/, /\bcitizenship\b/, /\bapplicant type\b/],
  ],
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

/** Validates required columns AND positional neighbor anchors so moved columns fail fast. */
export function validateSourceHeaders(
  headers: string[],
  columnMap: Partial<Record<MappedColumnKey, number>>,
  hints: SourceSchemaHints
): { ok: boolean; reason?: string } {
  for (const req of hints.requiredColumns) {
    const col = columnMap[req];
    if (col === undefined || col < 0 || col >= headers.length) {
      return { ok: false, reason: `Missing required column "${req}"` };
    }
  }
  for (const anchor of hints.headerAnchors) {
    const actual = (headers[anchor.col] ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    if (!actual.includes(anchor.matches.toLowerCase())) {
      return {
        ok: false,
        reason: `Header anchor mismatch at col ${anchor.col}: expected "${anchor.matches}", got "${actual}"`,
      };
    }
  }
  return { ok: true };
}

export interface NormalizedLevelDegree {
  level: Exclude<CommunityLevel, "both">;
  degreeGroup: string;
  degreeLabel: string;
  degreeConflict?: boolean;
}

const DEGREE_LABEL_MAP: Record<string, string> = {
  phd: "PhD",
  psyd: "PsyD",
  masters: "Masters",
  "md-phd": "MD/PhD",
  postdoc: "Postdoc",
  "internship-reu": "REU / Internship",
  bachelors: "Bachelor's",
  transfer: "Transfer",
};

function matchDegreeText(text: string): { level: Exclude<CommunityLevel, "both">; degreeGroup: string } | null {
  const s = text.toLowerCase();
  if (/\b(reu|surf|srop|undergrad(uate)? summer|summer research|internship)\b/.test(s)) {
    return { level: "undergraduate", degreeGroup: "internship-reu" };
  }
  if (/\b(b\.?s\.?|b\.?a\.?|bachelor'?s?|undergrad(uate)? admissions?)\b/.test(s)) {
    return { level: "undergraduate", degreeGroup: "bachelors" };
  }
  if (/\b(md\s*[-/]\s*phd|mstp)\b/.test(s)) {
    return { level: "graduate", degreeGroup: "md-phd" };
  }
  if (/\bpsy\.?d\.?\b/.test(s)) {
    return { level: "graduate", degreeGroup: "psyd" };
  }
  if (/\b(ph\.?d\.?|d\.?phil\.?|doctoral|doctorate)\b/.test(s)) {
    return { level: "graduate", degreeGroup: "phd" };
  }
  if (/\b(master'?s?|m\.?s\.?|m\.?a\.?|m\.?eng\.?|m\.?sc\.?|m\.?a\.?p\.?|mph)\b/.test(s)) {
    return { level: "graduate", degreeGroup: "masters" };
  }
  if (/\bpostdoc(toral)?\b/.test(s)) {
    return { level: "graduate", degreeGroup: "postdoc" };
  }
  return null;
}

/**
 * Fixed source level/degree (e.g. REU = undergraduate/internship-reu) ALWAYS win.
 * On mixed sheets, prefer explicit degree column over program text and flag contradictions.
 */
export function classifyLevelAndDegree(
  rawDegree: string,
  rawProgram: string,
  hints: Pick<
    SourceSchemaHints,
    "fixedLevel" | "fixedDegreeGroup" | "defaultLevel" | "defaultDegreeGroup"
  >
): NormalizedLevelDegree {
  if (hints.fixedLevel && hints.fixedDegreeGroup) {
    const fixedDeg = normalizeIdentitySlug(hints.fixedDegreeGroup);
    return {
      level: hints.fixedLevel,
      degreeGroup: fixedDeg,
      degreeLabel: DEGREE_LABEL_MAP[fixedDeg] ?? hints.fixedDegreeGroup,
    };
  }

  const fromDegree = rawDegree.trim() ? matchDegreeText(rawDegree) : null;
  const fromProgram = rawProgram.trim() ? matchDegreeText(rawProgram) : null;
  const degreeConflict = Boolean(
    fromDegree &&
      fromProgram &&
      (fromDegree.level !== fromProgram.level || fromDegree.degreeGroup !== fromProgram.degreeGroup)
  );

  const chosen = fromDegree ?? fromProgram;
  if (chosen) {
    return {
      level: hints.fixedLevel ?? chosen.level,
      degreeGroup: hints.fixedDegreeGroup ? normalizeIdentitySlug(hints.fixedDegreeGroup) : chosen.degreeGroup,
      degreeLabel: DEGREE_LABEL_MAP[chosen.degreeGroup] ?? (rawDegree.trim() || "Other"),
      degreeConflict: degreeConflict || undefined,
    };
  }

  const defDeg = normalizeIdentitySlug(hints.fixedDegreeGroup ?? hints.defaultDegreeGroup);
  return {
    level: hints.fixedLevel ?? hints.defaultLevel,
    degreeGroup: defDeg,
    degreeLabel: DEGREE_LABEL_MAP[defDeg] ?? (rawDegree.trim() || "Other"),
  };
}

export function normalizeCitizenship(raw: string): CitizenshipCode {
  const s = raw.toLowerCase().trim();
  if (!s) return "unknown";
  if (s.includes("both") || (s.includes("dom") && s.includes("int"))) return "both";
  if (s.includes("int")) return "international_only";
  if (s.includes("dom")) return "domestic_only";
  return "unknown";
}

export function normalizeFormat(raw: string): InterviewFormat {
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

function toValidIsoDate(year: number, month: number, day: number): string | null {
  if (year < 2020 || year > 2035 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Resolves a single ISO or M/D(/YY) token according to explicit per-source dateSemantics.
 * Leaves yearless dates unresolved on `explicit_year_only` sheets instead of guessing.
 */
function resolveDateToken(
  token: string,
  cycle: string,
  dateSemantics: DateSemantics
): { iso: string | null; ambiguous: boolean } {
  const isoMatch = token.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return {
      iso: toValidIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3])),
      ambiguous: false,
    };
  }
  const slash = token.match(/\b(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/(\d{2,4}))?\b/);
  if (!slash) return { iso: null, ambiguous: false };

  const month = Number(slash[1]);
  const day = Number(slash[2]);
  if (slash[3]) {
    const rawYear = Number(slash[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    return { iso: toValidIsoDate(year, month, day), ambiguous: false };
  }

  if (dateSemantics === "explicit_year_only") {
    return { iso: null, ambiguous: true };
  }

  const years = cycle.match(/\d{4}/g)?.map(Number) ?? [];
  if (years.length === 0) return { iso: null, ambiguous: true };
  const startYear = years[0];
  let year: number;
  if (dateSemantics === "cohort_cycle" && years.length >= 2) {
    // e.g. cycle "2027-2028": Sept-Dec invites occurred in 2026 (startYear - 1)
    year = month >= 9 ? startYear - 1 : startYear;
  } else {
    // e.g. application_season "2026-2027": Sept-Dec invites occur in 2026 (startYear), Jan-May in 2027
    year = years.length >= 2 && month <= 8 ? startYear + 1 : startYear;
  }
  return { iso: toValidIsoDate(year, month, day), ambiguous: false };
}

function extractAllDatesFromText(
  raw: string,
  cycle: string,
  dateSemantics: DateSemantics
): { dates: string[]; hadAmbiguous: boolean } {
  const tokens =
    raw.match(/\b20\d{2}-\d{2}-\d{2}\b|\b(?:1[0-2]|0?[1-9])\/(?:3[01]|[12]\d|0?[1-9])(?:\/\d{2,4})?\b/g) ??
    [];
  const dates: string[] = [];
  let hadAmbiguous = false;
  for (const tok of tokens) {
    const r = resolveDateToken(tok, cycle, dateSemantics);
    if (r.iso) dates.push(r.iso);
    if (r.ambiguous) hadAmbiguous = true;
  }
  return { dates: [...new Set(dates)].sort(), hadAmbiguous };
}

const NON_INTERVIEW_RESULT_RE = /\b(accept(ed|ance|ances)?|reject(ed|ion|ions)?|waitlist(ed)?|admit(ted)?|denied|offer(s|ed)?)\b/i;

function sanitizeInterviewExcerpt(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed || NON_INTERVIEW_RESULT_RE.test(trimmed)) return undefined;
  return trimmed.slice(0, 240);
}

export interface ParsedInterviewSignals {
  interviewsOut: boolean;
  interviewVerified: boolean;
  firstInviteDate?: string;
  latestInviteDate?: string;
  inviteDates: string[];
  interviewDatesText?: string;
  format: InterviewFormat;
  round: InterviewRound;
  interviewExcerpt?: string;
  needsReview?: boolean;
  reviewReason?: string;
}

/**
 * Extracts interview-only evidence strictly:
 * - Bare dates in a dedicated `prelimInterview` or `inviteDate` column count as invite dates.
 * - Inside free-text `timeline`, ONLY dates anchored to an invite phrase ("interview invite 12/3",
 *   "invited for interview 2/1") become invite dates — "Applied 1/2. Interview scheduled 2/5."
 *   produces NO invite_date.
 * - Bare appointment dates never infer `round = "final_single"`.
 * - Acceptance/rejection/waitlist text is never copied into public excerpts.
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
  cycle: string,
  dateSemantics: DateSemantics = "cohort_cycle",
  trustVerifiedColumn = false
): ParsedInterviewSignals {
  const outRaw = fields.interviewsOut ?? "";
  const prelimRaw = fields.prelimInterview ?? "";
  const timelineRaw = fields.timeline ?? "";
  const dateRaw = fields.inviteDate ?? "";
  const noInterviewRe = /\b(no interview|haven'?t heard|nothing yet|not yet|n\/a|none)\b/i;

  const prelimDates =
    prelimRaw.trim() && !noInterviewRe.test(prelimRaw)
      ? extractAllDatesFromText(prelimRaw, cycle, dateSemantics)
      : { dates: [], hadAmbiguous: false };
  const prelimDateOnly =
    prelimRaw.trim() &&
    !noInterviewRe.test(prelimRaw) &&
    /^[\s()[\]0-9/,-]+$/.test(prelimRaw.trim()) &&
    (prelimDates.dates.length > 0 || prelimDates.hadAmbiguous);

  const prelimPositive =
    prelimDateOnly ||
    (Boolean(prelimRaw.trim()) &&
      !noInterviewRe.test(prelimRaw) &&
      /\b(yes|received|recieved|invited?|invite|prelim|prelm|scheduled)\b/i.test(prelimRaw));

  const explicitInviteDates =
    dateRaw.trim() && !noInterviewRe.test(dateRaw)
      ? extractAllDatesFromText(dateRaw, cycle, dateSemantics)
      : { dates: [], hadAmbiguous: false };

  // In free-text timeline, only accept dates explicitly tied to invite wording (NOT "Applied 1/2" or "Interview scheduled 2/5")
  const timelineInvitePhrase = timelineRaw.match(
    /(?:interview\s+invites?(?:\s+out)?(?:\s+on)?|invited(?:\s+to|\s+for)?\s+(?:an?\s+)?interview(?:\s+on)?)\s*[:,-]?\s*((?:20\d{2}-\d{2}-\d{2}|(?:1[0-2]|0?[1-9])\/(?:3[01]|[12]\d|0?[1-9])(?:\/\d{2,4})?))/i
  );
  const timelineInviteDates = timelineInvitePhrase
    ? extractAllDatesFromText(timelineInvitePhrase[1], cycle, dateSemantics)
    : { dates: [], hadAmbiguous: false };

  const timelinePositive =
    Boolean(timelineRaw.trim()) &&
    !noInterviewRe.test(timelineRaw) &&
    /\binterview(ed|s| invite| invites| round)?\b/i.test(timelineRaw);

  const inviteDates = [
    ...new Set([
      ...explicitInviteDates.dates,
      ...prelimDates.dates,
      ...timelineInviteDates.dates,
    ]),
  ].sort();

  const interviewsOut =
    parseTruthyCheckbox(outRaw) ||
    prelimPositive ||
    timelinePositive ||
    explicitInviteDates.dates.length > 0;

  let round: InterviewRound = "unknown";
  if (prelimPositive || /\b(round\s*1|first round|prelim|prelm|pre[- ]interview)\b/i.test(prelimRaw)) {
    round = "round_1";
  } else if (/\b(final|single round|official interview)\b/i.test(`${prelimRaw} ${fields.interviewDatesText ?? ""}`)) {
    round = "final_single";
  }

  const hadAmbiguous =
    explicitInviteDates.hadAmbiguous ||
    prelimDates.hadAmbiguous ||
    timelineInviteDates.hadAmbiguous;

  const interviewDatesText = fields.interviewDatesText?.trim()
    ? sanitizeInterviewExcerpt(fields.interviewDatesText)
    : undefined;

  const excerptCandidate = prelimPositive
    ? prelimRaw
    : timelinePositive
    ? timelineRaw.match(/interview[^\n.;]{0,80}/i)?.[0] ?? ""
    : "";

  return {
    interviewsOut,
    interviewVerified:
      interviewsOut && trustVerifiedColumn && parseTruthyCheckbox(fields.interviewVerified ?? ""),
    firstInviteDate: inviteDates.length > 0 ? inviteDates[0] : undefined,
    latestInviteDate: inviteDates.length > 0 ? inviteDates[inviteDates.length - 1] : undefined,
    inviteDates,
    interviewDatesText,
    format: normalizeFormat(fields.interviewFormat ?? ""),
    round,
    interviewExcerpt: sanitizeInterviewExcerpt(excerptCandidate),
    needsReview: hadAmbiguous || undefined,
    reviewReason: hadAmbiguous ? "Ambiguous yearless date left unresolved" : undefined,
  };
}

export interface RoutedSheetProgram {
  targetCanonicalKey: string;
  targetLevel: Exclude<CommunityLevel, "both">;
  targetDisciplineSlug: string;
  targetDisciplineLabel: string;
  targetDegreeGroup: string;
  targetDegreeLabel: string;
  degreeConflict?: boolean;
  cycle: string;
  institutionName: string;
  institutionSlug: string;
  programName: string;
  programCanonicalKey: string;
  countryCode?: string;
  country?: string;
  region?: string;
  interviewsOut: boolean;
  interviewVerified: boolean;
  firstInviteDate?: string;
  latestInviteDate?: string;
  inviteDates: string[];
  interviewDatesText?: string;
  interviewFormat: InterviewFormat;
  interviewRound: InterviewRound;
  citizenship: CitizenshipCode;
  contactMethod?: string;
  interviewExcerpt?: string;
  needsReview?: boolean;
  reviewReason?: string;
  source: SourceCitation;
}

export function routeSheetRow(
  row: string[],
  columnMap: Partial<Record<MappedColumnKey, number>>,
  source: SheetSourceEntry,
  globalAliases: AliasEntry[] = [],
  syncedAt = new Date().toISOString().slice(0, 10)
): { item: RoutedSheetProgram | null; rejectedReason?: string } {
  const get = (key: MappedColumnKey) => {
    const idx = columnMap[key];
    return idx !== undefined ? (row[idx] ?? "").trim() : "";
  };

  const rawInstitution = get("institution");
  const rawProgram = get("program");
  const rawField = get("field");
  const rawDegree = get("degree");

  if (!rawInstitution && !rawProgram) return { item: null, rejectedReason: "empty_row" };

  let institutionName = rawInstitution;
  let programName = rawProgram;
  let needsReview = false;
  let reviewReason: string | undefined;

  if (source.schemaHints.schoolProjectMode === "combined_program_name") {
    // Do NOT fabricate a fake institution from a combined cell like "Yale Bdsy" when track is blank
    institutionName = rawInstitution || rawProgram;
    programName = rawProgram || rawField || source.schemaHints.defaultDisciplineSlug || "General";
    needsReview = true;
    reviewReason = "Combined school/program label requires review";
  } else {
    institutionName = rawInstitution;
    programName = rawProgram || rawField || source.schemaHints.defaultDisciplineSlug || "General";
    if (!institutionName) return { item: null, rejectedReason: "missing_institution" };
  }

  if (institutionName.length < 2) return { item: null, rejectedReason: "short_institution" };
  if (
    /^(\[?example|instruction|note:|template|https?:\/\/|academic institution$|university$|program name$)/i.test(
      institutionName
    )
  ) {
    return { item: null, rejectedReason: "header_or_example" };
  }

  const levelDeg = classifyLevelAndDegree(rawDegree, `${programName} ${rawField}`, source.schemaHints);

  // Only global active aliases are applied during cross-board routing
  const activeGlobalAliases = globalAliases.filter(
    (a) => a.scope !== "tracker" && a.status !== "revoked"
  );

  const resolved =
    resolveCanonicalDiscipline(programName, activeGlobalAliases) ??
    resolveCanonicalDiscipline(rawField, activeGlobalAliases) ??
    (source.schemaHints.defaultDisciplineSlug
      ? resolveCanonicalDiscipline(source.schemaHints.defaultDisciplineSlug, activeGlobalAliases)
      : null);

  const disciplineSlug =
    resolved?.slug ?? normalizeIdentitySlug(rawField || programName || "general");
  const disciplineLabel = resolved?.label ?? (rawField || programName || "General");
  const cycle = normalizeCycleStrict(source.cycle);
  if (!cycle) return { item: null, rejectedReason: "invalid_cycle" };

  const instResolved = resolveCanonicalInstitution(institutionName, activeGlobalAliases);
  const geo = resolveCampusGeography(instResolved.slug);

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
      interviewVerified: get("interviewVerified"),
      inviteDate: get("inviteDate"),
      interviewDatesText: get("interviewDatesText"),
      interviewFormat: get("interviewFormat"),
      timeline: get("timeline"),
      notes: get("notes"),
    },
    cycle,
    source.schemaHints.dateSemantics,
    Boolean(source.schemaHints.trustVerifiedColumn)
  );

  const combinedNeedsReview =
    needsReview || Boolean(levelDeg.degreeConflict) || Boolean(interview.needsReview) || undefined;
  const combinedReviewReason =
    [
      reviewReason,
      levelDeg.degreeConflict ? "Degree text conflicts with explicit degree column" : undefined,
      interview.reviewReason,
    ]
      .filter(Boolean)
      .join("; ") || undefined;

  return {
    item: {
      targetCanonicalKey,
      targetLevel: levelDeg.level,
      targetDisciplineSlug: disciplineSlug,
      targetDisciplineLabel: disciplineLabel,
      targetDegreeGroup: levelDeg.degreeGroup,
      targetDegreeLabel: levelDeg.degreeLabel,
      degreeConflict: levelDeg.degreeConflict,
      cycle,
      institutionName,
      institutionSlug: instResolved.slug,
      programName,
      programCanonicalKey: buildCanonicalProgramKey(
        institutionName,
        programName,
        activeGlobalAliases
      ),
      countryCode: geo?.countryCode,
      country: geo?.country,
      region: geo?.region,
      interviewsOut: interview.interviewsOut,
      interviewVerified: interview.interviewVerified,
      firstInviteDate: interview.firstInviteDate,
      latestInviteDate: interview.latestInviteDate,
      inviteDates: interview.inviteDates,
      interviewDatesText: interview.interviewDatesText,
      interviewFormat: interview.format,
      interviewRound: interview.round,
      citizenship: normalizeCitizenship(get("citizenship")),
      contactMethod: get("contactMethod").slice(0, 40) || undefined,
      interviewExcerpt: interview.interviewExcerpt,
      needsReview: combinedNeedsReview,
      reviewReason: combinedReviewReason,
      source: getSourceCitation(source, syncedAt, true),
    },
  };
}

export interface ObservationSignals {
  sourceId: string;
  interviewsOut: boolean;
  interviewVerified: boolean;
  firstInviteDate?: string;
  latestInviteDate?: string;
  inviteDates: string[];
  interviewDatesText?: string;
  interviewFormat: InterviewFormat;
  interviewRound: InterviewRound;
  citizenship: CitizenshipCode;
  contactMethod?: string;
  interviewExcerpt?: string;
  active: boolean;
}

export interface ModConfirmedFields {
  verified?: boolean;
  inviteDate?: string;
  format?: Exclude<InterviewFormat, "unknown">;
  round?: Exclude<InterviewRound, "unknown">;
  datesText?: string;
}

/**
 * Pure, order-independent projection computed from ALL current active observations
 * plus per-field moderator confirmations.
 * - A sheet retracting TRUE -> FALSE cleanly removes its assertion.
 * - Turning off trust_verified_column cleanly revokes sheet verification.
 * - Conflicting equally authoritative formats/rounds are preserved explicitly (never first-writer-wins).
 * - Moderator authority applies strictly per confirmed field (never promotes unverified sheet dates).
 */
export function projectProgramFromObservations(
  observations: ObservationSignals[],
  modConfirmed?: ModConfirmedFields
) {
  const activeObs = observations.filter((o) => o.active);

  const obsOut = activeObs.some((o) => o.interviewsOut);
  const obsVerified = activeObs.some((o) => o.interviewsOut && o.interviewVerified);

  const allDates = [
    ...new Set(activeObs.flatMap((o) => o.inviteDates).filter(Boolean)),
  ].sort();

  const distinctFormats = [
    ...new Set(activeObs.map((o) => o.interviewFormat).filter((f) => f !== "unknown")),
  ].sort() as Exclude<InterviewFormat, "unknown">[];

  const distinctRounds = [
    ...new Set(activeObs.map((o) => o.interviewRound).filter((r) => r !== "unknown")),
  ].sort() as Exclude<InterviewRound, "unknown">[];

  let citizenship: CitizenshipCode = "unknown";
  for (const o of activeObs) {
    citizenship = mergeCitizenship(citizenship, o.citizenship);
  }

  const datesTexts = [
    ...new Set(activeObs.map((o) => o.interviewDatesText).filter((t): t is string => Boolean(t))),
  ].sort();
  const contacts = [
    ...new Set(activeObs.map((o) => o.contactMethod).filter((t): t is string => Boolean(t))),
  ].sort();
  const excerpts = [
    ...new Set(activeObs.map((o) => o.interviewExcerpt).filter((t): t is string => Boolean(t))),
  ].sort();

  const interviewsOut = Boolean(modConfirmed?.verified) || obsOut;
  const interviewVerified =
    modConfirmed?.verified !== undefined ? modConfirmed.verified : obsVerified;

  // Per-field moderator lock: if mod confirmed inviteDate, keep ONLY mod's date; never promote sheet date
  const firstInviteDate = modConfirmed?.inviteDate ?? allDates[0];
  const latestInviteDate = modConfirmed?.inviteDate ?? allDates[allDates.length - 1];

  const interviewFormat: InterviewFormat =
    modConfirmed?.format ?? (distinctFormats.length === 1 ? distinctFormats[0] : distinctFormats[0] ?? "unknown");
  const conflictingFormats =
    !modConfirmed?.format && distinctFormats.length > 1 ? distinctFormats : undefined;

  const interviewRound: InterviewRound =
    modConfirmed?.round ?? (distinctRounds.length === 1 ? distinctRounds[0] : distinctRounds[0] ?? "unknown");
  const conflictingRounds =
    !modConfirmed?.round && distinctRounds.length > 1 ? distinctRounds : undefined;

  return {
    interviewsOut,
    interviewVerified,
    firstInviteDate,
    latestInviteDate,
    interviewDatesText: modConfirmed?.datesText ?? datesTexts[0],
    interviewFormat,
    conflictingFormats,
    interviewRound,
    conflictingRounds,
    citizenship,
    contactMethod: contacts[0],
    interviewExcerpt: excerpts[0],
  };
}

/** Deduplicates duplicate rows within a single source CSV via order-independent projection. */
export function dedupeRoutedPrograms(items: RoutedSheetProgram[]): {
  deduped: RoutedSheetProgram[];
  mergedCount: number;
} {
  const groups = new Map<string, RoutedSheetProgram[]>();
  for (const item of items) {
    const compositeKey = `${item.targetCanonicalKey}||${item.programCanonicalKey}`;
    const list = groups.get(compositeKey);
    if (list) list.push(item);
    else groups.set(compositeKey, [item]);
  }

  const deduped: RoutedSheetProgram[] = [];
  let mergedCount = 0;
  for (const group of groups.values()) {
    if (group.length === 1) {
      deduped.push(group[0]);
      continue;
    }
    mergedCount += group.length - 1;
    const base = group[0];
    const proj = projectProgramFromObservations(
      group.map((g) => ({
        sourceId: g.source.sourceId,
        interviewsOut: g.interviewsOut,
        interviewVerified: g.interviewVerified,
        firstInviteDate: g.firstInviteDate,
        latestInviteDate: g.latestInviteDate,
        inviteDates: g.inviteDates,
        interviewDatesText: g.interviewDatesText,
        interviewFormat: g.interviewFormat,
        interviewRound: g.interviewRound,
        citizenship: g.citizenship,
        contactMethod: g.contactMethod,
        interviewExcerpt: g.interviewExcerpt,
        active: true,
      }))
    );
    const allDates = [...new Set(group.flatMap((g) => g.inviteDates))].sort();
    deduped.push({
      ...base,
      interviewsOut: proj.interviewsOut,
      interviewVerified: proj.interviewVerified,
      firstInviteDate: proj.firstInviteDate,
      latestInviteDate: proj.latestInviteDate,
      inviteDates: allDates,
      interviewDatesText: proj.interviewDatesText,
      interviewFormat: proj.interviewFormat,
      interviewRound: proj.interviewRound,
      citizenship: proj.citizenship,
      contactMethod: proj.contactMethod,
      interviewExcerpt: proj.interviewExcerpt,
      needsReview: group.some((g) => g.needsReview) || undefined,
    });
  }

  return { deduped, mergedCount };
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
  globalAliases: AliasEntry[] = [],
  syncedAt = new Date().toISOString().slice(0, 10)
): {
  headerRowIndex: number;
  headers: string[];
  columnMap: Partial<Record<MappedColumnKey, number>>;
  headerValidation: { ok: boolean; reason?: string };
  routed: RoutedSheetProgram[];
  boardCounts: Record<string, number>;
  rawRowCount: number;
  rejectedRowCount: number;
  routedRowCount: number;
  uniqueKeyCount: number;
  dedupedWithinSourceCount: number;
} {
  const rows = parseCsv(csvText);
  if (rows.length === 0) {
    return {
      headerRowIndex: 0,
      headers: [],
      columnMap: {},
      headerValidation: { ok: false, reason: "Empty CSV response" },
      routed: [],
      boardCounts: {},
      rawRowCount: 0,
      rejectedRowCount: 0,
      routedRowCount: 0,
      uniqueKeyCount: 0,
      dedupedWithinSourceCount: 0,
    };
  }

  const headerRowIndex = detectHeaderRowIndex(rows, source.schemaHints.headerRow);
  const headers = rows[headerRowIndex] ?? [];
  const columnMap = mapHeaders(headers, source.schemaHints.columnOverrides);
  const headerValidation = validateSourceHeaders(headers, columnMap, source.schemaHints);

  if (!headerValidation.ok) {
    return {
      headerRowIndex,
      headers,
      columnMap,
      headerValidation,
      routed: [],
      boardCounts: {},
      rawRowCount: Math.max(0, rows.length - headerRowIndex - 1),
      rejectedRowCount: 0,
      routedRowCount: 0,
      uniqueKeyCount: 0,
      dedupedWithinSourceCount: 0,
    };
  }

  const rawRouted: RoutedSheetProgram[] = [];
  let rejectedRowCount = 0;
  let rawRowCount = 0;

  for (let i = headerRowIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.every((c) => !c)) continue;
    rawRowCount += 1;
    const { item } = routeSheetRow(row, columnMap, source, globalAliases, syncedAt);
    if (!item) {
      rejectedRowCount += 1;
      continue;
    }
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
    headerValidation,
    routed: deduped,
    boardCounts,
    rawRowCount,
    rejectedRowCount,
    routedRowCount: rawRouted.length,
    uniqueKeyCount: deduped.length,
    dedupedWithinSourceCount: mergedCount,
  };
}

/** Snapshot anomaly gate preventing header-only, vandalized, or wildly duplicated imports. */
export function evaluateSnapshotAnomalies(
  candidate: {
    rawRowCount: number;
    routedRowCount: number;
    uniqueKeyCount: number;
    dedupedWithinSourceCount: number;
    missingCount: number;
    boardMoveCount: number;
  },
  previousAcceptedUniqueCount: number
): { ok: boolean; reason?: string } {
  if (candidate.uniqueKeyCount === 0) {
    return { ok: false, reason: "Header-only or zero valid programs parsed" };
  }
  if (
    candidate.routedRowCount >= 20 &&
    candidate.dedupedWithinSourceCount / candidate.routedRowCount > 0.35
  ) {
    return {
      ok: false,
      reason: `Excessive within-source duplicate ratio (${candidate.dedupedWithinSourceCount}/${candidate.routedRowCount})`,
    };
  }
  if (previousAcceptedUniqueCount >= 20) {
    const missingRatio = candidate.missingCount / previousAcceptedUniqueCount;
    if (missingRatio > 0.25) {
      return {
        ok: false,
        reason: `Mass disappearance quarantined (${candidate.missingCount}/${previousAcceptedUniqueCount} missing)`,
      };
    }
    const moveRatio = candidate.boardMoveCount / previousAcceptedUniqueCount;
    if (moveRatio > 0.25) {
      return {
        ok: false,
        reason: `Mass board movement quarantined (${candidate.boardMoveCount}/${previousAcceptedUniqueCount} moved)`,
      };
    }
  }
  return { ok: true };
}

export function normalizeSourceTitleForSearch(title: string): string {
  return normalizeTextKey(title);
}

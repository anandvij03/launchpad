import type { SourceCitation } from "./sources";

export type EducationLevel = "graduate" | "undergraduate" | "both";
export type CitizenshipCode = "domestic_only" | "international_only" | "both" | "unknown";
export type InterviewFormat = "virtual" | "in_person" | "hybrid" | "unknown";
export type InterviewRound = "round_1" | "final_single" | "unknown";

export interface CommunityMeta {
  slug: string;
  name: string;
  shortName: string;
  level: EducationLevel;
  category: string;
  categorySlug: string;
  degreeGroup: string; // e.g. "phd", "masters", "bachelors", "internship_reu", "fellowship"
  degreeLevel: string; // display label e.g. "PhD", "Undergraduate", "REU / Internship"
  description: string;
  accentColor: "academia" | "industry";
  activeCycle: string;
  historicalCycles: string[];
  enabledModules: string[];
  sources?: SourceCitation[];
}

export interface CommunityKPIs {
  programCount: number;
  institutionCount: number;
  interviewsOutCount: number;
  verifiedCount: number;
  internationalNotifiedCount: number;
  domesticOnlyCount: number;
  updatesCount: number;
  statsCount: number;
  pollVotesTotal: number;
}

export interface SubCategoryNode {
  slug: string;
  name: string;
  count: number;
}

export interface CategoryNode {
  slug: string;
  name: string;
  count: number;
  subCategories: SubCategoryNode[];
}

export interface FacetCount {
  name: string;
  count: number;
}

export interface CommunityCycle {
  slug: string;
  label: string;
  status: "active" | "archived";
  lastSyncedAt: string;
  kpis: CommunityKPIs;
  categoryTree: CategoryNode[];
  countries: FacetCount[];
  degrees: FacetCount[];
}

export interface CommunityInstitution {
  slug: string;
  name: string;
  country: string;
  region: string;
  aliases: string[];
  programCount: number;
  interviewsOutCount: number;
  verifiedCount: number;
  categories: string[];
}

export interface CommunityProgram {
  slug: string;
  institutionSlug: string;
  institutionName: string;
  programName: string;
  country: string;
  region: string;
  degreeLevel: string;
  broadCategory: string;
  subCategory: string;
  broadCategorySlug: string;
  subCategorySlug: string;
  interviewsOut: boolean;
  interviewVerified: boolean;
  citizenship: CitizenshipCode;
  contactMethod: string | null;
  interviewInviteDates: string[];
  interviewInviteDateRaw: string | null;
  notes: string | null;
  interviewDatesText: string | null;
  format: InterviewFormat;
  round: InterviewRound;
  appliedCount: number;
  inviteCount: number;
}

export interface DiscoveryProgramItem {
  slug: string;
  institutionSlug: string;
  institutionName: string;
  programName: string;
  country: string;
  region: string;
  degreeLevel: string;
  broadCategory: string;
  subCategory: string;
  broadCategorySlug: string;
  subCategorySlug: string;
  interviewsOut: boolean;
  interviewVerified: boolean;
  citizenship: CitizenshipCode;
  interviewInviteDates: string[];
  latestInviteDate: string | null;
  interviewDatesText: string | null;
  format: InterviewFormat;
  round: InterviewRound;
  appliedCount: number;
  inviteCount: number;
  hasNote: boolean;
}

export interface InterviewReport {
  id: string;
  datePosted: string | null;
  dateReceived: string | null;
  timeReceived: string | null;
  university: string;
  program: string;
  broadCategory: string;
  subCategory: string;
  citizenship: "domestic" | "international" | "unknown";
  verified: boolean;
  note: string | null;
}

export interface ProgramUpdate {
  id: string;
  datePosted: string | null;
  university: string;
  program: string;
  broadCategory: string;
  subCategory: string;
  category: string;
  source: string;
  summary: string;
  keyDates: string | null;
  verified: boolean;
  notes: string | null;
}

export interface ApplicantStatEntry {
  id: string;
  date: string | null;
  university: string;
  program: string;
  broadCategory: string;
  subCategory: string;
  citizenship: "domestic" | "international" | "unknown";
  undergradType: string | null;
  highestDegree: string | null;
  gpa: number | null;
  gpaText: string | null;
  researchExperience: string | null;
  publications: string | null;
  presentations: string | null;
  priorPiContact: string | null;
  notes: string | null;
}

export interface CommunityPollOption {
  id: string;
  label: string;
  votes: number;
}

export interface CommunityPoll {
  id: string;
  question: string;
  options: CommunityPollOption[];
  totalVotes: number;
}

export interface CommunityBundle {
  community: CommunityMeta;
  cycle: CommunityCycle;
  institutions: CommunityInstitution[];
  programs: CommunityProgram[];
  recentReports: InterviewReport[];
  programUpdates: ProgramUpdate[];
  applicantStats: ApplicantStatEntry[];
  polls: CommunityPoll[];
}

export interface CommunityDirectoryEntry {
  community: CommunityMeta;
  activeCycleLabel: string;
  kpis: CommunityKPIs | null;
  verifiedInterviewsCount: number;
  lastSyncedAt: string | null;
  topCategories: { slug: string; name: string; count: number }[];
  latestReports: InterviewReport[];
  sources: SourceCitation[];
}

export function getEducationLevelLabel(level: EducationLevel): string {
  switch (level) {
    case "graduate":
      return "Graduate";
    case "undergraduate":
      return "Undergraduate";
    case "both":
      return "UG + Graduate";
  }
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return "—";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const d = new Date(Date.UTC(year, month, day));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function getCitizenshipLabel(code: CitizenshipCode): string {
  switch (code) {
    case "both":
      return "Domestic & Intl";
    case "domestic_only":
      return "Domestic only";
    case "international_only":
      return "Intl only";
    default:
      return "—";
  }
}

export function getFormatLabel(format: InterviewFormat): string {
  switch (format) {
    case "virtual":
      return "Virtual";
    case "in_person":
      return "In-person";
    case "hybrid":
      return "Hybrid";
    default:
      return "—";
  }
}

export function getRoundLabel(round: InterviewRound): string {
  switch (round) {
    case "round_1":
      return "Round 1 / Pre-interview";
    case "final_single":
      return "Final / Single round";
    default:
      return "—";
  }
}

export function toDiscoveryItem(p: CommunityProgram): DiscoveryProgramItem {
  const sortedInvites = [...p.interviewInviteDates].sort();
  return {
    slug: p.slug,
    institutionSlug: p.institutionSlug,
    institutionName: p.institutionName,
    programName: p.programName,
    country: p.country,
    region: p.region,
    degreeLevel: p.degreeLevel,
    broadCategory: p.broadCategory,
    subCategory: p.subCategory,
    broadCategorySlug: p.broadCategorySlug,
    subCategorySlug: p.subCategorySlug,
    interviewsOut: p.interviewsOut,
    interviewVerified: p.interviewVerified,
    citizenship: p.citizenship,
    interviewInviteDates: sortedInvites,
    latestInviteDate: sortedInvites.length > 0 ? sortedInvites[sortedInvites.length - 1] : null,
    interviewDatesText: p.interviewDatesText,
    format: p.format,
    round: p.round,
    appliedCount: p.appliedCount,
    inviteCount: p.inviteCount,
    hasNote: Boolean(p.notes),
  };
}

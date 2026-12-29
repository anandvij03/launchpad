export type UseCase =
  | "personal"
  | "admissions_counselor"
  | "job_agent"
  | "career_counselor";

export type ViewScope = "cohort" | "workspace";

export type TrackKey = "academia" | "industry";

export type EnabledTracks = "both" | "academia" | "industry";

export const ENABLED_TRACKS_LABELS: Record<EnabledTracks, string> = {
  both: "Grad school & jobs",
  academia: "Grad school only",
  industry: "Jobs & internships only",
};

export interface UseCaseConfig {
  id: UseCase;
  label: string;
  shortLabel: string;
  description: string;
  subtitle: string;
  tracks: {
    academia: boolean;
    industry: boolean;
  };
  isMultiClient: boolean;
  showCommunity: boolean;
  defaultTrack: "all" | TrackKey;
  terms: {
    clientSingular: string;
    clientPlural: string;
    workspaceLabel: string;
  };
  navLabels: {
    home: string;
    notes: string;
    contacts: string;
    documents: string;
  };
  defaultContactScope: "all" | TrackKey;
}

export const USE_CASE_ORDER: UseCase[] = [
  "personal",
  "admissions_counselor",
  "job_agent",
  "career_counselor",
];

export const USE_CASE_CONFIGS: Record<UseCase, UseCaseConfig> = {
  personal: {
    id: "personal",
    label: "Personal",
    shortLabel: "Personal",
    description:
      "Track your own grad school applications and job search side by side in a single workspace.",
    subtitle: "Two-track career CRM",
    tracks: {
      academia: true,
      industry: true,
    },
    isMultiClient: false,
    showCommunity: true,
    defaultTrack: "all",
    terms: {
      clientSingular: "Workspace",
      clientPlural: "Workspaces",
      workspaceLabel: "Workspace",
    },
    navLabels: {
      home: "Today",
      notes: "Notes & Log",
      contacts: "Contacts",
      documents: "Documents",
    },
    defaultContactScope: "all",
  },
  admissions_counselor: {
    id: "admissions_counselor",
    label: "Admissions Counselor",
    shortLabel: "Admissions",
    description:
      "Academia-only view built to monitor multiple students at once — programs, deadlines, LORs, tests, and decisions.",
    subtitle: "Admissions counseling",
    tracks: {
      academia: true,
      industry: false,
    },
    isMultiClient: true,
    showCommunity: true,
    defaultTrack: "academia",
    terms: {
      clientSingular: "Student",
      clientPlural: "Students",
      workspaceLabel: "Student",
    },
    navLabels: {
      home: "Students",
      notes: "Notes & Log",
      contacts: "Contacts",
      documents: "Documents",
    },
    defaultContactScope: "academia",
  },
  job_agent: {
    id: "job_agent",
    label: "Job Agent",
    shortLabel: "Job Agent",
    description:
      "Industry-only view focused on job & internship pipelines, discovery, interviews, and candidate tracking.",
    subtitle: "Job placement & recruiting",
    tracks: {
      academia: false,
      industry: true,
    },
    isMultiClient: true,
    showCommunity: false,
    defaultTrack: "industry",
    terms: {
      clientSingular: "Candidate",
      clientPlural: "Candidates",
      workspaceLabel: "Candidate",
    },
    navLabels: {
      home: "Candidates",
      notes: "Notes & Log",
      contacts: "Contacts",
      documents: "Documents",
    },
    defaultContactScope: "industry",
  },
  career_counselor: {
    id: "career_counselor",
    label: "Career Counselor",
    shortLabel: "Career Counselor",
    description:
      "Full view across both grad school admissions and job searches while managing multiple clients at once.",
    subtitle: "Grad school & job advising",
    tracks: {
      academia: true,
      industry: true,
    },
    isMultiClient: true,
    showCommunity: true,
    defaultTrack: "all",
    terms: {
      clientSingular: "Client",
      clientPlural: "Clients",
      workspaceLabel: "Client",
    },
    navLabels: {
      home: "Clients",
      notes: "Notes & Log",
      contacts: "Contacts",
      documents: "Documents",
    },
    defaultContactScope: "all",
  },
};

export function getUseCaseConfig(
  useCase?: string | null,
  enabledTracks?: EnabledTracks | null
): UseCaseConfig {
  if (
    useCase === "admissions_counselor" ||
    useCase === "job_agent" ||
    useCase === "career_counselor"
  ) {
    return USE_CASE_CONFIGS[useCase];
  }

  const base = USE_CASE_CONFIGS.personal;
  if (enabledTracks === "academia") {
    return {
      ...base,
      subtitle: "Grad admissions CRM",
      tracks: { academia: true, industry: false },
      showCommunity: true,
      defaultTrack: "academia",
      defaultContactScope: "academia",
    };
  }
  if (enabledTracks === "industry") {
    return {
      ...base,
      subtitle: "Job search CRM",
      tracks: { academia: false, industry: true },
      showCommunity: false,
      defaultTrack: "industry",
      defaultContactScope: "industry",
    };
  }
  return base;
}

/**
 * Checks whether a given pathname is allowed under the user's current use case.
 * Returns null if allowed, or the blocked track name if restricted.
 */
export function getBlockedTrackForPath(
  pathname: string,
  config: UseCaseConfig
): TrackKey | null {
  if (
    !config.tracks.industry &&
    (pathname === "/industry" || pathname.startsWith("/industry/"))
  ) {
    return "industry";
  }
  if (
    !config.tracks.academia &&
    (pathname === "/academia" || pathname.startsWith("/academia/"))
  ) {
    return "academia";
  }
  return null;
}

export const ACADEMIA_CONTACT_ROLES = new Set([
  "professor_pi",
  "recommender",
  "alumnus",
  "other",
]);

export const INDUSTRY_CONTACT_ROLES = new Set([
  "recruiter",
  "hr_contact",
  "alumnus",
  "other",
]);

export type AdvisorType =
  | "admissions_counselor"
  | "job_agent"
  | "career_counselor"
  | "collaborator";

export const ADVISOR_TYPE_LABELS: Record<AdvisorType, string> = {
  admissions_counselor: "Admissions Counselor",
  job_agent: "Job Agent",
  career_counselor: "Career Counselor",
  collaborator: "Collaborator",
};

/**
 * Resolves a student/candidate/client's display name for advisor views,
 * preferring their real name over auto-generated "<name>'s Launchpad" labels.
 */
export function getPersonDisplayLabel(ws: {
  name: string;
  owner_display_name?: string;
  owner_email?: string;
}): string {
  const fromServer = ws.owner_display_name?.trim();
  if (fromServer) return fromServer;

  const stripped = ws.name
    .replace(/'s\s+Launchpad$/i, "")
    .replace(/'\s+Launchpad$/i, "")
    .trim();
  if (stripped) return stripped;

  return ws.owner_email?.split("@")[0] || ws.name;
}

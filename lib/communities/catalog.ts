import fs from "node:fs";
import path from "node:path";
import { normalizeTextKey, resolveCanonicalDiscipline } from "./dedup";
import { getSourceCitation, SHEET_SOURCES } from "./sources";
import type {
  CommunityBundle,
  CommunityDirectoryEntry,
  CommunityInstitution,
  CommunityMeta,
  CommunityProgram,
} from "./types";

let cachedBioBundle: CommunityBundle | null = null;

function loadBioscienceBundle(): CommunityBundle {
  if (cachedBioBundle) return cachedBioBundle;
  const seedPath = path.join(
    process.cwd(),
    "lib",
    "communities",
    "seeds",
    "bioscience-phd-2027-2028.json"
  );
  const raw = fs.readFileSync(seedPath, "utf-8");
  const parsed = JSON.parse(raw) as CommunityBundle;
  const bioSource = SHEET_SOURCES.find((s) => s.id === "bioscience-phd-2027-2028");
  const bioCitations = bioSource
    ? [getSourceCitation(bioSource, parsed.cycle.lastSyncedAt)]
    : [];
  parsed.community = {
    ...parsed.community,
    level: "graduate",
    category: "Life Sciences & Biosciences",
    categorySlug: "life-sciences",
    degreeGroup: "phd",
    degreeLevel: "PhD",
    sources: bioCitations,
  };
  cachedBioBundle = parsed;
  return cachedBioBundle;
}

/**
 * Returns only real, existing trackers (no uncreated templates).
 */
export function listCommunities(): CommunityDirectoryEntry[] {
  const bio = loadBioscienceBundle();
  const verifiedInterviewsCount = bio.programs.filter(
    (p) => p.interviewsOut && p.interviewVerified
  ).length;
  return [
    {
      community: bio.community,
      activeCycleLabel: bio.cycle.label,
      kpis: bio.cycle.kpis,
      verifiedInterviewsCount,
      lastSyncedAt: bio.cycle.lastSyncedAt,
      topCategories: bio.cycle.categoryTree.map((c) => ({
        slug: c.slug,
        name: c.name,
        count: c.count,
      })),
      latestReports: bio.recentReports.slice(0, 12),
      sources: bio.community.sources ?? [],
    },
  ];
}

export function listCanonicalCommunities() {
  return listCommunities().map((e) => ({
    slug: e.community.slug,
    name: e.community.name,
    level: e.community.level,
    categorySlug: e.community.categorySlug,
    degreeGroup: e.community.degreeGroup,
    activeCycle: e.community.activeCycle,
    isLive: true,
  }));
}

/**
 * Resolves either the canonical slug ("bioscience-phd") OR any equivalent alias
 * ("biophd", "biology-phd", "life-sciences") to the real tracker.
 */
export function getCommunityMeta(slugOrAlias: string): CommunityMeta | null {
  const bio = loadBioscienceBundle().community;
  if (slugOrAlias === bio.slug) return bio;
  const norm = normalizeTextKey(slugOrAlias);
  if (!norm) return null;

  // Guard level/degree mismatches so UG or Master's slugs never land on a PhD board.
  const tokens = new Set(norm.split(" "));
  const isUgQuery = [
    "ug",
    "undergrad",
    "undergraduate",
    "reu",
    "reus",
    "internship",
    "internships",
    "bachelor",
    "bachelors",
    "transfer",
  ].some((t) => tokens.has(t));
  const isMastersQuery = ["ms", "msc", "meng", "master", "masters"].some((t) =>
    tokens.has(t)
  );
  if (isUgQuery || isMastersQuery) return null;

  if (norm === "biophd" || norm === "bioscience phd" || norm === "biology phd") {
    return bio;
  }
  const resolved = resolveCanonicalDiscipline(slugOrAlias);
  if (resolved?.slug === bio.categorySlug) return bio;
  return null;
}

export function getCommunityBundle(
  slug: string,
  cycle: string
): CommunityBundle | null {
  if (slug === "bioscience-phd" && cycle === "2027-2028") {
    return loadBioscienceBundle();
  }
  return null;
}

export function getProgramDetailData(
  slug: string,
  cycle: string,
  programSlug: string
): {
  bundle: CommunityBundle;
  program: CommunityProgram;
  institution: CommunityInstitution | null;
  siblings: CommunityProgram[];
  matchingReports: CommunityBundle["recentReports"];
  matchingUpdates: CommunityBundle["programUpdates"];
  matchingStats: CommunityBundle["applicantStats"];
} | null {
  const bundle = getCommunityBundle(slug, cycle);
  if (!bundle) return null;
  const program = bundle.programs.find((p) => p.slug === programSlug);
  if (!program) return null;

  const institution =
    bundle.institutions.find((i) => i.slug === program.institutionSlug) ?? null;
  const siblings = bundle.programs.filter(
    (p) =>
      p.institutionSlug === program.institutionSlug && p.slug !== program.slug
  );

  const instTerms = [
    program.institutionName.toLowerCase(),
    ...(institution?.aliases ?? []),
  ];
  const matchesSchool = (candidate: string) => {
    const low = candidate.toLowerCase();
    return instTerms.some(
      (term) =>
        term.length >= 3 &&
        (low.includes(term) || term.includes(low.replace(/[^a-z0-9 ]/g, "").trim()))
    );
  };

  return {
    bundle,
    program,
    institution,
    siblings,
    matchingReports: bundle.recentReports.filter((r) => matchesSchool(r.university)),
    matchingUpdates: bundle.programUpdates.filter((u) => matchesSchool(u.university)),
    matchingStats: bundle.applicantStats.filter((s) => matchesSchool(s.university)),
  };
}

export function getInstitutionDetailData(
  slug: string,
  cycle: string,
  institutionSlug: string
): {
  bundle: CommunityBundle;
  institution: CommunityInstitution;
  programs: CommunityProgram[];
  matchingReports: CommunityBundle["recentReports"];
  matchingUpdates: CommunityBundle["programUpdates"];
} | null {
  const bundle = getCommunityBundle(slug, cycle);
  if (!bundle) return null;
  const institution = bundle.institutions.find((i) => i.slug === institutionSlug);
  if (!institution) return null;
  const programs = bundle.programs.filter(
    (p) => p.institutionSlug === institution.slug
  );

  const instTerms = [institution.name.toLowerCase(), ...institution.aliases];
  const matchesSchool = (candidate: string) => {
    const low = candidate.toLowerCase();
    return instTerms.some((term) => term.length >= 3 && low.includes(term));
  };

  return {
    bundle,
    institution,
    programs,
    matchingReports: bundle.recentReports.filter((r) => matchesSchool(r.university)),
    matchingUpdates: bundle.programUpdates.filter((u) => matchesSchool(u.university)),
  };
}

/**
 * Re-exports the exact shared canonicalization & duplicate-detection engine
 * used by the Convex backend (`convex/communityCanonical.ts`) so client checks,
 * tests, and server mutations never drift.
 */
export {
  buildCanonicalKey,
  buildCanonicalProgramKey,
  DEFAULT_DISCIPLINE_GROUPS,
  DEGREE_GROUPS_BY_LEVEL,
  DISCIPLINE_OPTIONS,
  findDuplicateCommunities,
  jaccardSimilarity,
  normalizeCycle,
  normalizeTextKey,
  resolveCanonicalDiscipline,
  slugifyCanonical,
  tokenizePurpose,
  type AliasEntry,
  type AliasKind,
  type CanonicalCommunitySummary,
  type CommunityLevel,
  type DuplicateMatch,
} from "../../convex/communityCanonical";

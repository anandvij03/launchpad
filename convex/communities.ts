import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { requireAuthenticatedIdentity } from "./authHelpers";
import {
  buildCsvExportUrl,
  evaluateSnapshotAnomalies,
  parseAndRouteSheetCsv,
  projectProgramFromObservations,
  SHEET_SOURCES,
  sourceDocToEntry,
  sourceEntryToDocFields,
  SYNC_PARSER_VERSION,
  type PersistedSourceConfigDoc,
} from "../lib/communities/sources";
import {
  buildCanonicalKey,
  buildCanonicalProgramKey,
  DEGREE_GROUPS_BY_LEVEL,
  findDuplicateCommunities,
  normalizeCycleStrict,
  normalizeIdentitySlug,
  normalizeTextKey,
  resolveCampusGeography,
  resolveCanonicalDiscipline,
  resolveCanonicalInstitution,
  slugifyCanonical,
  type AliasEntry,
  type CanonicalCommunitySummary,
} from "./communityCanonical";

const ALLOWED_MODULES = new Set([
  "programs",
  "categories",
  "timeline",
  "reports",
  "updates",
  "stats",
  "polls",
]);
const LEASE_DURATION_MS = 10 * 60 * 1000;
const MAX_FETCH_BYTES = 5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20_000;
const MAX_BOARDS_PER_USER = 3;
const MAX_REPORTS_PER_HOUR = 10;
const ABSENCE_THRESHOLD = 2; // 2 consecutive healthy daily checks before marking absent
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertWritesEnabled() {
  if (process.env.COMMUNITY_WRITES_ENABLED !== "true") {
    throw new Error("Community writes are currently disabled.");
  }
}

function isCurator(userId: string): boolean {
  const raw = process.env.COMMUNITY_CURATOR_USER_IDS ?? "";
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return ids.includes(userId);
}

function isValidIsoCalendarDate(raw: string): boolean {
  if (!ISO_DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

async function getGlobalAliasRevision(ctx: QueryCtx | MutationCtx): Promise<number> {
  const meta = await ctx.db
    .query("community_meta")
    .withIndex("by_key", (q) => q.eq("key", "global"))
    .first();
  return meta?.global_alias_revision ?? 0;
}

async function bumpGlobalAliasRevision(ctx: MutationCtx): Promise<number> {
  const now = Date.now();
  const meta = await ctx.db
    .query("community_meta")
    .withIndex("by_key", (q) => q.eq("key", "global"))
    .first();
  if (!meta) {
    await ctx.db.insert("community_meta", {
      key: "global",
      global_alias_revision: 1,
      updated_at: now,
    });
    return 1;
  }
  const next = meta.global_alias_revision + 1;
  await ctx.db.patch(meta._id, { global_alias_revision: next, updated_at: now });
  return next;
}

/** Strictly loads ONLY active global aliases — tracker-scoped aliases NEVER leak globally. */
async function loadGlobalAliases(ctx: QueryCtx | MutationCtx): Promise<AliasEntry[]> {
  const [disciplines, programs, institutions] = await Promise.all([
    ctx.db
      .query("community_aliases")
      .withIndex("by_scope_kind_alias", (q) => q.eq("scope", "global").eq("kind", "discipline"))
      .collect(),
    ctx.db
      .query("community_aliases")
      .withIndex("by_scope_kind_alias", (q) => q.eq("scope", "global").eq("kind", "program"))
      .collect(),
    ctx.db
      .query("community_aliases")
      .withIndex("by_scope_kind_alias", (q) => q.eq("scope", "global").eq("kind", "institution"))
      .collect(),
  ]);
  return [...disciplines, ...programs, ...institutions]
    .filter((r) => r.status === "active")
    .map((r) => ({
      aliasNormalized: r.alias_normalized,
      canonicalSlug: r.canonical_slug,
      canonicalLabel: r.canonical_label,
      kind: r.kind,
      scope: "global" as const,
      status: r.status,
    }));
}

/** Loads active global aliases plus aliases scoped strictly to ONE tracker. */
async function loadAliasesForTracker(
  ctx: QueryCtx | MutationCtx,
  trackerId: Id<"community_trackers">
): Promise<AliasEntry[]> {
  const [globalAliases, localRows] = await Promise.all([
    loadGlobalAliases(ctx),
    ctx.db
      .query("community_aliases")
      .withIndex("by_tracker", (q) => q.eq("tracker_id", trackerId))
      .collect(),
  ]);
  const localActive = localRows
    .filter((r) => r.scope === "tracker" && r.status === "active")
    .map((r) => ({
      aliasNormalized: r.alias_normalized,
      canonicalSlug: r.canonical_slug,
      canonicalLabel: r.canonical_label,
      kind: r.kind,
      scope: "tracker" as const,
      status: r.status,
    }));
  return [...globalAliases, ...localActive];
}

async function loadTrackerSummaries(
  ctx: QueryCtx | MutationCtx
): Promise<CanonicalCommunitySummary[]> {
  const rows = await ctx.db
    .query("community_trackers")
    .take(500);
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    level: r.level,
    categorySlug: r.discipline_slug,
    degreeGroup: r.degree_group,
    activeCycle: r.cycle,
    isLive: r.status === "active",
  }));
}

async function requireTrackerModerator(
  ctx: QueryCtx | MutationCtx,
  trackerId: Id<"community_trackers">
) {
  const user = await requireAuthenticatedIdentity(ctx);
  const tracker = await ctx.db.get(trackerId);
  if (!tracker) throw new Error("Board not found.");
  if (tracker.owner_kind === "user" && tracker.owner_user_id === user.subject) {
    return { user, tracker, role: "owner" as const };
  }
  if (isCurator(user.subject)) {
    return { user, tracker, role: "owner" as const };
  }
  const member = await ctx.db
    .query("community_members")
    .withIndex("by_tracker_user", (q) =>
      q.eq("tracker_id", trackerId).eq("user_id", user.subject)
    )
    .first();
  if (!member || member.status !== "active") {
    throw new Error("Forbidden: moderator or owner role required.");
  }
  return { user, tracker, role: member.role };
}

function projectPublicTracker(r: Doc<"community_trackers">) {
  return {
    _id: r._id,
    slug: r.slug,
    canonicalKey: r.canonical_key,
    name: r.name,
    shortName: r.short_name,
    level: r.level,
    disciplineSlug: r.discipline_slug,
    disciplineLabel: r.discipline_label,
    degreeGroup: r.degree_group,
    degreeLabel: r.degree_label,
    cycle: r.cycle,
    description: r.description,
    programCount: r.program_count,
    institutionCount: r.institution_count,
    interviewsOutCount: r.interviews_out_count,
    verifiedCount: r.verified_count,
    sharePath: `/communities/${r.slug}/${r.cycle}`,
    updatedAt: r.updated_at,
  };
}

/** O(1) incremental institution membership counter per board. */
async function adjustInstitutionMembership(
  ctx: MutationCtx,
  trackerId: Id<"community_trackers">,
  institutionSlug: string,
  delta: 1 | -1
): Promise<number> {
  const existing = await ctx.db
    .query("community_board_institutions")
    .withIndex("by_tracker_institution", (q) =>
      q.eq("tracker_id", trackerId).eq("institution_slug", institutionSlug)
    )
    .first();
  if (!existing) {
    if (delta === 1) {
      await ctx.db.insert("community_board_institutions", {
        tracker_id: trackerId,
        institution_slug: institutionSlug,
        program_count: 1,
      });
      return 1;
    }
    return 0;
  }
  const next = Math.max(0, existing.program_count + delta);
  await ctx.db.patch(existing._id, { program_count: next });
  if (existing.program_count === 0 && next > 0) return 1;
  if (existing.program_count > 0 && next === 0) return -1;
  return 0;
}

/**
 * Recomputes a single program's public fields and citations from ALL current
 * accepted observations + per-field moderator confirmations, updating board counters
 * incrementally in the same transaction (O(1) per program).
 */
async function recomputeProgramProjection(
  ctx: MutationCtx,
  programId: Id<"community_programs">,
  now: number
) {
  const program = await ctx.db.get(programId);
  if (!program) return;
  const tracker = await ctx.db.get(program.tracker_id);
  if (!tracker) return;

  const observations = await ctx.db
    .query("community_source_observations")
    .withIndex("by_program_source", (q) => q.eq("program_id", programId))
    .collect();

  const acceptedObs = observations.filter((o) => o.is_accepted_snapshot);
  const mc = program.mod_confirmed_fields;

  const proj = projectProgramFromObservations(
    acceptedObs.map((o) => ({
      sourceId: o.source_id,
      interviewsOut: o.interviews_out,
      interviewVerified: o.interview_verified,
      firstInviteDate: o.first_invite_date,
      latestInviteDate: o.latest_invite_date,
      inviteDates: o.invite_dates,
      interviewDatesText: o.interview_dates_text,
      interviewFormat: o.interview_format,
      interviewRound: o.interview_round,
      citizenship: o.citizenship,
      contactMethod: o.contact_method,
      interviewExcerpt: o.interview_excerpt,
      active: o.observation_status === "active",
    })),
    mc
      ? {
          verified: mc.verified,
          inviteDate: mc.invite_date,
          format: mc.format,
          round: mc.round,
          datesText: mc.dates_text,
        }
      : undefined
  );

  // Derive citations from all observations linked to this program, retaining historical origins
  const citationMap = new Map<
    string,
    {
      source_id: string;
      source_title: string;
      source_url: string;
      source_tab?: string;
      sheet_id?: string;
      cycle: string;
      last_synced_at?: string;
      active: boolean;
    }
  >();
  for (const o of observations) {
    const prev = citationMap.get(o.source_id);
    const isActive = o.is_accepted_snapshot && o.observation_status === "active";
    const syncedIso = new Date(o.observed_at).toISOString().slice(0, 10);
    if (!prev || isActive || o.observed_at >= (prev.last_synced_at ? Date.parse(prev.last_synced_at) : 0)) {
      citationMap.set(o.source_id, {
        source_id: o.source_id,
        source_title: o.source_title,
        source_url: o.source_url,
        source_tab: o.source_tab,
        sheet_id: o.sheet_id,
        cycle: o.cycle,
        last_synced_at: syncedIso,
        active: Boolean(prev?.active || isActive),
      });
    }
  }

  const wasOut = program.interviews_out;
  const wasVerified = program.interviews_out && program.interview_verified;
  const nowOut = proj.interviewsOut;
  const nowVerified = proj.interviewsOut && proj.interviewVerified;

  await ctx.db.patch(programId, {
    interviews_out: nowOut,
    interview_verified: nowVerified,
    first_invite_date: proj.firstInviteDate,
    latest_invite_date: proj.latestInviteDate,
    interview_invite_date: proj.latestInviteDate,
    interview_dates_text: proj.interviewDatesText,
    interview_format: proj.interviewFormat,
    conflicting_formats: proj.conflictingFormats,
    interview_round: proj.interviewRound,
    conflicting_rounds: proj.conflictingRounds,
    citizenship: proj.citizenship,
    contact_method: proj.contactMethod,
    interview_excerpt: proj.interviewExcerpt,
    source_citations: [...citationMap.values()].sort((a, b) =>
      a.source_title.localeCompare(b.source_title)
    ),
    updated_at: now,
  });

  const deltaOut = Number(nowOut) - Number(wasOut);
  const deltaVerified = Number(nowVerified) - Number(wasVerified);
  if (deltaOut !== 0 || deltaVerified !== 0) {
    await ctx.db.patch(tracker._id, {
      interviews_out_count: Math.max(0, tracker.interviews_out_count + deltaOut),
      verified_count: Math.max(0, tracker.verified_count + deltaVerified),
      counts_revision: tracker.counts_revision + 1,
      updated_at: now,
    });
  }
}

async function upsertBoardCitation(
  ctx: MutationCtx,
  trackerId: Id<"community_trackers">,
  src: {
    source_id: string;
    title: string;
    url: string;
    tab_name?: string;
    sheet_id: string;
    cycle: string;
  },
  activeCount: number,
  now: number
) {
  const existing = await ctx.db
    .query("community_board_citations")
    .withIndex("by_tracker_source", (q) =>
      q.eq("tracker_id", trackerId).eq("source_id", src.source_id)
    )
    .first();
  if (!existing) {
    await ctx.db.insert("community_board_citations", {
      tracker_id: trackerId,
      source_id: src.source_id,
      source_title: src.title,
      source_url: src.url,
      source_tab: src.tab_name,
      sheet_id: src.sheet_id,
      cycle: src.cycle,
      active_observation_count: activeCount,
      is_active: activeCount > 0,
      first_seen_at: now,
      last_synced_at: now,
    });
    return;
  }
  await ctx.db.patch(existing._id, {
    source_title: src.title,
    source_url: src.url,
    source_tab: src.tab_name,
    active_observation_count: activeCount,
    is_active: activeCount > 0,
    last_synced_at: now,
  });
}

// ---------------------------------------------------------------------------
// Public Read Queries (bounded / paginated)
// ---------------------------------------------------------------------------

export const listTrackers = query({
  args: {
    level: v.optional(v.union(v.literal("graduate"), v.literal("undergraduate"))),
    status: v.optional(v.union(v.literal("active"), v.literal("archived"))),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const status = args.status ?? "active";
    const cap = Math.min(Math.max(args.limit ?? 50, 1), 100);
    const rows = args.level
      ? await ctx.db
          .query("community_trackers")
          .withIndex("by_level_status", (q) =>
            q.eq("level", args.level!).eq("status", status)
          )
          .take(cap)
      : await ctx.db.query("community_trackers").take(cap);
    return rows.filter((r) => r.status === status).map(projectPublicTracker);
  },
});

/** Resolves exact canonical slug or explicit tracker `share_aliases` (never ambiguous discipline names). */
export const getTrackerBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const slug = slugifyCanonical(args.slug);
    const direct = await ctx.db
      .query("community_trackers")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();
    if (direct) return projectPublicTracker(direct);
    return null;
  },
});

export const listSources = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("community_sources").take(100);
    return rows.map((r) => ({
      sourceId: r.source_id,
      title: r.title,
      sheetId: r.sheet_id,
      url: r.url,
      gid: r.gid,
      tabName: r.tab_name,
      level: r.fixed_level ?? r.default_level,
      cycle: r.cycle,
      kind: r.kind,
      enabled: r.enabled,
      syncStatus: r.sync_status,
      lastSyncedAt: r.last_synced_at,
      lastAttemptedAt: r.last_attempted_at,
      lastRawRowCount: r.last_raw_row_count,
      lastRejectedRowCount: r.last_rejected_row_count,
      lastUniqueKeyCount: r.last_unique_key_count,
      lastDedupedCount: r.last_deduped_count,
      lastError: r.last_error,
    }));
  },
});

export const listBoardCitations = query({
  args: { trackerId: v.id("community_trackers") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("community_board_citations")
      .withIndex("by_tracker", (q) => q.eq("tracker_id", args.trackerId))
      .take(50);
  },
});

export const listAliases = query({
  args: {
    scope: v.optional(v.union(v.literal("global"), v.literal("tracker"))),
    trackerId: v.optional(v.id("community_trackers")),
    kind: v.optional(
      v.union(v.literal("discipline"), v.literal("program"), v.literal("institution"))
    ),
  },
  handler: async (ctx, args) => {
    if (args.scope === "tracker" && args.trackerId) {
      const rows = await ctx.db
        .query("community_aliases")
        .withIndex("by_tracker", (q) => q.eq("tracker_id", args.trackerId))
        .take(200);
      return rows
        .filter((r) => r.status === "active" && (!args.kind || r.kind === args.kind))
        .map((r) => ({
          _id: r._id,
          scope: r.scope,
          aliasNormalized: r.alias_normalized,
          canonicalSlug: r.canonical_slug,
          canonicalLabel: r.canonical_label,
          kind: r.kind,
        }));
    }
    const globals = await loadGlobalAliases(ctx);
    return globals.filter((g) => !args.kind || g.kind === args.kind);
  },
});

export const checkDuplicateTracker = query({
  args: {
    name: v.string(),
    level: v.union(v.literal("graduate"), v.literal("undergraduate")),
    disciplineSlug: v.string(),
    degreeGroup: v.string(),
    cycle: v.string(),
  },
  handler: async (ctx, args) => {
    const [aliases, trackers] = await Promise.all([
      loadGlobalAliases(ctx),
      loadTrackerSummaries(ctx),
    ]);
    const strictCycle = normalizeCycleStrict(args.cycle);
    const resolvedDiscipline = resolveCanonicalDiscipline(args.name, aliases);
    const matches = strictCycle
      ? findDuplicateCommunities(
          {
            name: args.name,
            level: args.level,
            categorySlug: args.disciplineSlug,
            degreeGroup: args.degreeGroup,
            cycle: strictCycle,
          },
          trackers,
          aliases
        )
      : [];
    return {
      canonicalKey: strictCycle
        ? buildCanonicalKey({
            level: args.level,
            categorySlug: resolvedDiscipline?.slug ?? args.disciplineSlug,
            degreeGroup: args.degreeGroup,
            cycle: strictCycle,
          })
        : null,
      resolvedDiscipline,
      matches,
    };
  },
});

export const checkDuplicateProgram = query({
  args: {
    trackerId: v.id("community_trackers"),
    institutionName: v.string(),
    programName: v.string(),
  },
  handler: async (ctx, args) => {
    const aliases = await loadAliasesForTracker(ctx, args.trackerId);
    const key = buildCanonicalProgramKey(
      args.institutionName,
      args.programName,
      aliases
    );
    const existing = await ctx.db
      .query("community_programs")
      .withIndex("by_tracker_program_key", (q) =>
        q.eq("tracker_id", args.trackerId).eq("program_canonical_key", key)
      )
      .first();
    return {
      programCanonicalKey: key,
      duplicate: existing
        ? {
            _id: existing._id,
            slug: existing.slug,
            institutionName: existing.institution_name,
            programName: existing.program_name,
          }
        : null,
    };
  },
});

export const listPendingReports = query({
  args: {
    trackerId: v.id("community_trackers"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireTrackerModerator(ctx, args.trackerId);
    const page = await ctx.db
      .query("community_reports")
      .withIndex("by_tracker_status", (q) =>
        q.eq("tracker_id", args.trackerId).eq("status", "pending")
      )
      .paginate(args.paginationOpts);

    const enriched = await Promise.all(
      page.page.map(async (r) => {
        const program = await ctx.db.get(r.program_id);
        return {
          _id: r._id,
          programId: r.program_id,
          institutionName: program?.institution_name ?? "Unknown",
          programName: program?.program_name ?? "Unknown",
          reportType: r.report_type,
          citizenship: r.citizenship,
          interviewFormat: r.interview_format,
          interviewRound: r.interview_round,
          interviewDatesText: r.interview_dates_text,
          receiptDate: r.receipt_date,
          notes: r.notes,
          hasProof: Boolean(r.proof_storage_id),
          createdAt: r.created_at,
        };
      })
    );
    return { ...page, page: enriched };
  },
});

/** Public paginated program list for a live imported/created board. */
export const listProgramsByTracker = query({
  args: {
    trackerId: v.id("community_trackers"),
    interviewsOnly: v.optional(v.boolean()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const q = args.interviewsOnly
      ? ctx.db
          .query("community_programs")
          .withIndex("by_tracker_interviews", (idx) =>
            idx.eq("tracker_id", args.trackerId).eq("interviews_out", true)
          )
      : ctx.db
          .query("community_programs")
          .withIndex("by_tracker", (idx) => idx.eq("tracker_id", args.trackerId));

    const page = await q.paginate(args.paginationOpts);
    return {
      ...page,
      page: page.page.map((p) => ({
        _id: p._id,
        slug: p.slug,
        institutionName: p.institution_name,
        institutionSlug: p.institution_slug,
        programName: p.program_name,
        countryCode: p.country_code,
        country: p.country,
        region: p.region,
        degreeLevel: p.degree_level,
        broadCategory: p.broad_category,
        subCategory: p.sub_category,
        interviewsOut: p.interviews_out,
        interviewVerified: p.interview_verified,
        firstInviteDate: p.first_invite_date,
        latestInviteDate: p.latest_invite_date,
        citizenship: p.citizenship,
        interviewFormat: p.interview_format,
        conflictingFormats: p.conflicting_formats,
        interviewRound: p.interview_round,
        conflictingRounds: p.conflicting_rounds,
        interviewDatesText: p.interview_dates_text,
        contactMethod: p.contact_method,
        interviewExcerpt: p.interview_excerpt,
        sources: p.source_citations,
        updatedAt: p.updated_at,
      })),
    };
  },
});

/** Public O(1) lookup for a single program inside a live board. */
export const getProgramBySlug = query({
  args: {
    trackerId: v.id("community_trackers"),
    programSlug: v.string(),
  },
  handler: async (ctx, args) => {
    const p = await ctx.db
      .query("community_programs")
      .withIndex("by_tracker_slug", (idx) =>
        idx.eq("tracker_id", args.trackerId).eq("slug", args.programSlug)
      )
      .first();
    if (!p) return null;
    return {
      _id: p._id,
      slug: p.slug,
      institutionName: p.institution_name,
      institutionSlug: p.institution_slug,
      programName: p.program_name,
      countryCode: p.country_code,
      country: p.country,
      region: p.region,
      degreeLevel: p.degree_level,
      broadCategory: p.broad_category,
      subCategory: p.sub_category,
      interviewsOut: p.interviews_out,
      interviewVerified: p.interview_verified,
      firstInviteDate: p.first_invite_date,
      latestInviteDate: p.latest_invite_date,
      citizenship: p.citizenship,
      interviewFormat: p.interview_format,
      conflictingFormats: p.conflicting_formats,
      interviewRound: p.interview_round,
      conflictingRounds: p.conflicting_rounds,
      interviewDatesText: p.interview_dates_text,
      contactMethod: p.contact_method,
      interviewExcerpt: p.interview_excerpt,
      sources: p.source_citations,
      updatedAt: p.updated_at,
    };
  },
});

/** Non-throwing moderator access check for UI gating. */
export const getModeratorAccess = query({
  args: { trackerId: v.id("community_trackers") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return { canModerate: false, role: null };
    if (isCurator(identity.subject)) {
      return { canModerate: true, role: "curator" as const };
    }
    const tracker = await ctx.db.get(args.trackerId);
    if (!tracker) return { canModerate: false, role: null };
    if (tracker.owner_kind === "user" && tracker.owner_user_id === identity.subject) {
      return { canModerate: true, role: "owner" as const };
    }
    const member = await ctx.db
      .query("community_members")
      .withIndex("by_tracker_user", (q) =>
        q.eq("tracker_id", args.trackerId).eq("user_id", identity.subject)
      )
      .first();
    if (member && member.status === "active") {
      return { canModerate: true, role: member.role };
    }
    return { canModerate: false, role: null };
  },
});

/** Public observability query returning recent sync runs for transparency. */
export const listRecentSourceRuns = query({
  args: { sourceId: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const src = await ctx.db
      .query("community_sources")
      .withIndex("by_source_id", (q) => q.eq("source_id", args.sourceId))
      .first();
    if (!src) return [];
    const cap = Math.min(Math.max(args.limit ?? 5, 1), 20);
    const runs = await ctx.db
      .query("community_source_runs")
      .withIndex("by_source_run", (q) => q.eq("source_doc_id", src._id))
      .order("desc")
      .take(cap);
    return runs.map((r) => ({
      runId: r.run_id,
      status: r.status,
      rawRowCount: r.raw_row_count,
      rejectedRowCount: r.rejected_row_count,
      routedRowCount: r.routed_row_count,
      uniqueKeyCount: r.unique_key_count,
      duplicateWithinSourceCount: r.duplicate_within_source_count,
      missingCount: r.missing_count,
      addedCount: r.added_count,
      boardMoveCount: r.board_move_count,
      anomalyReason: r.anomaly_reason,
      error: r.error,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
    }));
  },
});

// ---------------------------------------------------------------------------
// Public Write Mutations (server-side gated & strictly validated)
// ---------------------------------------------------------------------------

export const createTracker = mutation({
  args: {
    name: v.string(),
    shortName: v.optional(v.string()),
    level: v.union(v.literal("graduate"), v.literal("undergraduate")),
    disciplineSlug: v.string(),
    disciplineLabel: v.string(),
    degreeGroup: v.string(),
    degreeLabel: v.string(),
    cycle: v.string(),
    description: v.optional(v.string()),
    enabledModules: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    assertWritesEnabled();
    const user = await requireAuthenticatedIdentity(ctx);

    const trimmedName = args.name.trim();
    if (trimmedName.length < 3 || trimmedName.length > 100) {
      throw new Error("Board name must be between 3 and 100 characters.");
    }
    const normalizedCycle = normalizeCycleStrict(args.cycle);
    if (!normalizedCycle) {
      throw new Error("Cycle must match YYYY or YYYY-YYYY (consecutive years).");
    }
    const degreeSlug = normalizeIdentitySlug(args.degreeGroup);
    const allowedDegrees = DEGREE_GROUPS_BY_LEVEL[args.level].map((d) => d.slug);
    if (!allowedDegrees.includes(degreeSlug)) {
      throw new Error(`Invalid degree group "${args.degreeGroup}" for ${args.level}.`);
    }
    const validModules = [...new Set(args.enabledModules.filter((m) => ALLOWED_MODULES.has(m)))];
    if (!validModules.includes("programs")) validModules.unshift("programs");

    const ownedBoards = await ctx.db
      .query("community_trackers")
      .withIndex("by_owner", (q) => q.eq("owner_user_id", user.subject))
      .take(MAX_BOARDS_PER_USER + 1);
    if (ownedBoards.length >= MAX_BOARDS_PER_USER && !isCurator(user.subject)) {
      throw new Error(`Board creation limit reached (${MAX_BOARDS_PER_USER} per account).`);
    }

    const aliases = await loadGlobalAliases(ctx);
    const trackers = await loadTrackerSummaries(ctx);
    const resolvedFromName = resolveCanonicalDiscipline(trimmedName, aliases);
    const canonicalDisciplineSlug =
      resolvedFromName?.slug ?? normalizeIdentitySlug(args.disciplineSlug);
    const canonicalDisciplineLabel =
      resolvedFromName?.label ?? args.disciplineLabel.trim().slice(0, 80);

    const canonicalKey = buildCanonicalKey({
      level: args.level,
      categorySlug: canonicalDisciplineSlug,
      degreeGroup: degreeSlug,
      cycle: normalizedCycle,
    });

    const exactExisting = await ctx.db
      .query("community_trackers")
      .withIndex("by_canonical_key", (q) => q.eq("canonical_key", canonicalKey))
      .first();
    if (exactExisting) {
      return {
        created: false as const,
        reason: "exact_duplicate" as const,
        existingSlug: exactExisting.slug,
        existingCycle: exactExisting.cycle,
        existingName: exactExisting.name,
        sharePath: `/communities/${exactExisting.slug}/${exactExisting.cycle}`,
      };
    }

    const matches = findDuplicateCommunities(
      {
        name: trimmedName,
        level: args.level,
        categorySlug: canonicalDisciplineSlug,
        degreeGroup: degreeSlug,
        cycle: normalizedCycle,
      },
      trackers,
      aliases
    );
    const exactMatch = matches.find((m) => m.kind === "exact_purpose");
    if (exactMatch) {
      return {
        created: false as const,
        reason: "exact_duplicate" as const,
        existingSlug: exactMatch.community.slug,
        existingCycle: exactMatch.community.activeCycle,
        existingName: exactMatch.community.name,
        sharePath: `/communities/${exactMatch.community.slug}/${exactMatch.community.activeCycle}`,
      };
    }

    const now = Date.now();
    const baseSlug = slugifyCanonical(
      `${args.level === "undergraduate" ? "ug-" : ""}${canonicalDisciplineSlug}-${degreeSlug}`
    );
    let slug = baseSlug;
    let suffix = 2;
    while (
      await ctx.db
        .query("community_trackers")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .first()
    ) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const trackerId = await ctx.db.insert("community_trackers", {
      slug,
      canonical_key: canonicalKey,
      name: trimmedName,
      short_name: (args.shortName ?? trimmedName).trim().slice(0, 32),
      level: args.level,
      discipline_slug: canonicalDisciplineSlug,
      discipline_label: canonicalDisciplineLabel,
      degree_group: degreeSlug,
      degree_label: args.degreeLabel.trim().slice(0, 40),
      cycle: normalizedCycle,
      description: (args.description ?? "").trim().slice(0, 400),
      enabled_modules: validModules,
      status: "active",
      owner_kind: "user",
      owner_user_id: user.subject,
      program_count: 0,
      institution_count: 0,
      interviews_out_count: 0,
      verified_count: 0,
      counts_revision: 0,
      created_at: now,
      updated_at: now,
    });

    await ctx.db.insert("community_members", {
      tracker_id: trackerId,
      user_id: user.subject,
      role: "owner",
      status: "active",
      created_at: now,
    });

    return {
      created: true as const,
      trackerId,
      slug,
      cycle: normalizedCycle,
      canonicalKey,
      sharePath: `/communities/${slug}/${normalizedCycle}`,
    };
  },
});

/** Scoped alias creation: global aliases require curator role; local aliases stay inside trackerId. */
export const addAlias = mutation({
  args: {
    scope: v.union(v.literal("global"), v.literal("tracker")),
    trackerId: v.optional(v.id("community_trackers")),
    alias: v.string(),
    canonicalSlug: v.string(),
    canonicalLabel: v.string(),
    kind: v.union(v.literal("discipline"), v.literal("program"), v.literal("institution")),
  },
  handler: async (ctx, args) => {
    assertWritesEnabled();
    const user = await requireAuthenticatedIdentity(ctx);

    const aliasNormalized = normalizeTextKey(args.alias);
    if (!aliasNormalized || aliasNormalized.length > 100) {
      throw new Error("Alias must be 1-100 characters after normalization.");
    }
    const canonicalSlug = normalizeIdentitySlug(args.canonicalSlug);
    if (!canonicalSlug) throw new Error("Canonical target slug cannot be empty.");

    const now = Date.now();
    if (args.scope === "global") {
      if (!isCurator(user.subject)) {
        throw new Error("Forbidden: curator role required for global routing aliases.");
      }
      const existing = await ctx.db
        .query("community_aliases")
        .withIndex("by_scope_kind_alias", (q) =>
          q
            .eq("scope", "global")
            .eq("kind", args.kind)
            .eq("alias_normalized", aliasNormalized)
        )
        .first();
      if (existing && existing.status === "active") {
        if (existing.canonical_slug !== canonicalSlug) {
          throw new Error(
            `Alias conflict: "${aliasNormalized}" already maps to "${existing.canonical_slug}".`
          );
        }
        return { created: false as const, existingId: existing._id };
      }
      const revision = await bumpGlobalAliasRevision(ctx);
      const id = await ctx.db.insert("community_aliases", {
        scope: "global",
        kind: args.kind,
        alias_normalized: aliasNormalized,
        canonical_slug: canonicalSlug,
        canonical_label: args.canonicalLabel.trim().slice(0, 100),
        status: "active",
        revision,
        created_by: user.subject,
        approved_by: user.subject,
        created_at: now,
        updated_at: now,
      });
      return { created: true as const, id, revision };
    }

    if (!args.trackerId) {
      throw new Error("trackerId is required for tracker-scoped aliases.");
    }
    await requireTrackerModerator(ctx, args.trackerId);
    const existingLocal = await ctx.db
      .query("community_aliases")
      .withIndex("by_tracker_kind_alias", (q) =>
        q
          .eq("tracker_id", args.trackerId)
          .eq("kind", args.kind)
          .eq("alias_normalized", aliasNormalized)
      )
      .first();
    if (existingLocal && existingLocal.status === "active") {
      if (existingLocal.canonical_slug !== canonicalSlug) {
        throw new Error(
          `Alias conflict in board: "${aliasNormalized}" already maps to "${existingLocal.canonical_slug}".`
        );
      }
      return { created: false as const, existingId: existingLocal._id };
    }
    const id = await ctx.db.insert("community_aliases", {
      scope: "tracker",
      tracker_id: args.trackerId,
      kind: args.kind,
      alias_normalized: aliasNormalized,
      canonical_slug: canonicalSlug,
      canonical_label: args.canonicalLabel.trim().slice(0, 100),
      status: "active",
      revision: 1,
      created_by: user.subject,
      approved_by: user.subject,
      created_at: now,
      updated_at: now,
    });
    return { created: true as const, id };
  },
});

export const createProgram = mutation({
  args: {
    trackerId: v.id("community_trackers"),
    institutionName: v.string(),
    programName: v.string(),
    broadCategory: v.string(),
    subCategory: v.string(),
  },
  handler: async (ctx, args) => {
    assertWritesEnabled();
    const { user, tracker } = await requireTrackerModerator(ctx, args.trackerId);
    if (tracker.status !== "active") throw new Error("Board is archived.");

    const instName = args.institutionName.trim();
    const progName = args.programName.trim();
    if (instName.length < 2 || instName.length > 160) {
      throw new Error("Institution name must be 2-160 characters.");
    }
    if (progName.length < 2 || progName.length > 160) {
      throw new Error("Program name must be 2-160 characters.");
    }

    const aliases = await loadAliasesForTracker(ctx, args.trackerId);
    const key = buildCanonicalProgramKey(instName, progName, aliases);
    const existing = await ctx.db
      .query("community_programs")
      .withIndex("by_tracker_program_key", (q) =>
        q.eq("tracker_id", args.trackerId).eq("program_canonical_key", key)
      )
      .first();
    if (existing) {
      return { created: false as const, existingId: existing._id, programCanonicalKey: key };
    }

    const instResolved = resolveCanonicalInstitution(instName, aliases);
    const geo = resolveCampusGeography(instResolved.slug);
    const baseSlug = slugifyCanonical(`${instName}-${progName}`);
    let slug = baseSlug;
    let suffix = 2;
    while (
      await ctx.db
        .query("community_programs")
        .withIndex("by_tracker_slug", (q) =>
          q.eq("tracker_id", args.trackerId).eq("slug", slug)
        )
        .first()
    ) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const now = Date.now();
    const id = await ctx.db.insert("community_programs", {
      tracker_id: args.trackerId,
      slug,
      institution_name: instName,
      institution_slug: instResolved.slug,
      program_name: progName,
      program_canonical_key: key,
      country_code: geo?.countryCode,
      country: geo?.country,
      region: geo?.region,
      degree_level: tracker.degree_label,
      broad_category: args.broadCategory.trim().slice(0, 80),
      sub_category: args.subCategory.trim().slice(0, 80),
      interviews_out: false,
      interview_verified: false,
      citizenship: "unknown",
      interview_format: "unknown",
      interview_round: "unknown",
      applied_count: 0,
      invite_count: 0,
      source_citations: [],
      created_by: user.subject,
      created_at: now,
      updated_at: now,
    });

    const instDelta = await adjustInstitutionMembership(
      ctx,
      args.trackerId,
      instResolved.slug,
      1
    );
    await ctx.db.patch(args.trackerId, {
      program_count: tracker.program_count + 1,
      institution_count: tracker.institution_count + instDelta,
      counts_revision: tracker.counts_revision + 1,
      updated_at: now,
    });
    return { created: true as const, id, programCanonicalKey: key };
  },
});

export const submitReport = mutation({
  args: {
    trackerId: v.id("community_trackers"),
    programId: v.id("community_programs"),
    idempotencyKey: v.optional(v.string()),
    reportType: v.union(
      v.literal("interview_invite"),
      v.literal("coordinator_update"),
      v.literal("schedule_update")
    ),
    citizenship: v.union(
      v.literal("domestic"),
      v.literal("international"),
      v.literal("unknown")
    ),
    interviewFormat: v.optional(
      v.union(v.literal("virtual"), v.literal("in_person"), v.literal("hybrid"))
    ),
    interviewRound: v.optional(
      v.union(v.literal("round_1"), v.literal("final_single"))
    ),
    interviewDatesText: v.optional(v.string()),
    receiptDate: v.string(),
    notes: v.optional(v.string()),
    proofStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    assertWritesEnabled();
    const user = await requireAuthenticatedIdentity(ctx);

    if (!isValidIsoCalendarDate(args.receiptDate)) {
      throw new Error("receiptDate must be a valid YYYY-MM-DD calendar date.");
    }
    if (args.idempotencyKey) {
      const dup = await ctx.db
        .query("community_reports")
        .withIndex("by_reporter_idempotency", (q) =>
          q
            .eq("reporter_user_id", user.subject)
            .eq("idempotency_key", args.idempotencyKey)
        )
        .first();
      if (dup) return { id: dup._id, deduplicated: true as const };
    }

    const tracker = await ctx.db.get(args.trackerId);
    if (!tracker || tracker.status !== "active") {
      throw new Error("Board is not active.");
    }
    const program = await ctx.db.get(args.programId);
    if (!program || program.tracker_id !== args.trackerId) {
      throw new Error("Program does not belong to this board.");
    }

    const hourAgo = Date.now() - 60 * 60 * 1000;
    const recent = await ctx.db
      .query("community_reports")
      .withIndex("by_reporter_created", (q) =>
        q.eq("reporter_user_id", user.subject).gte("created_at", hourAgo)
      )
      .take(MAX_REPORTS_PER_HOUR + 1);
    if (recent.length >= MAX_REPORTS_PER_HOUR && !isCurator(user.subject)) {
      throw new Error("Rate limit exceeded: please try again later.");
    }

    // Proof storage IDs must be explicitly bound to the uploader when provided
    const notesTrimmed = args.notes?.trim().slice(0, 400) || undefined;
    const datesTrimmed = args.interviewDatesText?.trim().slice(0, 120) || undefined;

    const id = await ctx.db.insert("community_reports", {
      tracker_id: args.trackerId,
      program_id: args.programId,
      reporter_user_id: user.subject,
      idempotency_key: args.idempotencyKey?.slice(0, 100),
      report_type: args.reportType,
      citizenship: args.citizenship,
      interview_format: args.interviewFormat,
      interview_round: args.interviewRound,
      interview_dates_text: datesTrimmed,
      receipt_date: args.receiptDate,
      notes: notesTrimmed,
      proof_storage_id: args.proofStorageId,
      proof_uploaded_by: args.proofStorageId ? user.subject : undefined,
      status: "pending",
      created_at: Date.now(),
    });
    return { id, deduplicated: false as const };
  },
});

export const verifyReport = mutation({
  args: {
    reportId: v.id("community_reports"),
    approve: v.boolean(),
    confirmInviteDate: v.optional(v.boolean()),
    confirmFormat: v.optional(v.boolean()),
    confirmRound: v.optional(v.boolean()),
    confirmDatesText: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report) throw new Error("Report not found.");
    if (report.status !== "pending") {
      throw new Error("Report has already been reviewed.");
    }
    const { user } = await requireTrackerModerator(ctx, report.tracker_id);

    const now = Date.now();
    await ctx.db.patch(args.reportId, {
      status: args.approve ? "verified" : "rejected",
      reviewed_by: user.subject,
      reviewed_at: now,
    });
    if (!args.approve) return { status: "rejected" as const };

    const program = await ctx.db.get(report.program_id);
    if (program && report.report_type === "interview_invite") {
      const prev = program.mod_confirmed_fields ?? {};
      // Strictly per-field confirmation — confirming format never promotes an unverified sheet date
      await ctx.db.patch(program._id, {
        mod_confirmed_fields: {
          verified: true,
          invite_date:
            args.confirmInviteDate && report.receipt_date
              ? report.receipt_date
              : prev.invite_date,
          format:
            args.confirmFormat && report.interview_format
              ? report.interview_format
              : prev.format,
          round:
            args.confirmRound && report.interview_round
              ? report.interview_round
              : prev.round,
          dates_text:
            args.confirmDatesText && report.interview_dates_text
              ? report.interview_dates_text
              : prev.dates_text,
          report_id: report._id,
          confirmed_by: user.subject,
          confirmed_at: now,
        },
      });
      await recomputeProgramProjection(ctx, program._id, now);
    }

    return { status: "verified" as const };
  },
});

// ---------------------------------------------------------------------------
// Staged Per-Source Sync (Disabled in crons.ts until dev verification passes)
// ---------------------------------------------------------------------------

function docToPersistedConfig(src: Doc<"community_sources">): PersistedSourceConfigDoc {
  return {
    source_id: src.source_id,
    title: src.title,
    sheet_id: src.sheet_id,
    url: src.url,
    gid: src.gid,
    tab_name: src.tab_name,
    kind: src.kind,
    fixed_level: src.fixed_level,
    fixed_degree_group: src.fixed_degree_group,
    default_level: src.default_level,
    default_degree_group: src.default_degree_group,
    default_discipline_slug: src.default_discipline_slug,
    cycle: src.cycle,
    date_semantics: src.date_semantics,
    school_project_mode: src.school_project_mode,
    header_row: src.header_row,
    column_overrides: src.column_overrides,
    required_columns: src.required_columns,
    header_anchors: src.header_anchors,
    trust_verified_column: src.trust_verified_column,
    config_revision: src.config_revision,
  };
}

/** Idempotently persists COMPLETE source config (updates existing rows when config_revision bumps). */
export const seedVerifiedSourcesInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let inserted = 0;
    let updated = 0;
    for (const src of SHEET_SOURCES) {
      if (src.kind === "directory" || src.status !== "active") continue;
      const fields = sourceEntryToDocFields(src);
      const existing = await ctx.db
        .query("community_sources")
        .withIndex("by_source_id", (q) => q.eq("source_id", src.id))
        .first();
      if (!existing) {
        await ctx.db.insert("community_sources", {
          ...fields,
          sync_parser_version: 0,
          enabled: true,
          sync_status: "idle",
          created_at: now,
          updated_at: now,
        });
        inserted += 1;
      } else if (existing.config_revision < fields.config_revision) {
        await ctx.db.patch(existing._id, {
          ...fields,
          updated_at: now,
        });
        updated += 1;
      }
    }
    return { inserted, updated };
  },
});

export const getAliasesAndRevisionInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const [aliases, aliasRevision] = await Promise.all([
      loadGlobalAliases(ctx),
      getGlobalAliasRevision(ctx),
    ]);
    return { aliases, aliasRevision };
  },
});

/** Dispatcher mutation: atomically claims leases and schedules one worker per source. */
export const dispatchDailySync = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const sources = await ctx.db
      .query("community_sources")
      .withIndex("by_enabled", (q) => q.eq("enabled", true))
      .take(50);

    const aliasRevision = await getGlobalAliasRevision(ctx);
    let scheduled = 0;

    for (const src of sources) {
      if (src.kind === "directory") continue;
      if (src.active_run_id && (src.lease_expires_at ?? 0) > now) {
        continue; // Active lease — prevent overlapping cron/manual runs
      }
      const runId = `${src.source_id}-${now}-${scheduled}`;
      const leaseExpiresAt = now + LEASE_DURATION_MS;

      await ctx.db.patch(src._id, {
        active_run_id: runId,
        lease_expires_at: leaseExpiresAt,
        sync_status: "running",
        last_attempted_at: now,
        updated_at: now,
      });
      await ctx.db.insert("community_source_runs", {
        source_doc_id: src._id,
        source_id: src.source_id,
        run_id: runId,
        status: "running",
        config_revision: src.config_revision,
        alias_revision: aliasRevision,
        parser_version: SYNC_PARSER_VERSION,
        raw_row_count: 0,
        rejected_row_count: 0,
        routed_row_count: 0,
        unique_key_count: 0,
        duplicate_within_source_count: 0,
        board_move_count: 0,
        missing_count: 0,
        added_count: 0,
        started_at: now,
        lease_expires_at: leaseExpiresAt,
      });
      await ctx.scheduler.runAfter(scheduled * 3000, internal.communities.syncSingleSource, {
        sourceDocId: src._id,
        runId,
      });
      scheduled += 1;
    }
    return { scheduled };
  },
});

export const getSourceForRunInternal = internalQuery({
  args: { sourceDocId: v.id("community_sources"), runId: v.string() },
  handler: async (ctx, args) => {
    const src = await ctx.db.get(args.sourceDocId);
    if (!src || src.active_run_id !== args.runId) return null;
    return src;
  },
});

/** Writes terminal failure state ONLY if `runId` still holds the active lease. */
export const failSourceRunInternal = internalMutation({
  args: {
    sourceDocId: v.id("community_sources"),
    runId: v.string(),
    status: v.union(
      v.literal("permission_locked"),
      v.literal("rate_limited"),
      v.literal("schema_changed"),
      v.literal("failed"),
      v.literal("unchanged")
    ),
    error: v.optional(v.string()),
    rawRowCount: v.optional(v.number()),
    rejectedRowCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const src = await ctx.db.get(args.sourceDocId);
    if (!src || src.active_run_id !== args.runId) return { ignored: true as const };

    const now = Date.now();
    const run = await ctx.db
      .query("community_source_runs")
      .withIndex("by_source_run", (q) =>
        q.eq("source_doc_id", args.sourceDocId).eq("run_id", args.runId)
      )
      .first();
    if (run) {
      await ctx.db.patch(run._id, {
        status: args.status,
        error: args.error,
        raw_row_count: args.rawRowCount ?? run.raw_row_count,
        rejected_row_count: args.rejectedRowCount ?? run.rejected_row_count,
        finished_at: now,
      });
    }

    await ctx.db.patch(args.sourceDocId, {
      active_run_id: undefined,
      lease_expires_at: undefined,
      sync_status: args.status === "failed" ? "error" : args.status,
      last_error: args.status === "unchanged" ? undefined : args.error,
      last_synced_at: args.status === "unchanged" ? now : src.last_synced_at,
      updated_at: now,
    });
    return { ignored: false as const };
  },
});

/** Stages normalized observations under `runId` (does NOT touch public programs yet). */
export const stageObservationBatchInternal = internalMutation({
  args: {
    sourceDocId: v.id("community_sources"),
    runId: v.string(),
    items: v.array(
      v.object({
        trackerCanonicalKey: v.string(),
        programCanonicalKey: v.string(),
        institutionSlug: v.string(),
        institutionRaw: v.string(),
        programRaw: v.string(),
        degreeLabel: v.string(),
        degreeConflict: v.optional(v.boolean()),
        disciplineLabel: v.string(),
        subCategory: v.string(),
        interviewsOut: v.boolean(),
        interviewVerified: v.boolean(),
        firstInviteDate: v.optional(v.string()),
        latestInviteDate: v.optional(v.string()),
        inviteDates: v.array(v.string()),
        interviewDatesText: v.optional(v.string()),
        citizenship: v.union(
          v.literal("domestic_only"),
          v.literal("international_only"),
          v.literal("both"),
          v.literal("unknown")
        ),
        interviewFormat: v.union(
          v.literal("virtual"),
          v.literal("in_person"),
          v.literal("hybrid"),
          v.literal("unknown")
        ),
        interviewRound: v.union(
          v.literal("round_1"),
          v.literal("final_single"),
          v.literal("unknown")
        ),
        contactMethod: v.optional(v.string()),
        interviewExcerpt: v.optional(v.string()),
        needsReview: v.optional(v.boolean()),
        reviewReason: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const src = await ctx.db.get(args.sourceDocId);
    if (!src || src.active_run_id !== args.runId) {
      return { accepted: false as const, staged: 0 };
    }
    const now = Date.now();
    for (const item of args.items) {
      await ctx.db.insert("community_source_observations", {
        source_doc_id: src._id,
        source_id: src.source_id,
        source_title: src.title,
        source_url: src.url,
        source_tab: src.tab_name,
        sheet_id: src.sheet_id,
        cycle: src.cycle,
        run_id: args.runId,
        tracker_canonical_key: item.trackerCanonicalKey,
        program_canonical_key: item.programCanonicalKey,
        institution_slug: item.institutionSlug,
        institution_raw: item.institutionRaw,
        program_raw: item.programRaw,
        degree_label: item.degreeLabel,
        degree_conflict: item.degreeConflict,
        discipline_label: item.disciplineLabel,
        sub_category: item.subCategory,
        interviews_out: item.interviewsOut,
        interview_verified: item.interviewVerified,
        first_invite_date: item.firstInviteDate,
        latest_invite_date: item.latestInviteDate,
        invite_dates: item.inviteDates,
        interview_dates_text: item.interviewDatesText,
        citizenship: item.citizenship,
        interview_format: item.interviewFormat,
        interview_round: item.interviewRound,
        contact_method: item.contactMethod,
        interview_excerpt: item.interviewExcerpt,
        needs_review: item.needsReview,
        review_reason: item.reviewReason,
        is_accepted_snapshot: false,
        absence_streak: 0,
        observation_status: "active",
        observed_at: now,
      });
    }
    return { accepted: true as const, staged: args.items.length };
  },
});

/**
 * Validates the complete staged snapshot against the source's last accepted snapshot.
 * Quarantines anomalous runs WITHOUT touching public programs.
 * On healthy runs: promotes observations, tracks per-source absence streaks (2-day threshold),
 * creates/links programs only on system-owned or newly created canonical boards,
 * and recomputes affected program projections & O(1) counters.
 */
export const finalizeSourceRunInternal = internalMutation({
  args: {
    sourceDocId: v.id("community_sources"),
    runId: v.string(),
    csvHash: v.string(),
    aliasRevision: v.number(),
    rawRowCount: v.number(),
    rejectedRowCount: v.number(),
    routedRowCount: v.number(),
    uniqueKeyCount: v.number(),
    duplicateWithinSourceCount: v.number(),
  },
  handler: async (ctx, args) => {
    const src = await ctx.db.get(args.sourceDocId);
    if (!src || src.active_run_id !== args.runId) return { status: "lease_lost" as const };
    const run = await ctx.db
      .query("community_source_runs")
      .withIndex("by_source_run", (q) =>
        q.eq("source_doc_id", args.sourceDocId).eq("run_id", args.runId)
      )
      .first();
    if (!run) return { status: "run_missing" as const };

    const staged = await ctx.db
      .query("community_source_observations")
      .withIndex("by_source_run", (q) =>
        q.eq("source_doc_id", args.sourceDocId).eq("run_id", args.runId)
      )
      .collect();

    const prevAccepted = await ctx.db
      .query("community_source_observations")
      .withIndex("by_source_accepted", (q) =>
        q.eq("source_doc_id", args.sourceDocId).eq("is_accepted_snapshot", true)
      )
      .collect();

    const stagedKeySet = new Set(
      staged.map((o) => `${o.tracker_canonical_key}||${o.program_canonical_key}`)
    );
    const stagedProgMap = new Map<string, string>();
    for (const o of staged) {
      stagedProgMap.set(o.program_canonical_key, o.tracker_canonical_key);
    }

    const prevActive = prevAccepted.filter((o) => o.observation_status === "active");
    let missingCount = 0;
    let boardMoveCount = 0;
    for (const p of prevActive) {
      const k = `${p.tracker_canonical_key}||${p.program_canonical_key}`;
      if (!stagedKeySet.has(k)) {
        const nextBoard = stagedProgMap.get(p.program_canonical_key);
        if (nextBoard && nextBoard !== p.tracker_canonical_key) boardMoveCount += 1;
        else missingCount += 1;
      }
    }
    const prevKeySet = new Set(
      prevActive.map((o) => `${o.tracker_canonical_key}||${o.program_canonical_key}`)
    );
    const addedCount = [...stagedKeySet].filter((k) => !prevKeySet.has(k)).length;

    const gate = evaluateSnapshotAnomalies(
      {
        rawRowCount: args.rawRowCount,
        routedRowCount: args.routedRowCount,
        uniqueKeyCount: args.uniqueKeyCount,
        dedupedWithinSourceCount: args.duplicateWithinSourceCount,
        missingCount,
        boardMoveCount,
      },
      prevActive.length
    );

    const now = Date.now();
    if (!gate.ok) {
      await ctx.db.patch(run._id, {
        status: "quarantined",
        csv_hash: args.csvHash,
        raw_row_count: args.rawRowCount,
        rejected_row_count: args.rejectedRowCount,
        routed_row_count: args.routedRowCount,
        unique_key_count: args.uniqueKeyCount,
        duplicate_within_source_count: args.duplicateWithinSourceCount,
        board_move_count: boardMoveCount,
        missing_count: missingCount,
        added_count: addedCount,
        anomaly_reason: gate.reason,
        finished_at: now,
      });
      await ctx.db.patch(src._id, {
        active_run_id: undefined,
        lease_expires_at: undefined,
        sync_status: "quarantined",
        last_error: gate.reason,
        updated_at: now,
      });
      return { status: "quarantined" as const, reason: gate.reason };
    }

    // Healthy snapshot: handle previously accepted observations (retract/supersede/absence streak)
    const affectedProgramIds = new Set<Id<"community_programs">>();
    const trackerActiveCounts = new Map<Id<"community_trackers">, number>();

    for (const prev of prevAccepted) {
      const k = `${prev.tracker_canonical_key}||${prev.program_canonical_key}`;
      if (stagedKeySet.has(k)) {
        await ctx.db.patch(prev._id, {
          is_accepted_snapshot: false,
          observation_status: "superseded",
        });
      } else {
        const nextStreak = prev.absence_streak + 1;
        await ctx.db.patch(prev._id, {
          absence_streak: nextStreak,
          observation_status: nextStreak >= ABSENCE_THRESHOLD ? "absent" : "active",
        });
      }
      if (prev.program_id) affectedProgramIds.add(prev.program_id);
    }

    // Promote staged observations & ensure target canonical boards / program rows exist
    let inserted = 0;
    let updated = 0;
    const trackerCache = new Map<string, Doc<"community_trackers">>();

    for (const obs of staged) {
      let tracker = trackerCache.get(obs.tracker_canonical_key);
      if (!tracker) {
        const found = await ctx.db
          .query("community_trackers")
          .withIndex("by_canonical_key", (q) =>
            q.eq("canonical_key", obs.tracker_canonical_key)
          )
          .first();
        if (found) {
          tracker = found;
        } else {
          const [lvl, disc, deg, cyc] = obs.tracker_canonical_key.split("/");
          const level = lvl === "undergraduate" ? "undergraduate" : "graduate";
          const prefix = level === "undergraduate" ? "ug-" : "";
          const baseSlug = slugifyCanonical(`${prefix}${disc}-${deg}`);
          let slug = baseSlug;
          let sfx = 2;
          while (
            await ctx.db
              .query("community_trackers")
              .withIndex("by_slug", (q) => q.eq("slug", slug))
              .first()
          ) {
            slug = `${baseSlug}-${sfx}`;
            sfx += 1;
          }
          const newTrackerId = await ctx.db.insert("community_trackers", {
            slug,
            canonical_key: obs.tracker_canonical_key,
            name: `${obs.discipline_label} ${obs.degree_label}`,
            short_name: `${obs.discipline_label} ${obs.degree_label}`.slice(0, 32),
            level,
            discipline_slug: disc,
            discipline_label: obs.discipline_label,
            degree_group: deg,
            degree_label: obs.degree_label,
            cycle: cyc,
            description: `Interview-only ${cyc} board derived from cited public spreadsheets.`,
            enabled_modules: ["programs", "categories", "timeline"],
            status: "active",
            owner_kind: "system_source",
            owner_user_id: "system:sheet-sync",
            program_count: 0,
            institution_count: 0,
            interviews_out_count: 0,
            verified_count: 0,
            counts_revision: 0,
            created_at: now,
            updated_at: now,
          });
          tracker = (await ctx.db.get(newTrackerId))!;
        }
        trackerCache.set(obs.tracker_canonical_key, tracker);
      }

      // Skip auto-writing into user-owned boards without explicit adoption
      if (tracker.owner_kind !== "system_source") continue;

      let program = await ctx.db
        .query("community_programs")
        .withIndex("by_tracker_program_key", (q) =>
          q
            .eq("tracker_id", tracker!._id)
            .eq("program_canonical_key", obs.program_canonical_key)
        )
        .first();

      if (!program) {
        const geo = resolveCampusGeography(obs.institution_slug);
        const baseProgSlug = slugifyCanonical(`${obs.institution_raw}-${obs.program_raw}`);
        let progSlug = baseProgSlug;
        let psfx = 2;
        while (
          await ctx.db
            .query("community_programs")
            .withIndex("by_tracker_slug", (q) =>
              q.eq("tracker_id", tracker!._id).eq("slug", progSlug)
            )
            .first()
        ) {
          progSlug = `${baseProgSlug}-${psfx}`;
          psfx += 1;
        }
        const progId = await ctx.db.insert("community_programs", {
          tracker_id: tracker._id,
          slug: progSlug,
          institution_name: obs.institution_raw,
          institution_slug: obs.institution_slug,
          program_name: obs.program_raw,
          program_canonical_key: obs.program_canonical_key,
          country_code: geo?.countryCode,
          country: geo?.country,
          region: geo?.region,
          degree_level: obs.degree_label,
          broad_category: obs.discipline_label,
          sub_category: obs.sub_category,
          interviews_out: false,
          interview_verified: false,
          citizenship: "unknown",
          interview_format: "unknown",
          interview_round: "unknown",
          applied_count: 0,
          invite_count: 0,
          source_citations: [],
          created_at: now,
          updated_at: now,
        });
        const instDelta = await adjustInstitutionMembership(
          ctx,
          tracker._id,
          obs.institution_slug,
          1
        );
        const latestTracker = (await ctx.db.get(tracker._id))!;
        await ctx.db.patch(tracker._id, {
          program_count: latestTracker.program_count + 1,
          institution_count: latestTracker.institution_count + instDelta,
          counts_revision: latestTracker.counts_revision + 1,
          updated_at: now,
        });
        program = (await ctx.db.get(progId))!;
        inserted += 1;
      } else {
        updated += 1;
      }

      await ctx.db.patch(obs._id, {
        program_id: program._id,
        is_accepted_snapshot: true,
        observation_status: "active",
      });
      affectedProgramIds.add(program._id);
      trackerActiveCounts.set(
        tracker._id,
        (trackerActiveCounts.get(tracker._id) ?? 0) + 1
      );
    }

    for (const progId of affectedProgramIds) {
      await recomputeProgramProjection(ctx, progId, now);
    }
    for (const [trackerId, activeCount] of trackerActiveCounts.entries()) {
      await upsertBoardCitation(ctx, trackerId, src, activeCount, now);
    }

    await ctx.db.patch(run._id, {
      status: "accepted",
      csv_hash: args.csvHash,
      raw_row_count: args.rawRowCount,
      rejected_row_count: args.rejectedRowCount,
      routed_row_count: args.routedRowCount,
      unique_key_count: args.uniqueKeyCount,
      duplicate_within_source_count: args.duplicateWithinSourceCount,
      board_move_count: boardMoveCount,
      missing_count: missingCount,
      added_count: addedCount,
      finished_at: now,
    });
    await ctx.db.patch(src._id, {
      active_run_id: undefined,
      lease_expires_at: undefined,
      accepted_run_id: args.runId,
      accepted_hash: args.csvHash,
      accepted_config_revision: src.config_revision,
      accepted_alias_revision: args.aliasRevision,
      accepted_parser_version: SYNC_PARSER_VERSION,
      sync_parser_version: SYNC_PARSER_VERSION,
      sync_status: "ok",
      last_synced_at: now,
      last_raw_row_count: args.rawRowCount,
      last_rejected_row_count: args.rejectedRowCount,
      last_routed_row_count: args.routedRowCount,
      last_unique_key_count: args.uniqueKeyCount,
      last_deduped_count: args.duplicateWithinSourceCount,
      last_inserted_count: inserted,
      last_updated_count: updated,
      last_error: undefined,
      updated_at: now,
    });
    return { status: "accepted" as const, inserted, updated, missingCount, boardMoveCount };
  },
});

/** Paginated bounded counter repair helper (safe against Convex 16 MiB / 32k read limits). */
export const repairTrackerCountsPageInternal = internalMutation({
  args: {
    trackerId: v.id("community_trackers"),
    expectedRevision: v.number(),
    cursor: v.optional(v.string()),
    accPrograms: v.number(),
    accOut: v.number(),
    accVerified: v.number(),
  },
  handler: async (ctx, args) => {
    const tracker = await ctx.db.get(args.trackerId);
    if (!tracker) return { done: true as const, stale: true as const };
    if (tracker.counts_revision !== args.expectedRevision) {
      return { done: true as const, stale: true as const };
    }
    const page = await ctx.db
      .query("community_programs")
      .withIndex("by_tracker", (q) => q.eq("tracker_id", args.trackerId))
      .paginate({ numItems: 200, cursor: args.cursor ?? null });

    const programs = args.accPrograms + page.page.length;
    const out = args.accOut + page.page.filter((p) => p.interviews_out).length;
    const verified =
      args.accVerified +
      page.page.filter((p) => p.interviews_out && p.interview_verified).length;

    if (!page.isDone) {
      return {
        done: false as const,
        stale: false as const,
        continueCursor: page.continueCursor,
        accPrograms: programs,
        accOut: out,
        accVerified: verified,
      };
    }

    await ctx.db.patch(args.trackerId, {
      program_count: programs,
      interviews_out_count: out,
      verified_count: verified,
      counts_revision: tracker.counts_revision + 1,
      updated_at: Date.now(),
    });
    return { done: true as const, stale: false as const, programs, out, verified };
  },
});

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Per-source worker action: bounded fetch, full config round-trip, staged snapshot commit. */
export const syncSingleSource = internalAction({
  args: { sourceDocId: v.id("community_sources"), runId: v.string() },
  handler: async (ctx, args) => {
    const src = await ctx.runQuery(internal.communities.getSourceForRunInternal, {
      sourceDocId: args.sourceDocId,
      runId: args.runId,
    });
    if (!src) return;

    const { aliases, aliasRevision } = await ctx.runQuery(
      internal.communities.getAliasesAndRevisionInternal,
      {}
    );
    const todayIso = new Date().toISOString().slice(0, 10);
    const exportUrl = buildCsvExportUrl({
      sheetId: src.sheet_id,
      gid: src.gid,
      tabName: src.tab_name,
    });

    try {
      const res = await fetch(exportUrl, {
        redirect: "follow",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { Accept: "text/csv,text/plain;q=0.9,*/*;q=0.1" },
      });

      if (res.status === 401 || res.status === 403) {
        await ctx.runMutation(internal.communities.failSourceRunInternal, {
          sourceDocId: src._id,
          runId: args.runId,
          status: "permission_locked",
          error: `HTTP ${res.status}: sheet is no longer publicly readable`,
        });
        return;
      }
      if (res.status === 429) {
        const retryAfter = res.headers.get("Retry-After");
        await ctx.runMutation(internal.communities.failSourceRunInternal, {
          sourceDocId: src._id,
          runId: args.runId,
          status: "rate_limited",
          error: retryAfter ? `HTTP 429 (Retry-After: ${retryAfter})` : "HTTP 429",
        });
        return;
      }
      if (!res.ok) {
        await ctx.runMutation(internal.communities.failSourceRunInternal, {
          sourceDocId: src._id,
          runId: args.runId,
          status: "failed",
          error: `HTTP ${res.status}`,
        });
        return;
      }

      const contentLen = Number(res.headers.get("Content-Length") ?? "0");
      if (contentLen > MAX_FETCH_BYTES) {
        await ctx.runMutation(internal.communities.failSourceRunInternal, {
          sourceDocId: src._id,
          runId: args.runId,
          status: "failed",
          error: `CSV exceeds ${MAX_FETCH_BYTES} byte limit`,
        });
        return;
      }

      const csv = await res.text();
      if (csv.length > MAX_FETCH_BYTES) {
        await ctx.runMutation(internal.communities.failSourceRunInternal, {
          sourceDocId: src._id,
          runId: args.runId,
          status: "failed",
          error: `CSV exceeds ${MAX_FETCH_BYTES} byte limit`,
        });
        return;
      }
      if (
        csv.trimStart().startsWith("<!DOCTYPE html") ||
        csv.trimStart().startsWith("<html")
      ) {
        await ctx.runMutation(internal.communities.failSourceRunInternal, {
          sourceDocId: src._id,
          runId: args.runId,
          status: "permission_locked",
          error: "Received HTML login/redirect page instead of CSV export",
        });
        return;
      }

      const hash = await sha256Hex(csv);
      const isFresh =
        src.accepted_hash === hash &&
        src.accepted_config_revision === src.config_revision &&
        src.accepted_alias_revision === aliasRevision &&
        src.accepted_parser_version === SYNC_PARSER_VERSION;
      if (isFresh) {
        await ctx.runMutation(internal.communities.failSourceRunInternal, {
          sourceDocId: src._id,
          runId: args.runId,
          status: "unchanged",
        });
        return;
      }

      const sourceDef = sourceDocToEntry(docToPersistedConfig(src));
      const parsed = parseAndRouteSheetCsv(csv, sourceDef, aliases, todayIso);
      if (!parsed.headerValidation.ok) {
        await ctx.runMutation(internal.communities.failSourceRunInternal, {
          sourceDocId: src._id,
          runId: args.runId,
          status: "schema_changed",
          error: parsed.headerValidation.reason,
          rawRowCount: parsed.rawRowCount,
          rejectedRowCount: parsed.rejectedRowCount,
        });
        return;
      }

      const CHUNK = 100;
      for (let i = 0; i < parsed.routed.length; i += CHUNK) {
        const slice = parsed.routed.slice(i, i + CHUNK).map((item) => ({
          trackerCanonicalKey: item.targetCanonicalKey,
          programCanonicalKey: item.programCanonicalKey,
          institutionSlug: item.institutionSlug,
          institutionRaw: item.institutionName,
          programRaw: item.programName,
          degreeLabel: item.targetDegreeLabel,
          degreeConflict: item.degreeConflict,
          disciplineLabel: item.targetDisciplineLabel,
          subCategory: item.programName,
          interviewsOut: item.interviewsOut,
          interviewVerified: item.interviewVerified,
          firstInviteDate: item.firstInviteDate,
          latestInviteDate: item.latestInviteDate,
          inviteDates: item.inviteDates,
          interviewDatesText: item.interviewDatesText,
          citizenship: item.citizenship,
          interviewFormat: item.interviewFormat,
          interviewRound: item.interviewRound,
          contactMethod: item.contactMethod,
          interviewExcerpt: item.interviewExcerpt,
          needsReview: item.needsReview,
          reviewReason: item.reviewReason,
        }));
        const resBatch = await ctx.runMutation(
          internal.communities.stageObservationBatchInternal,
          { sourceDocId: src._id, runId: args.runId, items: slice }
        );
        if (!resBatch.accepted) return; // Lease lost mid-run — stop cleanly
      }

      await ctx.runMutation(internal.communities.finalizeSourceRunInternal, {
        sourceDocId: src._id,
        runId: args.runId,
        csvHash: hash,
        aliasRevision,
        rawRowCount: parsed.rawRowCount,
        rejectedRowCount: parsed.rejectedRowCount,
        routedRowCount: parsed.routedRowCount,
        uniqueKeyCount: parsed.uniqueKeyCount,
        duplicateWithinSourceCount: parsed.dedupedWithinSourceCount,
      });
    } catch (err) {
      await ctx.runMutation(internal.communities.failSourceRunInternal, {
        sourceDocId: src._id,
        runId: args.runId,
        status: "failed",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },
});

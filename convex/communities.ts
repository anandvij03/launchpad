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
import type { Id } from "./_generated/dataModel";
import { requireAuthenticatedIdentity } from "./authHelpers";
import {
  buildCsvExportUrl,
  mergeProgramSignals,
  parseAndRouteSheetCsv,
  SHEET_SOURCES,
  SYNC_PARSER_VERSION,
  type SheetSourceEntry,
} from "../lib/communities/sources";
import {
  buildCanonicalKey,
  buildCanonicalProgramKey,
  findDuplicateCommunities,
  mergeCitizenship,
  normalizeCycle,
  normalizeTextKey,
  resolveCanonicalDiscipline,
  resolveCanonicalInstitution,
  slugifyCanonical,
  type AliasEntry,
  type CanonicalCommunitySummary,
} from "./communityCanonical";

async function loadAliases(ctx: QueryCtx | MutationCtx): Promise<AliasEntry[]> {
  const rows = await ctx.db.query("community_aliases").collect();
  return rows.map((r) => ({
    aliasNormalized: r.alias_normalized,
    canonicalSlug: r.canonical_slug,
    canonicalLabel: r.canonical_label,
    kind: r.kind,
  }));
}

async function loadTrackerSummaries(
  ctx: QueryCtx | MutationCtx
): Promise<CanonicalCommunitySummary[]> {
  const rows = await ctx.db.query("community_trackers").collect();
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
  ctx: MutationCtx,
  trackerId: Id<"community_trackers">
) {
  const user = await requireAuthenticatedIdentity(ctx);
  const tracker = await ctx.db.get(trackerId);
  if (!tracker) throw new Error("Tracker not found.");
  if (tracker.owner_user_id === user.subject) return { user, tracker, role: "owner" as const };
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

function projectPublicTracker(r: {
  _id: Id<"community_trackers">;
  slug: string;
  canonical_key: string;
  name: string;
  short_name: string;
  level: "graduate" | "undergraduate" | "both";
  discipline_slug: string;
  discipline_label: string;
  degree_group: string;
  degree_label: string;
  cycle: string;
  description: string;
  program_count: number;
  institution_count: number;
  interviews_out_count: number;
  verified_count: number;
  updated_at: number;
}) {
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

/** Public list of real, existing trackers only (no uncreated templates). */
export const listTrackers = query({
  args: {
    level: v.optional(v.union(v.literal("graduate"), v.literal("undergraduate"), v.literal("both"))),
    status: v.optional(v.union(v.literal("active"), v.literal("archived"))),
  },
  handler: async (ctx, args) => {
    const status = args.status ?? "active";
    const rows = args.level
      ? await ctx.db
          .query("community_trackers")
          .withIndex("by_level_status", (q) =>
            q.eq("level", args.level!).eq("status", status)
          )
          .collect()
      : await ctx.db.query("community_trackers").collect();

    return rows.filter((r) => r.status === status).map(projectPublicTracker);
  },
});

/**
 * Resolves either a canonical tracker slug OR any registered alias
 * (e.g. sharing "aeroastro-phd-2027-2028" resolves to "aerospace-engineering-phd").
 * Explicitly omits owner_user_id from public response.
 */
export const getTrackerBySlugOrAlias = query({
  args: { slugOrAlias: v.string() },
  handler: async (ctx, args) => {
    const slug = slugifyCanonical(args.slugOrAlias);
    const direct = await ctx.db
      .query("community_trackers")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();
    if (direct) return projectPublicTracker(direct);

    const norm = normalizeTextKey(args.slugOrAlias);
    const alias = await ctx.db
      .query("community_aliases")
      .withIndex("by_alias_kind", (q) =>
        q.eq("alias_normalized", norm).eq("kind", "discipline")
      )
      .first();
    if (!alias?.tracker_id) return null;
    const found = await ctx.db.get(alias.tracker_id);
    return found ? projectPublicTracker(found) : null;
  },
});

/** Public query returning shared discipline/program/institution equivalences. */
export const listAliases = query({
  args: {
    kind: v.optional(
      v.union(v.literal("discipline"), v.literal("program"), v.literal("institution"))
    ),
  },
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("community_aliases").collect();
    return rows
      .filter((r) => !args.kind || r.kind === args.kind)
      .map((r) => ({
        _id: r._id,
        aliasNormalized: r.alias_normalized,
        canonicalSlug: r.canonical_slug,
        canonicalLabel: r.canonical_label,
        kind: r.kind,
      }));
  },
});

/** Real-time server-side duplicate check using live trackers + DB alias table. */
export const checkDuplicateTracker = query({
  args: {
    name: v.string(),
    level: v.union(v.literal("graduate"), v.literal("undergraduate"), v.literal("both")),
    disciplineSlug: v.string(),
    degreeGroup: v.string(),
    cycle: v.string(),
  },
  handler: async (ctx, args) => {
    const [aliases, trackers] = await Promise.all([
      loadAliases(ctx),
      loadTrackerSummaries(ctx),
    ]);
    const resolvedDiscipline = resolveCanonicalDiscipline(args.name, aliases);
    const matches = findDuplicateCommunities(
      {
        name: args.name,
        level: args.level,
        categorySlug: args.disciplineSlug,
        degreeGroup: args.degreeGroup,
        cycle: args.cycle,
      },
      trackers,
      aliases
    );
    return {
      canonicalKey: buildCanonicalKey({
        level: args.level,
        categorySlug: resolvedDiscipline?.slug ?? args.disciplineSlug,
        degreeGroup: args.degreeGroup,
        cycle: args.cycle,
      }),
      resolvedDiscipline,
      matches,
    };
  },
});

/** Program-level dedup check (e.g. "MIT AeroAstro" vs "MIT Aerospace Engineering"). */
export const checkDuplicateProgram = query({
  args: {
    trackerId: v.id("community_trackers"),
    institutionName: v.string(),
    programName: v.string(),
  },
  handler: async (ctx, args) => {
    const aliases = await loadAliases(ctx);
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

/**
 * Creates a canonical tracker transactionally.
 * Refuses duplicate purposes even under different names (e.g. AeroAstro vs Aerospace Engineering).
 */
export const createTracker = mutation({
  args: {
    name: v.string(),
    shortName: v.optional(v.string()),
    level: v.union(v.literal("graduate"), v.literal("undergraduate"), v.literal("both")),
    disciplineSlug: v.string(),
    disciplineLabel: v.string(),
    degreeGroup: v.string(),
    degreeLabel: v.string(),
    cycle: v.string(),
    description: v.optional(v.string()),
    aliases: v.optional(v.array(v.string())),
    enabledModules: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireAuthenticatedIdentity(ctx);
    const aliases = await loadAliases(ctx);
    const trackers = await loadTrackerSummaries(ctx);

    const normalizedCycle = normalizeCycle(args.cycle);
    if (!normalizedCycle) throw new Error("A valid cycle is required (e.g. 2027-2028).");

    const resolvedFromName = resolveCanonicalDiscipline(args.name, aliases);
    const canonicalDisciplineSlug =
      resolvedFromName?.slug ?? slugifyCanonical(args.disciplineSlug);
    const canonicalDisciplineLabel =
      resolvedFromName?.label ?? args.disciplineLabel.trim();

    const canonicalKey = buildCanonicalKey({
      level: args.level,
      categorySlug: canonicalDisciplineSlug,
      degreeGroup: args.degreeGroup,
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
        name: args.name,
        level: args.level,
        categorySlug: canonicalDisciplineSlug,
        degreeGroup: args.degreeGroup,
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
      `${args.level === "undergraduate" ? "ug-" : ""}${canonicalDisciplineSlug}-${args.degreeGroup}`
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
      name: args.name.trim(),
      short_name: (args.shortName ?? args.name).trim().slice(0, 32),
      level: args.level,
      discipline_slug: canonicalDisciplineSlug,
      discipline_label: canonicalDisciplineLabel,
      degree_group: slugifyCanonical(args.degreeGroup),
      degree_label: args.degreeLabel.trim(),
      cycle: normalizedCycle,
      description: (args.description ?? "").trim(),
      enabled_modules: args.enabledModules,
      status: "active",
      owner_user_id: user.subject,
      program_count: 0,
      institution_count: 0,
      interviews_out_count: 0,
      verified_count: 0,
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

    // Register user-supplied aliases so alternate names resolve to this tracker
    for (const rawAlias of args.aliases ?? []) {
      const aliasNorm = normalizeTextKey(rawAlias);
      if (!aliasNorm) continue;
      const existingAlias = await ctx.db
        .query("community_aliases")
        .withIndex("by_alias_kind", (q) =>
          q.eq("alias_normalized", aliasNorm).eq("kind", "discipline")
        )
        .first();
      if (!existingAlias) {
        await ctx.db.insert("community_aliases", {
          alias_normalized: aliasNorm,
          canonical_slug: canonicalDisciplineSlug,
          canonical_label: canonicalDisciplineLabel,
          kind: "discipline",
          tracker_id: trackerId,
          created_by: user.subject,
          created_at: now,
        });
      }
    }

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

/** Registers a shared equivalence pair scoped to a moderated tracker. */
export const addAlias = mutation({
  args: {
    alias: v.string(),
    canonicalSlug: v.string(),
    canonicalLabel: v.string(),
    kind: v.union(v.literal("discipline"), v.literal("program"), v.literal("institution")),
    trackerId: v.id("community_trackers"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireTrackerModerator(ctx, args.trackerId);
    const aliasNormalized = normalizeTextKey(args.alias);
    if (!aliasNormalized) throw new Error("Alias cannot be empty.");

    const existing = await ctx.db
      .query("community_aliases")
      .withIndex("by_alias_kind", (q) =>
        q.eq("alias_normalized", aliasNormalized).eq("kind", args.kind)
      )
      .first();
    if (existing) {
      return { created: false as const, existingId: existing._id };
    }

    const id = await ctx.db.insert("community_aliases", {
      alias_normalized: aliasNormalized,
      canonical_slug: slugifyCanonical(args.canonicalSlug),
      canonical_label: args.canonicalLabel.trim(),
      kind: args.kind,
      tracker_id: args.trackerId,
      created_by: user.subject,
      created_at: Date.now(),
    });
    return { created: true as const, id };
  },
});

/** Inserts a program while preventing duplicate aliases (e.g. MIT AeroAstro == MIT Aerospace Engineering). */
export const createProgram = mutation({
  args: {
    trackerId: v.id("community_trackers"),
    institutionName: v.string(),
    programName: v.string(),
    country: v.string(),
    region: v.string(),
    degreeLevel: v.string(),
    broadCategory: v.string(),
    subCategory: v.string(),
  },
  handler: async (ctx, args) => {
    await requireTrackerModerator(ctx, args.trackerId);
    const aliases = await loadAliases(ctx);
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
    if (existing) {
      return { created: false as const, existingId: existing._id, programCanonicalKey: key };
    }

    const now = Date.now();
    const institutionSlug = resolveCanonicalInstitution(args.institutionName, aliases).slug;
    const existingInstitutionProgram = await ctx.db
      .query("community_programs")
      .withIndex("by_tracker_institution", (q) =>
        q.eq("tracker_id", args.trackerId).eq("institution_slug", institutionSlug)
      )
      .first();

    const baseSlug = slugifyCanonical(`${args.institutionName}-${args.programName}`);
    let slug = baseSlug;
    let slugSuffix = 2;
    while (
      await ctx.db
        .query("community_programs")
        .withIndex("by_tracker_slug", (q) =>
          q.eq("tracker_id", args.trackerId).eq("slug", slug)
        )
        .first()
    ) {
      slug = `${baseSlug}-${slugSuffix}`;
      slugSuffix += 1;
    }

    const id = await ctx.db.insert("community_programs", {
      tracker_id: args.trackerId,
      slug,
      institution_name: args.institutionName.trim(),
      institution_slug: institutionSlug,
      program_name: args.programName.trim(),
      program_canonical_key: key,
      country: args.country.trim(),
      region: args.region.trim(),
      degree_level: args.degreeLevel.trim(),
      broad_category: args.broadCategory.trim(),
      sub_category: args.subCategory.trim(),
      interviews_out: false,
      interview_verified: false,
      citizenship: "unknown",
      interview_format: "unknown",
      interview_round: "unknown",
      applied_count: 0,
      invite_count: 0,
      verification_source: "none",
      updated_at: now,
    });

    const tracker = await ctx.db.get(args.trackerId);
    if (tracker) {
      await ctx.db.patch(args.trackerId, {
        program_count: tracker.program_count + 1,
        institution_count: existingInstitutionProgram
          ? tracker.institution_count
          : tracker.institution_count + 1,
        updated_at: now,
      });
    }
    return { created: true as const, id, programCanonicalKey: key };
  },
});

/** Submits a new interview or schedule report into the moderation queue (auth required). */
export const submitReport = mutation({
  args: {
    trackerId: v.id("community_trackers"),
    programId: v.id("community_programs"),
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
    const user = await requireAuthenticatedIdentity(ctx);
    const program = await ctx.db.get(args.programId);
    if (!program || program.tracker_id !== args.trackerId) {
      throw new Error("Program does not belong to this board.");
    }
    const id = await ctx.db.insert("community_reports", {
      tracker_id: args.trackerId,
      program_id: args.programId,
      reporter_user_id: user.subject,
      report_type: args.reportType,
      citizenship: args.citizenship,
      interview_format: args.interviewFormat,
      interview_round: args.interviewRound,
      interview_dates_text: args.interviewDatesText?.trim() || undefined,
      receipt_date: args.receiptDate,
      notes: args.notes?.trim() || undefined,
      proof_storage_id: args.proofStorageId,
      status: "pending",
      created_at: Date.now(),
    });
    return { id };
  },
});

/** Moderator-only queue of pending reports for a board. */
export const listPendingReports = query({
  args: { trackerId: v.id("community_trackers") },
  handler: async (ctx, args) => {
    const user = await requireAuthenticatedIdentity(ctx);
    const tracker = await ctx.db.get(args.trackerId);
    if (!tracker) throw new Error("Board not found.");
    if (tracker.owner_user_id !== user.subject) {
      const member = await ctx.db
        .query("community_members")
        .withIndex("by_tracker_user", (q) =>
          q.eq("tracker_id", args.trackerId).eq("user_id", user.subject)
        )
        .first();
      if (!member || member.status !== "active") {
        throw new Error("Forbidden: moderator or owner role required.");
      }
    }

    const pending = await ctx.db
      .query("community_reports")
      .withIndex("by_tracker_status", (q) =>
        q.eq("tracker_id", args.trackerId).eq("status", "pending")
      )
      .collect();

    return await Promise.all(
      pending.map(async (r) => {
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
  },
});

/** Verifies or rejects a pending interview report and updates program + board counts atomically. */
export const verifyReport = mutation({
  args: {
    reportId: v.id("community_reports"),
    approve: v.boolean(),
  },
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report) throw new Error("Report not found.");
    if (report.status !== "pending") {
      throw new Error("Report has already been reviewed.");
    }
    const { user, tracker } = await requireTrackerModerator(ctx, report.tracker_id);

    const now = Date.now();
    await ctx.db.patch(args.reportId, {
      status: args.approve ? "verified" : "rejected",
      reviewed_by: user.subject,
      reviewed_at: now,
    });

    if (!args.approve) return { status: "rejected" as const };

    const program = await ctx.db.get(report.program_id);
    if (program) {
      const reportCit =
        report.citizenship === "domestic"
          ? "domestic_only"
          : report.citizenship === "international"
          ? "international_only"
          : "unknown";
      const nextCit = mergeCitizenship(program.citizenship, reportCit);

      const isInvite = report.report_type === "interview_invite";
      const nextInterviewsOut = isInvite ? true : program.interviews_out;
      const nextVerified = isInvite ? true : program.interview_verified;
      const nextInviteDate =
        isInvite &&
        (!program.interview_invite_date ||
          report.receipt_date > program.interview_invite_date)
          ? report.receipt_date
          : program.interview_invite_date;

      await ctx.db.patch(report.program_id, {
        interviews_out: nextInterviewsOut,
        interview_verified: nextVerified,
        interview_invite_date: nextInviteDate,
        interview_format: report.interview_format ?? program.interview_format,
        interview_round: report.interview_round ?? program.interview_round,
        interview_dates_text:
          report.interview_dates_text ?? program.interview_dates_text,
        citizenship: nextCit,
        verification_source: isInvite ? "community_mod" : program.verification_source,
        updated_at: now,
      });

      const deltaOut = !program.interviews_out && nextInterviewsOut ? 1 : 0;
      const deltaVerified =
        !(program.interviews_out && program.interview_verified) &&
        nextInterviewsOut &&
        nextVerified
          ? 1
          : 0;
      if (deltaOut > 0 || deltaVerified > 0) {
        await ctx.db.patch(tracker._id, {
          interviews_out_count: tracker.interviews_out_count + deltaOut,
          verified_count: tracker.verified_count + deltaVerified,
          updated_at: now,
        });
      }
    }

    return { status: "verified" as const };
  },
});

// ---------------------------------------------------------------------------
// Daily Google Sheets Sync & Source Citations
// ---------------------------------------------------------------------------

/** Public list of registered external source spreadsheets with latest sync status. */
export const listSources = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("community_sources").collect();
    return rows.map((r) => ({
      sourceId: r.source_id,
      title: r.title,
      sheetId: r.sheet_id,
      url: r.url,
      gid: r.gid,
      tabName: r.tab_name,
      level: r.level,
      cycle: r.cycle,
      kind: r.kind,
      enabled: r.enabled,
      syncStatus: r.sync_status,
      lastSyncedAt: r.last_synced_at,
      lastRowCount: r.last_row_count,
      lastError: r.last_error,
    }));
  },
});

export const getAliasesInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await loadAliases(ctx);
  },
});

export const getEnabledSourcesInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("community_sources")
      .withIndex("by_enabled", (q) => q.eq("enabled", true))
      .collect();
  },
});

/** Idempotent seed helper for registering active public spreadsheet sources. */
export const seedVerifiedSourcesInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let inserted = 0;
    for (const src of SHEET_SOURCES) {
      if (src.kind === "directory" || src.status !== "active") continue;
      const existing = await ctx.db
        .query("community_sources")
        .withIndex("by_source_id", (q) => q.eq("source_id", src.id))
        .first();
      if (existing) continue;
      await ctx.db.insert("community_sources", {
        source_id: src.id,
        title: src.title,
        sheet_id: src.sheetId,
        url: src.url,
        gid: src.gid,
        tab_name: src.tabName,
        level: src.level,
        cycle: src.cycle,
        kind: src.kind,
        header_row: src.schemaHints.headerRow,
        default_degree_group: src.schemaHints.defaultDegreeGroup,
        default_discipline_slug: src.schemaHints.defaultDisciplineSlug,
        institution_col_override: src.schemaHints.columnOverrides?.institution,
        program_col_override: src.schemaHints.columnOverrides?.program,
        trust_verified_column: Boolean(src.schemaHints.trustVerifiedColumn),
        sync_parser_version: 0,
        enabled: true,
        sync_status: "unchanged",
        created_at: now,
        updated_at: now,
      });
      inserted += 1;
    }
    return { inserted };
  },
});

export const recordSourceSyncInternal = internalMutation({
  args: {
    sourceDocId: v.id("community_sources"),
    syncStatus: v.union(
      v.literal("ok"),
      v.literal("unchanged"),
      v.literal("permission_locked"),
      v.literal("schema_changed"),
      v.literal("rate_limited"),
      v.literal("error")
    ),
    commitHash: v.optional(v.string()),
    parserVersion: v.optional(v.number()),
    lastRowCount: v.optional(v.number()),
    lastDedupedCount: v.optional(v.number()),
    lastInsertedCount: v.optional(v.number()),
    lastUpdatedCount: v.optional(v.number()),
    lastError: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const isSuccess = args.syncStatus === "ok" || args.syncStatus === "unchanged";
    const patch: Record<string, unknown> = {
      sync_status: args.syncStatus,
      last_attempted_at: now,
      last_error: isSuccess ? undefined : args.lastError,
      updated_at: now,
    };
    if (isSuccess) {
      patch.last_synced_at = now;
      if (args.commitHash !== undefined) patch.last_hash = args.commitHash;
      if (args.parserVersion !== undefined) patch.sync_parser_version = args.parserVersion;
      if (args.lastRowCount !== undefined) patch.last_row_count = args.lastRowCount;
      if (args.lastDedupedCount !== undefined) patch.last_deduped_count = args.lastDedupedCount;
      if (args.lastInsertedCount !== undefined) patch.last_inserted_count = args.lastInsertedCount;
      if (args.lastUpdatedCount !== undefined) patch.last_updated_count = args.lastUpdatedCount;
    }
    await ctx.db.patch(args.sourceDocId, patch);
  },
});

/** Recomputes board counters from ground-truth community_programs rows so totals can never drift. */
export const reconcileTrackerCountsInternal = internalMutation({
  args: { trackerIds: v.array(v.id("community_trackers")) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const uniqueIds = [...new Set(args.trackerIds)];
    for (const trackerId of uniqueIds) {
      const tracker = await ctx.db.get(trackerId);
      if (!tracker) continue;
      const programs = await ctx.db
        .query("community_programs")
        .withIndex("by_tracker", (q) => q.eq("tracker_id", trackerId))
        .collect();
      const insts = new Set(programs.map((p) => p.institution_slug));
      const interviewsOut = programs.filter((p) => p.interviews_out).length;
      const verified = programs.filter(
        (p) => p.interviews_out && p.interview_verified
      ).length;
      await ctx.db.patch(trackerId, {
        program_count: programs.length,
        institution_count: insts.size,
        interviews_out_count: interviewsOut,
        verified_count: verified,
        updated_at: now,
      });
    }
    return { reconciled: uniqueIds.length };
  },
});

export const upsertRoutedBatchInternal = internalMutation({
  args: {
    items: v.array(
      v.object({
        targetCanonicalKey: v.string(),
        targetLevel: v.union(v.literal("graduate"), v.literal("undergraduate")),
        targetDisciplineSlug: v.string(),
        targetDisciplineLabel: v.string(),
        targetDegreeGroup: v.string(),
        targetDegreeLabel: v.string(),
        cycle: v.string(),
        institutionName: v.string(),
        institutionSlug: v.string(),
        programName: v.string(),
        programCanonicalKey: v.string(),
        interviewsOut: v.boolean(),
        interviewVerified: v.boolean(),
        interviewInviteDate: v.optional(v.string()),
        interviewDatesText: v.optional(v.string()),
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
        citizenship: v.union(
          v.literal("domestic_only"),
          v.literal("international_only"),
          v.literal("both"),
          v.literal("unknown")
        ),
        contactMethod: v.optional(v.string()),
        notes: v.optional(v.string()),
        source: v.object({
          source_id: v.string(),
          source_title: v.string(),
          source_url: v.string(),
          source_tab: v.optional(v.string()),
          sheet_id: v.optional(v.string()),
          cycle: v.string(),
          last_synced_at: v.optional(v.string()),
        }),
      })
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    let inserted = 0;
    let updated = 0;
    const touchedTrackerIds = new Set<Id<"community_trackers">>();
    const trackerCache = new Map<string, Id<"community_trackers">>();

    for (const item of args.items) {
      let trackerId = trackerCache.get(item.targetCanonicalKey);
      if (!trackerId) {
        const existingTracker = await ctx.db
          .query("community_trackers")
          .withIndex("by_canonical_key", (q) =>
            q.eq("canonical_key", item.targetCanonicalKey)
          )
          .first();
        if (existingTracker) {
          trackerId = existingTracker._id;
        } else {
          const degreeSlug = slugifyCanonical(item.targetDegreeGroup);
          const prefix = item.targetLevel === "undergraduate" ? "ug-" : "";
          const baseSlug = slugifyCanonical(
            `${prefix}${item.targetDisciplineSlug}-${degreeSlug}`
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
          trackerId = await ctx.db.insert("community_trackers", {
            slug,
            canonical_key: item.targetCanonicalKey,
            name: `${item.targetDisciplineLabel} ${item.targetDegreeLabel}`,
            short_name: `${item.targetDisciplineLabel} ${item.targetDegreeLabel}`.slice(0, 32),
            level: item.targetLevel,
            discipline_slug: item.targetDisciplineSlug,
            discipline_label: item.targetDisciplineLabel,
            degree_group: degreeSlug,
            degree_label: item.targetDegreeLabel,
            cycle: item.cycle,
            description: `Interview-only ${item.cycle} board routed automatically from cited public spreadsheets.`,
            enabled_modules: ["programs", "categories", "timeline"],
            status: "active",
            owner_user_id: "system:sheet-sync",
            program_count: 0,
            institution_count: 0,
            interviews_out_count: 0,
            verified_count: 0,
            created_at: now,
            updated_at: now,
          });
        }
        trackerCache.set(item.targetCanonicalKey, trackerId);
      }
      touchedTrackerIds.add(trackerId);

      const existing = await ctx.db
        .query("community_programs")
        .withIndex("by_tracker_program_key", (q) =>
          q
            .eq("tracker_id", trackerId)
            .eq("program_canonical_key", item.programCanonicalKey)
        )
        .first();

      if (!existing) {
        const baseProgSlug = slugifyCanonical(`${item.institutionName}-${item.programName}`);
        let progSlug = baseProgSlug;
        let progSuffix = 2;
        while (
          await ctx.db
            .query("community_programs")
            .withIndex("by_tracker_slug", (q) =>
              q.eq("tracker_id", trackerId).eq("slug", progSlug)
            )
            .first()
        ) {
          progSlug = `${baseProgSlug}-${progSuffix}`;
          progSuffix += 1;
        }

        await ctx.db.insert("community_programs", {
          tracker_id: trackerId,
          slug: progSlug,
          institution_name: item.institutionName,
          institution_slug: item.institutionSlug,
          program_name: item.programName,
          program_canonical_key: item.programCanonicalKey,
          country: "Unknown",
          region: "Unknown",
          degree_level: item.targetDegreeLabel,
          broad_category: item.targetDisciplineLabel,
          sub_category: item.programName,
          interviews_out: item.interviewsOut,
          interview_verified: item.interviewsOut && item.interviewVerified,
          interview_invite_date: item.interviewInviteDate,
          citizenship: item.citizenship,
          interview_format: item.interviewFormat,
          interview_round: item.interviewRound,
          interview_dates_text: item.interviewDatesText,
          contact_method: item.contactMethod,
          notes: item.notes,
          applied_count: 0,
          invite_count: 0,
          verification_source:
            item.interviewsOut && item.interviewVerified ? "sheet" : "none",
          last_seen_in_source_at: now,
          missing_from_source: false,
          source_citations: [item.source],
          updated_at: now,
        });
        inserted += 1;
        continue;
      }

      // Commutative merge preserving moderator-verified fields & unioning citations/citizenship
      const merged = mergeProgramSignals(
        {
          interviewsOut: existing.interviews_out,
          interviewVerified: existing.interview_verified,
          interviewInviteDate: existing.interview_invite_date,
          interviewDatesText: existing.interview_dates_text,
          interviewFormat: existing.interview_format,
          interviewRound: existing.interview_round,
          citizenship: existing.citizenship,
          contactMethod: existing.contact_method,
          notes: existing.notes,
          verificationSource: existing.verification_source,
        },
        {
          interviewsOut: item.interviewsOut,
          interviewVerified: item.interviewVerified,
          interviewInviteDate: item.interviewInviteDate,
          interviewDatesText: item.interviewDatesText,
          interviewFormat: item.interviewFormat,
          interviewRound: item.interviewRound,
          citizenship: item.citizenship,
          contactMethod: item.contactMethod,
          notes: item.notes,
        }
      );

      const existingCitations = existing.source_citations ?? [];
      const mergedCitations = [
        ...existingCitations.filter((c) => c.source_id !== item.source.source_id),
        item.source,
      ];

      await ctx.db.patch(existing._id, {
        interviews_out: merged.interviewsOut,
        interview_verified: merged.interviewVerified,
        interview_invite_date: merged.interviewInviteDate,
        interview_format: merged.interviewFormat,
        interview_round: merged.interviewRound,
        citizenship: merged.citizenship,
        interview_dates_text: merged.interviewDatesText,
        contact_method: merged.contactMethod,
        notes: merged.notes,
        verification_source: merged.verificationSource,
        last_seen_in_source_at: now,
        missing_from_source: false,
        source_citations: mergedCitations,
        updated_at: now,
      });
      updated += 1;
    }

    return { inserted, updated, touchedTrackerIds: [...touchedTrackerIds] };
  },
});

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Daily cron entry point: fetches each enabled public Google Sheet as lightweight CSV,
 * hashes to skip unchanged sheets, routes mixed rows into canonical boards, and preserves
 * source citations on every program.
 */
export const runDailySync = internalAction({
  args: {},
  handler: async (ctx) => {
    const [sources, aliases] = await Promise.all([
      ctx.runQuery(internal.communities.getEnabledSourcesInternal, {}),
      ctx.runQuery(internal.communities.getAliasesInternal, {}),
    ]);
    const todayIso = new Date().toISOString().slice(0, 10);

    for (const src of sources) {
      if (src.kind === "directory") continue;

      const exportUrl = buildCsvExportUrl({
        sheetId: src.sheet_id,
        gid: src.gid,
        tabName: src.tab_name,
      });

      try {
        const res = await fetch(exportUrl, {
          redirect: "follow",
          headers: { Accept: "text/csv,text/plain;q=0.9,*/*;q=0.1" },
        });
        if (res.status === 401 || res.status === 403) {
          await ctx.runMutation(internal.communities.recordSourceSyncInternal, {
            sourceDocId: src._id,
            syncStatus: "permission_locked",
            lastError: `HTTP ${res.status}: sheet is no longer publicly readable`,
          });
          continue;
        }
        if (res.status === 429) {
          await ctx.runMutation(internal.communities.recordSourceSyncInternal, {
            sourceDocId: src._id,
            syncStatus: "rate_limited",
            lastError: "HTTP 429: rate limited by Google Sheets",
          });
          continue;
        }
        if (!res.ok) {
          await ctx.runMutation(internal.communities.recordSourceSyncInternal, {
            sourceDocId: src._id,
            syncStatus: "error",
            lastError: `HTTP ${res.status}`,
          });
          continue;
        }

        const csv = await res.text();
        if (csv.trimStart().startsWith("<!DOCTYPE html") || csv.trimStart().startsWith("<html")) {
          await ctx.runMutation(internal.communities.recordSourceSyncInternal, {
            sourceDocId: src._id,
            syncStatus: "permission_locked",
            lastError: "Received HTML login/redirect page instead of CSV export",
          });
          continue;
        }

        const hash = await sha256Hex(csv);
        const parserCurrent = (src.sync_parser_version ?? 0) === SYNC_PARSER_VERSION;
        if (parserCurrent && src.last_hash && src.last_hash === hash) {
          await ctx.runMutation(internal.communities.recordSourceSyncInternal, {
            sourceDocId: src._id,
            syncStatus: "unchanged",
            commitHash: hash,
            parserVersion: SYNC_PARSER_VERSION,
          });
          continue;
        }

        const columnOverrides: SheetSourceEntry["schemaHints"]["columnOverrides"] = {};
        if (src.institution_col_override !== undefined) {
          columnOverrides.institution = src.institution_col_override;
        }
        if (src.program_col_override !== undefined) {
          columnOverrides.program = src.program_col_override;
        }

        const sourceDef: SheetSourceEntry = {
          id: src.source_id,
          title: src.title,
          shortTitle: src.title,
          sheetId: src.sheet_id,
          url: src.url,
          gid: src.gid,
          tabName: src.tab_name,
          level: src.level,
          cycle: src.cycle,
          kind: src.kind,
          status: "active",
          verifiedReadable: true,
          syncFrequency: "daily",
          schemaHints: {
            headerRow: src.header_row,
            defaultLevel: src.level === "undergraduate" ? "undergraduate" : "graduate",
            defaultDegreeGroup: src.default_degree_group,
            defaultDisciplineSlug: src.default_discipline_slug,
            columnOverrides,
            trustVerifiedColumn: src.trust_verified_column ?? false,
          },
        };

        const parsed = parseAndRouteSheetCsv(csv, sourceDef, aliases, todayIso);
        if (parsed.columnMap.institution === undefined && parsed.columnMap.program === undefined) {
          await ctx.runMutation(internal.communities.recordSourceSyncInternal, {
            sourceDocId: src._id,
            syncStatus: "schema_changed",
            lastError: `Could not locate institution/program column in headers: ${parsed.headers.slice(0, 8).join(" | ")}`,
          });
          continue;
        }

        const CHUNK = 100;
        let totalInserted = 0;
        let totalUpdated = 0;
        const touchedTrackerIds = new Set<Id<"community_trackers">>();

        for (let i = 0; i < parsed.routed.length; i += CHUNK) {
          const slice = parsed.routed.slice(i, i + CHUNK).map((item) => ({
            ...item,
            source: {
              source_id: item.source.sourceId,
              source_title: item.source.sourceTitle,
              source_url: item.source.sourceUrl,
              source_tab: item.source.sourceTab,
              sheet_id: item.source.sheetId,
              cycle: item.source.cycle,
              last_synced_at: item.source.lastSyncedAt,
            },
          }));
          const batchRes = await ctx.runMutation(
            internal.communities.upsertRoutedBatchInternal,
            { items: slice }
          );
          totalInserted += batchRes.inserted;
          totalUpdated += batchRes.updated;
          for (const id of batchRes.touchedTrackerIds) touchedTrackerIds.add(id);
        }

        if (touchedTrackerIds.size > 0) {
          await ctx.runMutation(internal.communities.reconcileTrackerCountsInternal, {
            trackerIds: [...touchedTrackerIds],
          });
        }

        await ctx.runMutation(internal.communities.recordSourceSyncInternal, {
          sourceDocId: src._id,
          syncStatus: "ok",
          commitHash: hash,
          parserVersion: SYNC_PARSER_VERSION,
          lastRowCount: parsed.routed.length,
          lastDedupedCount: parsed.dedupedWithinSourceCount,
          lastInsertedCount: totalInserted,
          lastUpdatedCount: totalUpdated,
        });
      } catch (err) {
        await ctx.runMutation(internal.communities.recordSourceSyncInternal, {
          sourceDocId: src._id,
          syncStatus: "error",
          lastError: err instanceof Error ? err.message : String(err),
        });
      }
    }
  },
});

import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { requireAuthenticatedIdentity } from "./authHelpers";

const SYNC_STALE_MS = 4 * 60 * 60 * 1000; // 4 hours (matches scheduled cron)
const SYNC_LOCK_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
const DISCOVERY_STALE_MS = 12 * 60 * 60 * 1000; // 12 hours
const INACTIVE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // prune closed openings after 7 days
const MAX_CONSECUTIVE_FAILURES = 5;

const providerValidator = v.union(
  v.literal("greenhouse"),
  v.literal("workday"),
  v.literal("lever"),
  v.literal("ashby"),
  v.literal("smartrecruiters"),
  v.literal("workable")
);

const boardSourceValidator = v.union(
  v.literal("seed"),
  v.literal("auto_aerospace"),
  v.literal("hn"),
  v.literal("listings"),
  v.literal("search_probe")
);

const roleTypeValidator = v.union(
  v.literal("internship"),
  v.literal("fulltime")
);

export function inferRoleType(title: string): "internship" | "fulltime" {
  return /\b(?:intern|internship|co-op|coop)\b/i.test(title)
    ? "internship"
    : "fulltime";
}

function parsePublishedTs(raw?: string): number {
  if (!raw) return 0;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Single shared query powering the entire Discover page:
 * - Returns matching paginated openings (from full-text search index when `query` is provided,
 *   or from sorted timestamp index otherwise).
 * - Returns global sync state counters + active employers list in the same round-trip.
 */
export const searchOpenings = query({
  args: {
    query: v.optional(v.string()),
    employer: v.optional(v.string()),
    location: v.optional(v.string()),
    roleType: v.optional(
      v.union(v.literal("all"), v.literal("internship"), v.literal("fulltime"))
    ),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
    includeMeta: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const rawQuery = (args.query ?? "").trim();
    const employer = (args.employer ?? "").trim();
    const locationFilter = (args.location ?? "").trim().toLowerCase();
    const roleType = args.roleType ?? "all";
    const pageSize = Math.max(1, Math.min(96, Math.floor(args.pageSize ?? 24)));
    const page = Math.max(1, Math.floor(args.page ?? 1));
    const offset = (page - 1) * pageSize;

    const syncState = await ctx.db
      .query("discover_sync_state")
      .withIndex("by_key", (q) => q.eq("key", "global"))
      .first();

    // Bounded read to stay well inside Convex limits while supporting smooth pagination
    const scanCap = Math.min(1200, Math.max(offset + pageSize + 1, 240));
    let candidates;

    if (rawQuery.length > 0) {
      candidates = await ctx.db
        .query("discover_openings")
        .withSearchIndex("search_openings", (q) => {
          let builder = q.search("search_text", rawQuery).eq("is_active", true);
          if (roleType !== "all") {
            builder = builder.eq("role_type", roleType);
          }
          if (employer) {
            builder = builder.eq("employer", employer);
          }
          return builder;
        })
        .take(scanCap);
    } else if (employer) {
      const rows = await ctx.db
        .query("discover_openings")
        .withIndex("by_active_employer_published", (q) =>
          q.eq("is_active", true).eq("employer", employer)
        )
        .order("desc")
        .take(scanCap);
      candidates =
        roleType === "all" ? rows : rows.filter((r) => r.role_type === roleType);
    } else if (roleType !== "all") {
      candidates = await ctx.db
        .query("discover_openings")
        .withIndex("by_active_role_published", (q) =>
          q.eq("is_active", true).eq("role_type", roleType)
        )
        .order("desc")
        .take(scanCap);
    } else {
      candidates = await ctx.db
        .query("discover_openings")
        .withIndex("by_active_published", (q) => q.eq("is_active", true))
        .order("desc")
        .take(scanCap);
    }

    const filtered = locationFilter
      ? candidates.filter((r) =>
          r.location.toLowerCase().includes(locationFilter)
        )
      : candidates;

    const slice = filtered.slice(offset, offset + pageSize);
    const hasMore = filtered.length > offset + pageSize;

    // Lightweight employer list from discover_boards (only ~60-150 docs instead of scanning all jobs)
    let employers: Array<{ name: string; count: number; domain?: string }> = [];
    if (args.includeMeta !== false) {
      const activeBoards = await ctx.db
        .query("discover_boards")
        .withIndex("by_active_synced", (q) => q.eq("active", true))
        .collect();
      const byName = new Map<string, { name: string; count: number; domain?: string }>();
      for (const board of activeBoards) {
        if (board.openings_count <= 0) continue;
        const prev = byName.get(board.label);
        if (prev) {
          prev.count += board.openings_count;
          if (!prev.domain && board.domain) prev.domain = board.domain;
        } else {
          byName.set(board.label, {
            name: board.label,
            count: board.openings_count,
            domain: board.domain,
          });
        }
      }
      employers = [...byName.values()].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    }

    return {
      jobs: slice.map((row) => ({
        id: row.external_id,
        title: row.title,
        location: row.location,
        url: row.url,
        employer: row.employer,
        published: row.published,
        department: row.department,
        provider: row.provider,
        boardUrl: row.board_url,
        employerDomain: row.employer_domain,
        logoUrl: row.logo_url,
        compensation: row.compensation,
        employmentType: row.employment_type,
        workplaceType: row.workplace_type,
      })),
      page,
      pageSize,
      hasMore,
      matchedCount: filtered.length,
      matchedCapped: candidates.length >= scanCap,
      employers,
      stats: syncState
        ? {
            lastSyncAt: syncState.last_sync_at,
            lastDiscoveryAt: syncState.last_discovery_at,
            totalOpenings: syncState.total_openings,
            activeCompanies: syncState.active_companies,
            totalBoards: syncState.total_boards,
            internshipCount: syncState.internship_count,
            fulltimeCount: syncState.fulltime_count,
            syncing: syncState.syncing,
          }
        : {
            lastSyncAt: 0,
            lastDiscoveryAt: 0,
            totalOpenings: 0,
            activeCompanies: 0,
            totalBoards: 0,
            internshipCount: 0,
            fulltimeCount: 0,
            syncing: false,
          },
    };
  },
});

/**
 * Ensures the shared Discover index is warm without causing a thundering herd.
 * Safe for every client to call on mount: no-ops if synced within the last 30 minutes.
 */
export const ensureWarm = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedIdentity(ctx);
    const now = Date.now();
    const state = await ctx.db
      .query("discover_sync_state")
      .withIndex("by_key", (q) => q.eq("key", "global"))
      .first();

    if (!state) {
      await ctx.db.insert("discover_sync_state", {
        key: "global",
        last_sync_at: 0,
        last_discovery_at: 0,
        total_openings: 0,
        active_companies: 0,
        total_boards: 0,
        internship_count: 0,
        fulltime_count: 0,
        syncing: true,
        sync_started_at: now,
      });
      await ctx.scheduler.runAfter(0, internal.discoverSync.runScheduledSync, {});
      await ctx.scheduler.runAfter(0, internal.discoverSync.runBoardDiscovery, {});
      return { triggered: true };
    }

    const isLocked =
      state.syncing &&
      state.sync_started_at !== undefined &&
      now - state.sync_started_at < SYNC_LOCK_TIMEOUT_MS;
    const isSyncStale =
      state.last_sync_at === 0 || now - state.last_sync_at >= SYNC_STALE_MS;
    const isDiscoveryStale =
      state.last_discovery_at === 0 ||
      now - state.last_discovery_at >= DISCOVERY_STALE_MS;

    let triggered = false;
    if (!isLocked && isSyncStale) {
      await ctx.db.patch(state._id, { syncing: true, sync_started_at: now });
      await ctx.scheduler.runAfter(0, internal.discoverSync.runScheduledSync, {});
      triggered = true;
    }
    if (isDiscoveryStale) {
      await ctx.db.patch(state._id, { last_discovery_at: now });
      await ctx.scheduler.runAfter(0, internal.discoverSync.runBoardDiscovery, {});
      triggered = true;
    }

    return { triggered };
  },
});

export const seedBoardsInternal = internalMutation({
  args: {
    boards: v.array(
      v.object({
        url: v.string(),
        provider: providerValidator,
        label: v.string(),
        domain: v.optional(v.string()),
        source: boardSourceValidator,
      })
    ),
  },
  handler: async (ctx, args) => {
    let inserted = 0;
    for (const board of args.boards) {
      const existing = await ctx.db
        .query("discover_boards")
        .withIndex("by_url", (q) => q.eq("url", board.url))
        .first();
      if (existing) {
        if (!existing.domain && board.domain) {
          await ctx.db.patch(existing._id, { domain: board.domain });
        }
        continue;
      }
      await ctx.db.insert("discover_boards", {
        url: board.url,
        provider: board.provider,
        label: board.label,
        domain: board.domain,
        source: board.source,
        active: true,
        last_synced_at: 0,
        last_sync_ok: false,
        openings_count: 0,
        fail_count: 0,
      });
      inserted += 1;
    }
    return { inserted };
  },
});

export const getBoardsDueForSync = internalQuery({
  args: { limit: v.number(), olderThanMs: v.number() },
  handler: async (ctx, args) => {
    const cutoff = Date.now() - args.olderThanMs;
    const rows = await ctx.db
      .query("discover_boards")
      .withIndex("by_active_synced", (q) =>
        q.eq("active", true).lt("last_synced_at", cutoff)
      )
      .order("asc")
      .take(Math.max(1, Math.min(20, args.limit)));
    return rows.map((r) => ({
      url: r.url,
      provider: r.provider,
      label: r.label,
      domain: r.domain,
    }));
  },
});

export const getExistingBoardUrls = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("discover_boards").collect();
    return rows.map((r) => r.url.toLowerCase());
  },
});

export const upsertBoardOpeningsChunk = internalMutation({
  args: {
    boardUrl: v.string(),
    runStartedAt: v.number(),
    jobs: v.array(
      v.object({
        url: v.string(),
        external_id: v.string(),
        provider: providerValidator,
        title: v.string(),
        employer: v.string(),
        location: v.string(),
        department: v.optional(v.string()),
        published: v.optional(v.string()),
        employer_domain: v.optional(v.string()),
        logo_url: v.optional(v.string()),
        compensation: v.optional(v.string()),
        employment_type: v.optional(v.string()),
        workplace_type: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    for (const job of args.jobs) {
      const role_type = inferRoleType(job.title);
      const published_ts = parsePublishedTs(job.published) || args.runStartedAt;
      const search_text = [
        job.title,
        job.employer,
        job.location,
        job.department ?? "",
      ]
        .join(" ")
        .trim();

      const existing = await ctx.db
        .query("discover_openings")
        .withIndex("by_url", (q) => q.eq("url", job.url))
        .first();

      const payload = {
        url: job.url,
        external_id: job.external_id,
        board_url: args.boardUrl,
        provider: job.provider,
        title: job.title,
        employer: job.employer,
        location: job.location,
        department: job.department,
        published: job.published,
        published_ts,
        employer_domain: job.employer_domain,
        logo_url: job.logo_url,
        compensation: job.compensation,
        employment_type: job.employment_type,
        workplace_type: job.workplace_type,
        role_type,
        search_text,
        is_active: true,
        synced_at: args.runStartedAt,
      };

      if (existing) {
        const unchanged =
          existing.is_active === true &&
          existing.external_id === payload.external_id &&
          existing.board_url === payload.board_url &&
          existing.provider === payload.provider &&
          existing.title === payload.title &&
          existing.employer === payload.employer &&
          existing.location === payload.location &&
          (existing.department ?? undefined) === payload.department &&
          (existing.published ?? undefined) === payload.published &&
          (existing.employer_domain ?? undefined) === payload.employer_domain &&
          (existing.logo_url ?? undefined) === payload.logo_url &&
          (existing.compensation ?? undefined) === payload.compensation &&
          (existing.employment_type ?? undefined) === payload.employment_type &&
          (existing.workplace_type ?? undefined) === payload.workplace_type &&
          existing.role_type === payload.role_type;

        if (!unchanged) {
          await ctx.db.patch(existing._id, payload);
        }
      } else {
        await ctx.db.insert("discover_openings", payload);
      }
    }
    return { upserted: args.jobs.length };
  },
});

export const finalizeBoardSync = internalMutation({
  args: {
    boardUrl: v.string(),
    runStartedAt: v.number(),
    ok: v.boolean(),
    openingsCount: v.number(),
    totalAvailable: v.optional(v.number()),
    seenUrls: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const board = await ctx.db
      .query("discover_boards")
      .withIndex("by_url", (q) => q.eq("url", args.boardUrl))
      .first();
    if (!board) return;

    if (args.ok) {
      const seenSet = args.seenUrls ? new Set(args.seenUrls) : null;
      const pruneCutoff = args.runStartedAt - INACTIVE_RETENTION_MS;
      const boardJobs = await ctx.db
        .query("discover_openings")
        .withIndex("by_board", (q) => q.eq("board_url", args.boardUrl))
        .collect();

      let activeCount = 0;
      let internshipCount = 0;
      let fulltimeCount = 0;
      let deletedCount = 0;

      for (const job of boardJobs) {
        const stillPresent = seenSet
          ? seenSet.has(job.url)
          : job.synced_at >= args.runStartedAt;

        if (!stillPresent) {
          if (job.is_active) {
            await ctx.db.patch(job._id, {
              is_active: false,
              synced_at: args.runStartedAt,
            });
          } else if (job.synced_at < pruneCutoff && deletedCount < 200) {
            await ctx.db.delete(job._id);
            deletedCount += 1;
          }
        } else {
          if (!job.is_active) {
            await ctx.db.patch(job._id, {
              is_active: true,
              synced_at: args.runStartedAt,
            });
          }
          activeCount += 1;
          if (job.role_type === "internship") internshipCount += 1;
          else fulltimeCount += 1;
        }
      }

      await ctx.db.patch(board._id, {
        last_synced_at: args.runStartedAt,
        last_sync_ok: true,
        openings_count: activeCount || args.openingsCount,
        internship_count: internshipCount,
        fulltime_count: fulltimeCount,
        total_available: args.totalAvailable,
        fail_count: 0,
      });
    } else {
      const nextFail = board.fail_count + 1;
      await ctx.db.patch(board._id, {
        last_synced_at: args.runStartedAt,
        last_sync_ok: false,
        fail_count: nextFail,
        active: nextFail < MAX_CONSECUTIVE_FAILURES,
      });
    }
  },
});

export const finishSyncCycle = internalMutation({
  args: {
    markDone: v.boolean(),
    lastDiscoveryAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const activeBoards = await ctx.db
      .query("discover_boards")
      .withIndex("by_active_synced", (q) => q.eq("active", true))
      .collect();

    const totalBoards = activeBoards.length;
    const activeCompanies = activeBoards.filter((b) => b.openings_count > 0).length;
    const totalOpenings = activeBoards.reduce((sum, b) => sum + b.openings_count, 0);
    const internshipCount = activeBoards.reduce(
      (sum, b) => sum + (b.internship_count ?? 0),
      0
    );
    const fulltimeCount = Math.max(0, totalOpenings - internshipCount);

    const state = await ctx.db
      .query("discover_sync_state")
      .withIndex("by_key", (q) => q.eq("key", "global"))
      .first();

    const patch = {
      total_boards: totalBoards,
      active_companies: activeCompanies,
      total_openings: totalOpenings,
      internship_count: internshipCount,
      fulltime_count: fulltimeCount,
      last_sync_at: now,
      ...(args.markDone ? { syncing: false, sync_started_at: undefined } : {}),
      ...(args.lastDiscoveryAt !== undefined
        ? { last_discovery_at: args.lastDiscoveryAt }
        : {}),
    };

    if (state) {
      await ctx.db.patch(state._id, patch);
    } else {
      await ctx.db.insert("discover_sync_state", {
        key: "global",
        last_discovery_at: args.lastDiscoveryAt ?? 0,
        syncing: !args.markDone,
        ...patch,
      });
    }
  },
});

export const setSyncFlag = internalMutation({
  args: { syncing: v.boolean() },
  handler: async (ctx, args) => {
    const state = await ctx.db
      .query("discover_sync_state")
      .withIndex("by_key", (q) => q.eq("key", "global"))
      .first();
    if (state) {
      await ctx.db.patch(state._id, {
        syncing: args.syncing,
        sync_started_at: args.syncing ? Date.now() : undefined,
      });
    }
  },
});

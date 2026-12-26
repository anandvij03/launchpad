import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";
import {
  ALL_DIRECTORY_BOARDS,
  buildEmployerLogoUrl,
  loadBoardOpenings,
  parseBoardUrl,
  resolveEmployerDomain,
  type Opening,
} from "../lib/jobBoards";
import {
  AEROSPACE_AUTO_PROBE_COMPANIES,
  discoverFromHackerNews,
  discoverFromListingsFeeds,
  probeCompaniesOnAts,
} from "../lib/boardDiscovery";

const SYNC_BATCH_SIZE = 6;
const UPSERT_CHUNK_SIZE = 150;
const BOARD_REFRESH_AGE_MS = 4 * 60 * 60 * 1000;
const MAX_WORKDAY_PAGES_PER_BOARD = 8; // Up to 160 newest postings per giant Workday enterprise per cycle
const MAX_SR_PAGES_PER_BOARD = 4; // Up to 400 postings per SmartRecruiters board per cycle

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function fetchFullBoardJobs(
  board: { url: string; label: string; domain?: string },
  signal: AbortSignal
): Promise<{ jobs: Opening[]; totalAvailable?: number }> {
  const target = parseBoardUrl(board.url);
  const allJobs: Opening[] = [];
  let offset = 0;
  let knownTotal: number | undefined = undefined;

  const isPagedProvider =
    target.provider === "workday" || target.provider === "smartrecruiters";
  const maxPages =
    target.provider === "workday"
      ? MAX_WORKDAY_PAGES_PER_BOARD
      : target.provider === "smartrecruiters"
        ? MAX_SR_PAGES_PER_BOARD
        : 1;
  const pageLimit =
    target.provider === "workday"
      ? 20
      : target.provider === "smartrecruiters"
        ? 100
        : undefined; // Greenhouse, Ashby, Workable, Lever return full lists in one request

  for (let page = 0; page < maxPages; page += 1) {
    const res = await loadBoardOpenings(board.url, signal, {
      label: board.label,
      offset,
      limit: pageLimit,
      knownTotal,
    });
    allJobs.push(...res.jobs);
    if (res.totalAvailable !== undefined) knownTotal = res.totalAvailable;
    if (!isPagedProvider || !res.hasMore || res.nextOffset <= offset) break;
    offset = res.nextOffset;
  }

  // Dedupe by URL
  const byUrl = new Map<string, Opening>();
  for (const job of allJobs) {
    if (byUrl.has(job.url)) continue;
    const domain =
      job.employerDomain ||
      board.domain ||
      resolveEmployerDomain(job.employer, target.canonicalUrl, job.url);
    byUrl.set(job.url, {
      ...job,
      employerDomain: domain,
      logoUrl: job.logoUrl || buildEmployerLogoUrl(domain),
    });
  }

  return { jobs: [...byUrl.values()], totalAvailable: knownTotal };
}

export const runScheduledSync = internalAction({
  args: {},
  handler: async (ctx) => {
    await ctx.runMutation(internal.discover.seedBoardsInternal, {
      boards: ALL_DIRECTORY_BOARDS.map((b) => ({
        url: b.url,
        provider: b.provider,
        label: b.label,
        domain: b.domain,
        source: "seed" as const,
      })),
    });
    await ctx.runMutation(internal.discover.setSyncFlag, { syncing: true });
    await ctx.scheduler.runAfter(0, internal.discoverSync.syncNextBatch, {
      round: 0,
    });
  },
});

export const syncNextBatch = internalAction({
  args: { round: v.number() },
  handler: async (ctx, args) => {
    const due = await ctx.runQuery(internal.discover.getBoardsDueForSync, {
      limit: SYNC_BATCH_SIZE,
      olderThanMs: BOARD_REFRESH_AGE_MS,
    });

    if (due.length === 0 || args.round >= 25) {
      await ctx.runMutation(internal.discover.finishSyncCycle, {
        markDone: true,
      });
      return;
    }

    const runStartedAt = Date.now();
    await Promise.allSettled(
      due.map(async (board) => {
        try {
          const signal = AbortSignal.timeout(12_000);
          const { jobs, totalAvailable } = await fetchFullBoardJobs(board, signal);
          const chunks = chunk(jobs, UPSERT_CHUNK_SIZE);
          for (const part of chunks) {
            await ctx.runMutation(internal.discover.upsertBoardOpeningsChunk, {
              boardUrl: board.url,
              runStartedAt,
              jobs: part.map((j) => ({
                url: j.url,
                external_id: String(j.id),
                provider: j.provider ?? board.provider,
                title: j.title,
                employer: j.employer,
                location: j.location,
                department: j.department,
                published: j.published,
                employer_domain: j.employerDomain,
                logo_url: j.logoUrl,
                compensation: j.compensation,
                employment_type: j.employmentType,
                workplace_type: j.workplaceType,
              })),
            });
          }
          await ctx.runMutation(internal.discover.finalizeBoardSync, {
            boardUrl: board.url,
            runStartedAt,
            ok: true,
            openingsCount: jobs.length,
            totalAvailable,
            seenUrls: jobs.map((j) => j.url),
          });
        } catch {
          await ctx.runMutation(internal.discover.finalizeBoardSync, {
            boardUrl: board.url,
            runStartedAt,
            ok: false,
            openingsCount: 0,
          });
        }
      })
    );

    // Periodically refresh summary counters from lightweight discover_boards rows
    if (args.round % 4 === 0) {
      await ctx.runMutation(internal.discover.finishSyncCycle, {
        markDone: false,
      });
    }

    // Schedule next batch immediately in the background
    await ctx.scheduler.runAfter(250, internal.discoverSync.syncNextBatch, {
      round: args.round + 1,
    });
  },
});

export const runBoardDiscovery = internalAction({
  args: {},
  handler: async (ctx) => {
    const existingList = await ctx.runQuery(
      internal.discover.getExistingBoardUrls,
      {}
    );
    const existingUrls = new Set<string>(existingList);
    const signal = AbortSignal.timeout(15_000);

    const [aeroBoards, hnBoards, listingBoards] = await Promise.all([
      probeCompaniesOnAts(AEROSPACE_AUTO_PROBE_COMPANIES.slice(0, 12), signal, {
        existingUrls,
      }).then((rows) => rows.map((r) => ({ ...r, source: "auto_aerospace" as const }))),
      discoverFromHackerNews(signal, { existingUrls, limit: 80 }).then((rows) =>
        rows.map((r) => ({ ...r, source: "hn" as const }))
      ),
      discoverFromListingsFeeds(signal, { existingUrls, limit: 120 }).then((rows) =>
        rows.map((r) => ({ ...r, source: "listings" as const }))
      ),
    ]);

    const merged = new Map<
      string,
      {
        url: string;
        provider: "greenhouse" | "workday" | "lever" | "ashby" | "smartrecruiters" | "workable";
        label: string;
        domain?: string;
        source: "auto_aerospace" | "hn" | "listings";
      }
    >();
    for (const board of [...aeroBoards, ...hnBoards, ...listingBoards]) {
      const key = board.url.toLowerCase();
      if (!merged.has(key)) {
        merged.set(key, {
          url: board.url,
          provider: board.provider,
          label: board.label,
          domain: board.domain,
          source: board.source,
        });
      }
    }

    if (merged.size > 0) {
      await ctx.runMutation(internal.discover.seedBoardsInternal, {
        boards: [...merged.values()],
      });
    }

    await ctx.runMutation(internal.discover.finishSyncCycle, {
      markDone: false,
      lastDiscoveryAt: Date.now(),
    });
  },
});

/**
 * On-demand shared company lookup: probes ATS endpoints once on the server,
 * stores any matching board in the shared registry, and indexes ALL its jobs
 * so every user benefits from the lookup immediately.
 */
export const probeAndIndexCompany = action({
  args: { companyName: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated: please sign in to search companies.");
    }
    const trimmed = args.companyName.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      return { added: [] as string[], indexedJobs: 0 };
    }

    const existingList = await ctx.runQuery(
      internal.discover.getExistingBoardUrls,
      {}
    );
    const existingUrls = new Set<string>(existingList);
    const signal = AbortSignal.timeout(12_000);

    const found = await probeCompaniesOnAts([trimmed], signal, { existingUrls });
    if (found.length === 0) {
      return { added: [] as string[], indexedJobs: 0 };
    }

    await ctx.runMutation(internal.discover.seedBoardsInternal, {
      boards: found.map((b) => ({
        url: b.url,
        provider: b.provider,
        label: b.label,
        domain: b.domain,
        source: "search_probe" as const,
      })),
    });

    const runStartedAt = Date.now();
    let totalJobs = 0;
    for (const board of found) {
      try {
        const { jobs, totalAvailable } = await fetchFullBoardJobs(board, signal);
        for (const part of chunk(jobs, UPSERT_CHUNK_SIZE)) {
          await ctx.runMutation(internal.discover.upsertBoardOpeningsChunk, {
            boardUrl: board.url,
            runStartedAt,
            jobs: part.map((j) => ({
              url: j.url,
              external_id: String(j.id),
              provider: j.provider ?? board.provider,
              title: j.title,
              employer: j.employer,
              location: j.location,
              department: j.department,
              published: j.published,
              employer_domain: j.employerDomain,
              logo_url: j.logoUrl,
              compensation: j.compensation,
              employment_type: j.employmentType,
              workplace_type: j.workplaceType,
            })),
          });
        }
        await ctx.runMutation(internal.discover.finalizeBoardSync, {
          boardUrl: board.url,
          runStartedAt,
          ok: true,
          openingsCount: jobs.length,
          totalAvailable,
          seenUrls: jobs.map((j) => j.url),
        });
        totalJobs += jobs.length;
      } catch {
        // Ignore single board failure during probe
      }
    }

    await ctx.runMutation(internal.discover.finishSyncCycle, {
      markDone: false,
    });

    return {
      added: found.map((b) => b.label),
      indexedJobs: totalJobs,
    };
  },
});

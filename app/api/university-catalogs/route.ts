import { withAuth } from "@workos-inc/authkit-nextjs";
import { unstable_cache } from "next/cache";
import {
  type CatalogEntry,
  type CatalogIndex,
  type CatalogLink,
  discoverCatalogs,
  searchCatalogPrograms,
  subjectDegrees,
} from "@/lib/universityCatalogs";

const SUCCESS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const EMPTY_CACHE_TTL_MS = 10 * 60 * 1000;
const SUBJECT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const MAX_GLOBAL_CRAWLS = 6;
const MAX_USER_CRAWLS = 2;
const MAX_INITIAL_PROGRAMS = 1000;

const getCachedCatalogsPersistent = unstable_cache(discoverCatalogs, ["program-catalog-index-v9"], { revalidate: 3600 });
const getCachedSubjectPersistent = unstable_cache(subjectDegrees, ["subject-degrees-v9"], { revalidate: 3600 });

const catalogCache = new Map<string, { value: CatalogIndex; expiresAt: number }>();
const catalogInFlight = new Map<string, Promise<CatalogIndex>>();
const subjectCache = new Map<string, { value: CatalogEntry[]; expiresAt: number }>();
const subjectInFlight = new Map<string, Promise<CatalogEntry[]>>();
const userActiveCrawls = new Map<string, number>();
let globalActiveCrawls = 0;

function readMemoryCache<T>(map: Map<string, { value: T; expiresAt: number }>, key: string): T | undefined {
  const hit = map.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt <= Date.now()) {
    map.delete(key);
    return undefined;
  }
  return hit.value;
}

function writeMemoryCache<T>(map: Map<string, { value: T; expiresAt: number }>, key: string, value: T, ttlMs: number) {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function acquireCrawlSlot(userId: string) {
  const current = userActiveCrawls.get(userId) ?? 0;
  if (globalActiveCrawls >= MAX_GLOBAL_CRAWLS || current >= MAX_USER_CRAWLS) return false;
  globalActiveCrawls++;
  userActiveCrawls.set(userId, current + 1);
  return true;
}

function releaseCrawlSlot(userId: string) {
  globalActiveCrawls = Math.max(0, globalActiveCrawls - 1);
  const current = (userActiveCrawls.get(userId) ?? 1) - 1;
  if (current <= 0) userActiveCrawls.delete(userId);
  else userActiveCrawls.set(userId, current);
}

async function getCatalogIndex(rorId: string, website: string, userId: string): Promise<CatalogIndex> {
  const cached = readMemoryCache(catalogCache, rorId);
  if (cached) return cached;

  // Coalesce concurrent requests for the same institution into a single crawl.
  const pending = catalogInFlight.get(rorId);
  if (pending) return pending;

  if (!acquireCrawlSlot(userId)) {
    throw Object.assign(Error("Too many concurrent catalog lookups"), { status: 429 });
  }

  const task = (async () => {
    try {
      const value = await getCachedCatalogsPersistent(website);
      const ttl = value.entries.length > 0 ? SUCCESS_CACHE_TTL_MS : EMPTY_CACHE_TTL_MS;
      writeMemoryCache(catalogCache, rorId, value, ttl);
      return value;
    } finally {
      releaseCrawlSlot(userId);
      catalogInFlight.delete(rorId);
    }
  })();
  catalogInFlight.set(rorId, task);
  return task;
}

async function getSubjectCoalesced(
  userId: string,
  url: string,
  level: string,
  department?: string,
  campus?: string
): Promise<CatalogEntry[]> {
  const key = JSON.stringify([level, url, department ?? "", campus ?? ""]);
  const cached = readMemoryCache(subjectCache, key);
  if (cached) return cached;
  const pending = subjectInFlight.get(key);
  if (pending) return pending;
  if (!acquireCrawlSlot(userId)) {
    throw Object.assign(Error("Too many concurrent catalog lookups"), { status: 429 });
  }
  const task = (async () => {
    try {
      const value = await getCachedSubjectPersistent(url, level, department, campus);
      writeMemoryCache(subjectCache, key, value, SUBJECT_CACHE_TTL_MS);
      return value;
    } finally {
      releaseCrawlSlot(userId);
      subjectInFlight.delete(key);
    }
  })();
  subjectInFlight.set(key, task);
  return task;
}

function summarizeInitialPrograms(entries: CatalogEntry[]): { programs: CatalogLink[]; subjectCount: number } {
  const seen = new Set<string>();
  const programs: CatalogLink[] = [];
  let subjectCount = 0;
  for (const entry of entries) {
    if (entry.kind === "subject") {
      subjectCount++;
      continue;
    }
    const key = entry.url + "\0" + entry.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (programs.length < MAX_INITIAL_PROGRAMS) {
      programs.push({ title: entry.title, url: entry.url, level: entry.level });
    }
  }
  return { programs, subjectCount };
}

export async function GET(request: Request) {
  const { user } = await withAuth();
  if (!user) return new Response(null, { status: 401 });
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  if (!id || !/^0[a-z0-9]{6}[0-9]{2}$/.test(id)) return new Response(null, { status: 400 });
  const query = params.get("q")?.trim().toLowerCase();

  try {
    let index = readMemoryCache(catalogCache, id);
    if (!index) {
      const record = await fetch(`https://api.ror.org/v2/organizations/${id}`, {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(5000),
      });
      if (!record.ok) throw Error("Institution lookup failed");
      const { links } = await record.json() as { links: { type: string; value: string }[] };
      const site = links.find(link => link.type === "website");
      if (!site) return Response.json({ catalogs: [], programs: [], subjectCount: 0, hasSubjects: false, partial: false });
      index = await getCatalogIndex(id, site.value, user.id);
    }

    if (!query || query.length < 2) {
      const { programs, subjectCount } = summarizeInitialPrograms(index.entries);
      return Response.json({
        catalogs: index.catalogs,
        programs,
        subjectCount,
        hasSubjects: subjectCount > 0,
        partial: index.partial,
      });
    }
    return Response.json(
      await searchCatalogPrograms(index, query, (url, level, dept, campus) =>
        getSubjectCoalesced(user.id, url, level, dept, campus)
      )
    );
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 429) {
      return Response.json({ error: "Too many lookups running right now. Please try again in a moment." }, { status: 429 });
    }
    return Response.json({ error: "Catalog lookup unavailable" }, { status: 502 });
  }
}

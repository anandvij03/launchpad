"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_PREFIX = "launchpad.community.watchlist.";
const EMPTY_SLUGS: string[] = [];

const listenersByKey = new Map<string, Set<() => void>>();
const cacheByKey = new Map<string, { raw: string | null; parsed: string[] }>();

function emit(storageKey: string) {
  const set = listenersByKey.get(storageKey);
  if (!set) return;
  for (const fn of set) fn();
}

function getSnapshot(storageKey: string): string[] {
  if (typeof window === "undefined") return EMPTY_SLUGS;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(storageKey);
  } catch {
    return EMPTY_SLUGS;
  }
  const cached = cacheByKey.get(storageKey);
  if (cached && cached.raw === raw) return cached.parsed;
  let parsed: string[] = EMPTY_SLUGS;
  if (raw) {
    try {
      const value = JSON.parse(raw);
      if (Array.isArray(value)) {
        parsed = value.filter((x): x is string => typeof x === "string");
      }
    } catch {
      parsed = EMPTY_SLUGS;
    }
  }
  cacheByKey.set(storageKey, { raw, parsed });
  return parsed;
}

function getServerSnapshot(): string[] {
  return EMPTY_SLUGS;
}

function subscribe(storageKey: string, callback: () => void) {
  let set = listenersByKey.get(storageKey);
  if (!set) {
    set = new Set();
    listenersByKey.set(storageKey, set);
  }
  set.add(callback);

  const onStorage = (e: StorageEvent) => {
    if (e.key === storageKey) callback();
  };
  window.addEventListener("storage", onStorage);

  return () => {
    set?.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Lightweight localStorage watchlist using useSyncExternalStore so:
 * - Anonymous viewers can pin the 8–15 programs they care about immediately.
 * - Changes stay in sync across every card & tab in real time.
 * - Zero SSR hydration mismatch or setState-in-effect warnings.
 */
export function useWatchlist(communityKey: string) {
  const storageKey = `${STORAGE_PREFIX}${communityKey}`;
  const slugs = useSyncExternalStore(
    useCallback((cb) => subscribe(storageKey, cb), [storageKey]),
    () => getSnapshot(storageKey),
    getServerSnapshot
  );

  const toggle = useCallback(
    (slug: string) => {
      const current = getSnapshot(storageKey);
      const next = current.includes(slug)
        ? current.filter((s) => s !== slug)
        : [...current, slug];
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore quota/storage errors
      }
      emit(storageKey);
    },
    [storageKey]
  );

  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors
    }
    emit(storageKey);
  }, [storageKey]);

  return {
    slugs,
    count: slugs.length,
    hydrated: true,
    has: (slug: string) => slugs.includes(slug),
    toggle,
    clear,
  };
}

"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  DownloadCloud,
  Globe,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { useFeedback } from "@/components/ui/feedback";
import { IndustryHeaderNav } from "@/components/industry/IndustryHeaderNav";
import { OpeningCards } from "@/components/industry/OpeningCards";
import { cn } from "@/lib/utils";
import {
  ALL_BOARD_PROVIDERS,
  ALL_DIRECTORY_BOARDS,
  BOARD_PROVIDER_META,
  CURATED_BOARD_PACKS,
  filterOpenings,
  parseBoardUrl,
  STARTER_JOB_BOARDS,
  type BoardProvider,
  type BoardStatus,
  type JobBoardConfig,
  type Opening,
} from "@/lib/jobBoards";

const BOARDS_STORAGE_KEY = "launchpad_discover_job_boards_v2";
const BOARDS_CHANGE_EVENT = "launchpad:discover-boards-change";
const BOARD_BATCH_SIZE = 4;
const INITIAL_AUTO_WAVES = 3;
const BOARD_PAGE_LIMIT = 20;
const MAX_MONITORED_BOARDS = 500;
const UI_PAGE_SIZE_OPTIONS = [24, 48, 96] as const;

function interleaveBoardsByProvider(boards: JobBoardConfig[]): JobBoardConfig[] {
  const buckets = new Map<BoardProvider, JobBoardConfig[]>();
  for (const p of ALL_BOARD_PROVIDERS) buckets.set(p, []);
  for (const board of boards) {
    buckets.get(board.provider)?.push(board);
  }
  const ordered: JobBoardConfig[] = [];
  const maxLen = Math.max(...ALL_BOARD_PROVIDERS.map((p) => buckets.get(p)?.length ?? 0), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const p of ALL_BOARD_PROVIDERS) {
      const candidate = buckets.get(p)?.[i];
      if (candidate) ordered.push(candidate);
    }
  }
  return ordered;
}

function chunkItems<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function mergeJobsNewestFirst(existing: Opening[], incoming: Opening[]): Opening[] {
  const map = new Map<string, Opening>();
  for (const job of existing) {
    map.set(job.url, job);
  }
  for (const job of incoming) {
    if (!map.has(job.url)) {
      map.set(job.url, job);
    }
  }
  return [...map.values()].sort((a, b) => {
    const ta = a.published ? Date.parse(a.published) : 0;
    const tb = b.published ? Date.parse(b.published) : 0;
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });
}

function mergeBoardStatuses(
  existing: BoardStatus[],
  incoming: BoardStatus[],
  accumulateCounts: boolean
): BoardStatus[] {
  const map = new Map<string, BoardStatus>();
  for (const status of existing) {
    map.set(status.url, status);
  }
  for (const status of incoming) {
    const prev = map.get(status.url);
    if (accumulateCounts && prev && prev.ok && status.ok) {
      map.set(status.url, {
        ...status,
        count: prev.count + status.count,
        totalAvailable: status.totalAvailable ?? prev.totalAvailable,
      });
    } else {
      map.set(status.url, status);
    }
  }
  return [...map.values()];
}

let cachedBoardsRaw: string | null = null;
let cachedBoardsVal: JobBoardConfig[] = STARTER_JOB_BOARDS;

function subscribeBoards(onStoreChange: () => void) {
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(BOARDS_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(BOARDS_CHANGE_EVENT, handler);
  };
}

function getBoardsSnapshot(): JobBoardConfig[] {
  try {
    const raw = localStorage.getItem(BOARDS_STORAGE_KEY);
    if (!raw) {
      cachedBoardsRaw = null;
      cachedBoardsVal = STARTER_JOB_BOARDS;
      return STARTER_JOB_BOARDS;
    }
    if (raw === cachedBoardsRaw) {
      return cachedBoardsVal;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      cachedBoardsRaw = raw;
      cachedBoardsVal = parsed;
      return cachedBoardsVal;
    }
  } catch {
    // ignore storage errors
  }
  return STARTER_JOB_BOARDS;
}

function persistBoards(boards: JobBoardConfig[]) {
  try {
    localStorage.setItem(BOARDS_STORAGE_KEY, JSON.stringify(boards));
    window.dispatchEvent(new Event(BOARDS_CHANGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export default function DiscoverPage() {
  const router = useRouter();
  const { toast } = useFeedback();

  const boards = useSyncExternalStore(
    subscribeBoards,
    getBoardsSnapshot,
    () => STARTER_JOB_BOARDS
  );

  const [providerFilter, setProviderFilter] = useState<"all" | BoardProvider>("all");
  const [employerFilter, setEmployerFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [query, setQuery] = useState("");
  const [appliedServerSearch, setAppliedServerSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [uiPageSize, setUiPageSize] = useState<number>(24);

  const [feedState, setFeedState] = useState<{
    key: string;
    waveCompleted: number;
    waveTotal: number;
    jobs: Opening[];
    boardStatuses: BoardStatus[];
    error: string | null;
  }>({
    key: "",
    waveCompleted: 0,
    waveTotal: 0,
    jobs: [],
    boardStatuses: [],
    error: null,
  });
  const [loadingMode, setLoadingMode] = useState<"idle" | "more" | "all">("idle");
  const [refreshTick, setRefreshTick] = useState(0);
  const sweepAbortRef = useRef<AbortController | null>(null);

  // Manage company boards & auto-discover state
  const [boardsModalOpen, setBoardsModalOpen] = useState(false);
  const [newBoardUrl, setNewBoardUrl] = useState("");
  const [newBoardLabel, setNewBoardLabel] = useState("");
  const [addBoardError, setAddBoardError] = useState<string | null>(null);
  const [probeInput, setProbeInput] = useState("");
  const [discoveringMode, setDiscoveringMode] = useState<"idle" | "community" | "probe">("idle");

  const requestKey = useMemo(
    () => `${boards.map((b) => b.url).join("|")}::${appliedServerSearch}::${refreshTick}`,
    [boards, appliedServerSearch, refreshTick]
  );

  const isLoading = feedState.key !== requestKey;
  const isStreamingWaves =
    feedState.key === requestKey &&
    feedState.waveTotal > 0 &&
    feedState.waveCompleted < feedState.waveTotal;
  const jobs = feedState.jobs;
  const boardStatuses = feedState.boardStatuses;
  const loadError = feedState.error;

  useEffect(() => {
    sweepAbortRef.current?.abort();
    const controller = new AbortController();
    let cancelled = false;
    const allBatches = chunkItems(interleaveBoardsByProvider(boards), BOARD_BATCH_SIZE);
    const initialBatches = allBatches.slice(0, INITIAL_AUTO_WAVES);

    (async () => {
      let accJobs: Opening[] = [];
      let accStatuses: BoardStatus[] = [];

      try {
        for (let i = 0; i < initialBatches.length; i += 1) {
          if (cancelled || controller.signal.aborted) return;
          const batch = initialBatches[i];
          const response = await fetch("/api/job-boards", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              boards: batch.map((b) => ({ id: b.id, url: b.url, label: b.label, offset: 0 })),
              limit: BOARD_PAGE_LIMIT,
              searchText: appliedServerSearch,
            }),
            signal: controller.signal,
          });
          const payload = await response.json();
          if (!response.ok) {
            throw new Error(payload?.error || "Could not load job boards.");
          }
          if (cancelled || controller.signal.aborted) return;
          accJobs = mergeJobsNewestFirst(
            accJobs,
            Array.isArray(payload.jobs) ? payload.jobs : []
          );
          accStatuses = mergeBoardStatuses(
            accStatuses,
            Array.isArray(payload.boardStatuses) ? payload.boardStatuses : [],
            false
          );
          setFeedState({
            key: requestKey,
            waveCompleted: i + 1,
            waveTotal: initialBatches.length,
            jobs: accJobs,
            boardStatuses: accStatuses,
            error: null,
          });
        }
      } catch (err) {
        if (!cancelled && !controller.signal.aborted) {
          setFeedState((prev) => ({
            ...prev,
            key: requestKey,
            waveCompleted: initialBatches.length,
            waveTotal: initialBatches.length,
            error:
              err instanceof Error ? err.message : "Could not load career boards. Try again.",
          }));
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      sweepAbortRef.current?.abort();
    };
  }, [boards, appliedServerSearch, requestKey]);

  const countsByProvider = useMemo(() => {
    const counts: Record<"all" | BoardProvider, number> = {
      all: jobs.length,
      greenhouse: 0,
      workday: 0,
      lever: 0,
      ashby: 0,
      smartrecruiters: 0,
      workable: 0,
    };
    for (const job of jobs) {
      if (job.provider) counts[job.provider] += 1;
    }
    return counts;
  }, [jobs]);

  const employers = useMemo(
    () =>
      [...new Set(jobs.map((j) => j.employer).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [jobs]
  );

  const locations = useMemo(
    () =>
      [...new Set(jobs.map((j) => j.location).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [jobs]
  );

  const filteredJobs = useMemo(
    () =>
      filterOpenings(jobs, query, locationFilter, {
        provider: providerFilter,
        employer: employerFilter,
      }),
    [jobs, query, locationFilter, providerFilter, employerFilter]
  );

  const totalUiPages = Math.max(1, Math.ceil(filteredJobs.length / uiPageSize));
  const safePage = Math.min(currentPage, totalUiPages);
  const paginatedJobs = useMemo(() => {
    const start = (safePage - 1) * uiPageSize;
    return filteredJobs.slice(start, start + uiPageSize);
  }, [filteredJobs, safePage, uiPageSize]);

  const healthyBoardsCount = boardStatuses.filter((b) => b.ok).length;
  const failedBoards = boardStatuses.filter((b) => !b.ok);
  const loadedBoardUrls = useMemo(
    () => new Set(boardStatuses.map((s) => s.url.toLowerCase())),
    [boardStatuses]
  );
  const unloadedBoards = useMemo(
    () => boards.filter((b) => !loadedBoardUrls.has(b.url.toLowerCase())),
    [boards, loadedBoardUrls]
  );
  const boardsWithMore = useMemo(
    () => boardStatuses.filter((s) => s.ok && s.hasMore),
    [boardStatuses]
  );
  const hasMoreWork = unloadedBoards.length > 0 || boardsWithMore.length > 0;
  const totalKnownAcrossBoards = useMemo(
    () =>
      boardStatuses.reduce((sum, s) => {
        if (!s.ok) return sum;
        return sum + Math.max(s.count, s.totalAvailable ?? s.count);
      }, 0),
    [boardStatuses]
  );

  const handleLoadPages = async (mode: "more" | "all") => {
    if (loadingMode !== "idle" || !hasMoreWork) return;
    sweepAbortRef.current?.abort();
    const controller = new AbortController();
    sweepAbortRef.current = controller;
    setLoadingMode(mode);

    const expectedKey = requestKey;

    try {
      const newlyDiscoveredWithMore: BoardStatus[] = [];

      // 1. Load queued (not-yet-fetched) company boards first
      if (unloadedBoards.length > 0) {
        const toFetch =
          mode === "more"
            ? unloadedBoards.slice(0, BOARD_BATCH_SIZE * INITIAL_AUTO_WAVES)
            : unloadedBoards;
        const batches = chunkItems(interleaveBoardsByProvider(toFetch), BOARD_BATCH_SIZE);

        for (const batch of batches) {
          if (controller.signal.aborted) break;
          const response = await fetch("/api/job-boards", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              boards: batch.map((b) => ({
                id: b.id,
                url: b.url,
                label: b.label,
                offset: 0,
              })),
              limit: BOARD_PAGE_LIMIT,
              searchText: appliedServerSearch,
            }),
            signal: controller.signal,
          });
          const payload = await response.json();
          if (!response.ok) {
            throw new Error(payload?.error || "Could not load additional company boards.");
          }
          if (controller.signal.aborted) break;

          const incomingJobs: Opening[] = Array.isArray(payload.jobs) ? payload.jobs : [];
          const incomingStatuses: BoardStatus[] = Array.isArray(payload.boardStatuses)
            ? payload.boardStatuses
            : [];

          for (const st of incomingStatuses) {
            if (st.ok && st.hasMore) {
              newlyDiscoveredWithMore.push(st);
            }
          }

          setFeedState((prev) => {
            if (prev.key !== expectedKey) return prev;
            return {
              ...prev,
              jobs: mergeJobsNewestFirst(prev.jobs, incomingJobs),
              boardStatuses: mergeBoardStatuses(prev.boardStatuses, incomingStatuses, false),
            };
          });
        }

        if (mode === "more") return;
      }

      // 2. Page through boards that still have remaining postings
      const pendingByUrl = new Map<string, BoardStatus>();
      for (const st of [...boardsWithMore, ...newlyDiscoveredWithMore]) {
        pendingByUrl.set(st.url, st);
      }
      let pendingStatuses = [...pendingByUrl.values()];
      while (pendingStatuses.length > 0 && !controller.signal.aborted) {
        const batches = chunkItems(pendingStatuses, BOARD_BATCH_SIZE);
        const nextRoundMap = new Map<string, BoardStatus>();

        for (const batch of batches) {
          if (controller.signal.aborted) break;
          const response = await fetch("/api/job-boards", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              boards: batch.map((s) => ({
                id: s.id,
                url: s.url,
                label: s.label,
                offset: s.nextOffset,
                knownTotal: s.totalAvailable,
              })),
              limit: BOARD_PAGE_LIMIT,
              searchText: appliedServerSearch,
            }),
            signal: controller.signal,
          });
          const payload = await response.json();
          if (!response.ok) {
            throw new Error(payload?.error || "Could not load additional job pages.");
          }
          if (controller.signal.aborted) break;

          const incomingJobs: Opening[] = Array.isArray(payload.jobs) ? payload.jobs : [];
          const incomingStatuses: BoardStatus[] = Array.isArray(payload.boardStatuses)
            ? payload.boardStatuses
            : [];

          for (const st of incomingStatuses) {
            if (st.ok && st.hasMore) {
              nextRoundMap.set(st.url, st);
            }
          }

          setFeedState((prev) => {
            if (prev.key !== expectedKey) return prev;
            return {
              ...prev,
              jobs: mergeJobsNewestFirst(prev.jobs, incomingJobs),
              boardStatuses: mergeBoardStatuses(prev.boardStatuses, incomingStatuses, true),
            };
          });
        }

        if (mode === "more") break;
        pendingStatuses = [...nextRoundMap.values()];
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        toast.error(
          err instanceof Error ? err.message : "Stopped loading remaining pages."
        );
      }
    } finally {
      if (sweepAbortRef.current === controller) {
        sweepAbortRef.current = null;
      }
      setLoadingMode("idle");
    }
  };

  const handleStopSweep = () => {
    sweepAbortRef.current?.abort();
    setLoadingMode("idle");
  };

  const detectedPreview = useMemo(() => {
    if (!newBoardUrl.trim()) return null;
    try {
      return parseBoardUrl(newBoardUrl);
    } catch {
      return null;
    }
  }, [newBoardUrl]);

  const handleAddBoard = (e: React.FormEvent) => {
    e.preventDefault();
    setAddBoardError(null);
    try {
      const parsed = parseBoardUrl(newBoardUrl);
      if (boards.some((b) => b.url.toLowerCase() === parsed.canonicalUrl.toLowerCase())) {
        setAddBoardError("This company board is already in your Discover feed.");
        return;
      }
      if (boards.length >= MAX_MONITORED_BOARDS) {
        setAddBoardError(
          `Maximum ${MAX_MONITORED_BOARDS} active company boards per feed. Remove one before adding more.`
        );
        return;
      }
      const next: JobBoardConfig[] = [
        {
          id: `${parsed.provider}:${parsed.canonicalUrl}`,
          provider: parsed.provider,
          label: newBoardLabel.trim() || parsed.defaultLabel,
          url: parsed.canonicalUrl,
        },
        ...boards,
      ];
      persistBoards(next);
      setNewBoardUrl("");
      setNewBoardLabel("");
      toast.success(
        `Added ${newBoardLabel.trim() || parsed.defaultLabel} (${BOARD_PROVIDER_META[parsed.provider].label}).`
      );
    } catch (err) {
      setAddBoardError(err instanceof Error ? err.message : "Invalid board URL.");
    }
  };

  const handleRemoveBoard = (url: string) => {
    const next = boards.filter((b) => b.url !== url);
    if (next.length === 0) {
      toast.error("Keep at least one company board active, or reset to starter boards.");
      return;
    }
    persistBoards(next);
  };

  const handleResetBoards = () => {
    persistBoards(STARTER_JOB_BOARDS);
    setCurrentPage(1);
    toast.success("Restored starter company boards across Greenhouse, Workday, Lever, Ashby & SmartRecruiters.");
  };

  const handleAddBoardPack = (packBoards: JobBoardConfig[], packName: string) => {
    const existingUrls = new Set(boards.map((b) => b.url.toLowerCase()));
    const additions = packBoards.filter((b) => !existingUrls.has(b.url.toLowerCase()));
    if (additions.length === 0) {
      toast.success(`All ${packName} boards are already in your feed.`);
      return;
    }
    const availableSlots = Math.max(0, MAX_MONITORED_BOARDS - boards.length);
    const toAdd = additions.slice(0, availableSlots);
    if (toAdd.length === 0) {
      toast.error(`Limit of ${MAX_MONITORED_BOARDS} active boards reached.`);
      return;
    }
    persistBoards([...toAdd, ...boards]);
    setCurrentPage(1);
    toast.success(`Added ${toAdd.length} company boards from ${packName}.`);
  };

  const mergeDiscoveredBoards = (
    incoming: Array<{ id: string; provider: BoardProvider; label: string; url: string }>
  ): number => {
    const existingUrls = new Set(boards.map((b) => b.url.toLowerCase()));
    const fresh: JobBoardConfig[] = [];
    for (const item of incoming) {
      const lower = item.url.toLowerCase();
      if (existingUrls.has(lower)) continue;
      existingUrls.add(lower);
      fresh.push({
        id: item.id,
        provider: item.provider,
        label: item.label,
        url: item.url,
      });
    }
    const availableSlots = Math.max(0, MAX_MONITORED_BOARDS - boards.length);
    const sliced = fresh.slice(0, availableSlots);
    if (sliced.length > 0) {
      persistBoards([...sliced, ...boards]);
      setCurrentPage(1);
    }
    return sliced.length;
  };

  const handleAutoDiscoverCommunity = async () => {
    if (discoveringMode !== "idle") return;
    setDiscoveringMode("community");
    try {
      const response = await fetch("/api/job-boards/auto-discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "community",
          existingUrls: boards.map((b) => b.url),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || "Could not auto-discover live boards.");
      }
      const list = Array.isArray(payload.discovered) ? payload.discovered : [];
      const added = mergeDiscoveredBoards(list);
      if (added === 0) {
        toast.success("Your directory is already up to date with all discovered boards.");
      } else {
        const hn = payload?.counts?.hn ?? 0;
        const listings = payload?.counts?.listings ?? 0;
        toast.success(
          `Auto-discovered ${added} new company boards (${hn} from HN Hiring, ${listings} from live feeds).`
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Auto-discovery failed. Try again."
      );
    } finally {
      setDiscoveringMode("idle");
    }
  };

  const handleProbeCompanies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (discoveringMode !== "idle") return;
    const companies = probeInput
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (companies.length === 0) return;

    setDiscoveringMode("probe");
    try {
      const response = await fetch("/api/job-boards/auto-discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "probe",
          companies: companies.slice(0, 12),
          existingUrls: boards.map((b) => b.url),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || "Could not detect company ATS boards.");
      }
      const list = Array.isArray(payload.discovered) ? payload.discovered : [];
      const added = mergeDiscoveredBoards(list);
      if (added === 0) {
        toast.error(
          "No new public Greenhouse, Ashby, Lever, SmartRecruiters, or Workable boards matched those names."
        );
      } else {
        setProbeInput("");
        toast.success(`Detected and added ${added} live company boards.`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not probe company names."
      );
    } finally {
      setDiscoveringMode("idle");
    }
  };

  const hasFilters = Boolean(
    query || appliedServerSearch || locationFilter || employerFilter || providerFilter !== "all"
  );

  const handleServerSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    setAppliedServerSearch(query.trim());
  };

  const resetAllFilters = () => {
    setQuery("");
    setAppliedServerSearch("");
    setProviderFilter("all");
    setEmployerFilter("");
    setLocationFilter("");
    setCurrentPage(1);
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      {/* Shared Launchpad Header */}
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push("/industry")}
            className="h-8 w-8 shrink-0"
            title="Back to Industry Pipeline"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight">Discover Openings</h1>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-industry/15 text-industry border border-industry/30">
                Multi-ATS Live Index
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Powered by Greenhouse · Workday · Lever · Ashby · SmartRecruiters · Workable
            </p>
          </div>
        </div>

        <IndustryHeaderNav
          primaryAction={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setBoardsModalOpen(true)}
                className="h-8 text-xs font-medium flex items-center gap-1.5"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>Boards ({boards.length})</span>
              </Button>
              <Link href="/industry/discover/search">
                <Button
                  size="sm"
                  className="bg-industry hover:bg-industry/90 text-industry-foreground h-8 text-xs font-medium flex items-center gap-1.5"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Global Search</span>
                </Button>
              </Link>
            </div>
          }
        />
      </header>

      {/* Main Scrollable Area */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Summary KPI + Powered-By ATS Selector Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setProviderFilter("all");
                setCurrentPage(1);
              }}
              className={cn(
                "col-span-2 sm:col-span-3 lg:col-span-1 text-left bg-card border rounded-xl p-3.5 shadow-2xs transition-all cursor-pointer",
                providerFilter === "all"
                  ? "border-industry ring-1 ring-industry/30"
                  : "border-border/50 hover:border-border"
              )}
            >
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-industry" />
                <span>All Openings</span>
              </div>
              <div className="mt-1 text-xl font-bold tracking-tight font-mono">
                {isLoading && jobs.length === 0 ? "—" : jobs.length}
                {totalKnownAcrossBoards > jobs.length && (
                  <span className="text-[11px] font-normal text-muted-foreground ml-1">
                    / {totalKnownAcrossBoards}+
                  </span>
                )}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                {isStreamingWaves
                  ? `Wave ${feedState.waveCompleted}/${feedState.waveTotal}`
                  : `${healthyBoardsCount || boards.length} companies`}
              </div>
            </button>

            {ALL_BOARD_PROVIDERS.map((provider) => {
              const activeCount = boards.filter((b) => b.provider === provider).length;
              const isSelected = providerFilter === provider;
              return (
                <button
                  key={provider}
                  type="button"
                  onClick={() => {
                    setProviderFilter((prev) => (prev === provider ? "all" : provider));
                    setCurrentPage(1);
                  }}
                  className={cn(
                    "text-left bg-card border rounded-xl p-3.5 shadow-2xs transition-all cursor-pointer",
                    isSelected
                      ? "border-industry ring-1 ring-industry/30"
                      : "border-border/50 hover:border-border"
                  )}
                >
                  <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground flex items-center justify-between gap-1">
                    <span className="truncate">{BOARD_PROVIDER_META[provider].label}</span>
                    <span className="text-[10px] font-normal normal-case shrink-0">
                      {activeCount}
                    </span>
                  </div>
                  <div className="mt-1 text-xl font-bold tracking-tight font-mono">
                    {isLoading && jobs.length === 0 ? "—" : countsByProvider[provider]}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                    {activeCount === 0
                      ? "Add board URL"
                      : isSelected
                        ? "Filtered"
                        : `${activeCount} board${activeCount === 1 ? "" : "s"}`}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Search & Filter Toolbar */}
          <div className="bg-card border border-border/50 rounded-xl p-4 space-y-3 shadow-2xs">
            <div className="flex flex-col lg:flex-row gap-3">
              <form onSubmit={handleServerSearchSubmit} className="relative flex-1 min-w-0 flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Filter openings by role, company, location, or department"
                    placeholder="Filter loaded openings or press Enter to search across all ATS boards..."
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="pl-9 h-9 bg-background"
                  />
                </div>
                {query.trim() !== appliedServerSearch && (
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    className="h-9 text-xs shrink-0"
                    title="Query Workday, Greenhouse & Lever servers directly for this keyword"
                  >
                    Query ATS
                  </Button>
                )}
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex items-center gap-2">
                <Select
                  aria-label="Filter by ATS board"
                  value={providerFilter}
                  onChange={(e) => {
                    setProviderFilter(e.target.value as "all" | BoardProvider);
                    setCurrentPage(1);
                  }}
                  className="h-9 text-xs lg:w-40"
                >
                  <option value="all">All ATS Boards</option>
                  {ALL_BOARD_PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {BOARD_PROVIDER_META[p].label} ({countsByProvider[p]})
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by company"
                  value={employerFilter}
                  onChange={(e) => {
                    setEmployerFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  disabled={!employers.length}
                  className="h-9 text-xs lg:w-44"
                >
                  <option value="">All Companies</option>
                  {employers.map((emp) => (
                    <option key={emp} value={emp}>
                      {emp}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by location"
                  value={locationFilter}
                  onChange={(e) => {
                    setLocationFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  disabled={!locations.length}
                  className="h-9 text-xs lg:w-48"
                >
                  <option value="">All Locations</option>
                  {locations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </Select>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isLoading || loadingMode !== "idle"}
                  onClick={() => {
                    setCurrentPage(1);
                    setRefreshTick((t) => t + 1);
                  }}
                  className="h-9 text-xs gap-1.5"
                  title="Refresh first page across boards"
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", (isLoading || isStreamingWaves) && "animate-spin")}
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </Button>

                {hasFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetAllFilters}
                    className="h-9 text-xs"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-2 border-t border-border/40">
              <div className="flex flex-wrap items-center gap-2" role="status">
                <span>
                  {isLoading
                    ? `Fetching first page across ${boards.length} boards...`
                    : `Showing ${(safePage - 1) * uiPageSize + 1}–${Math.min(
                        safePage * uiPageSize,
                        filteredJobs.length
                      )} of ${filteredJobs.length} loaded${
                        totalKnownAcrossBoards > jobs.length
                          ? ` (${totalKnownAcrossBoards}+ total on boards)`
                          : ""
                      }`}
                </span>
                {appliedServerSearch && (
                  <span className="px-1.5 py-0.5 rounded bg-industry/10 text-industry text-[11px] font-medium">
                    ATS query: &ldquo;{appliedServerSearch}&rdquo;
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={discoveringMode !== "idle"}
                  onClick={handleAutoDiscoverCommunity}
                  className="h-7 px-2.5 text-xs gap-1 border-industry/30 text-industry hover:bg-industry/10"
                  title="Automatically pull hundreds of hiring companies from Hacker News & live job feeds"
                >
                  {discoveringMode === "community" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  <span>
                    {discoveringMode === "community"
                      ? "Auto-Discovering..."
                      : "Auto-Discover Companies"}
                  </span>
                </Button>
                {boards.length < ALL_DIRECTORY_BOARDS.length && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handleAddBoardPack(ALL_DIRECTORY_BOARDS, "Full Company Directory")
                    }
                    className="h-7 px-2.5 text-xs gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add {ALL_DIRECTORY_BOARDS.length} Starter Packs</span>
                  </Button>
                )}
                {hasMoreWork && !isLoading && (
                  loadingMode === "idle" ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleLoadPages("more")}
                        className="h-7 px-2.5 text-xs gap-1"
                      >
                        <DownloadCloud className="h-3 w-3" />
                        <span>
                          {unloadedBoards.length > 0
                            ? `Load Next Batch (${unloadedBoards.length} companies queued)`
                            : "Load Next Batch"}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleLoadPages("all")}
                        className="h-7 px-2.5 text-xs gap-1"
                        title="Stream all queued companies and paginate through every remaining opening"
                      >
                        <span>Scan All Remaining</span>
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleStopSweep}
                      className="h-7 px-2.5 text-xs gap-1.5 text-amber-600 dark:text-amber-400 border-amber-500/40"
                    >
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>
                        {loadingMode === "all"
                          ? `Scanning (${boards.length - unloadedBoards.length}/${boards.length} boards)...`
                          : "Loading batch..."}
                      </span>
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>Stop</span>
                    </Button>
                  )
                )}

                {failedBoards.length > 0 && !isLoading && (
                  <button
                    type="button"
                    onClick={() => setBoardsModalOpen(true)}
                    className="text-amber-500 hover:underline flex items-center gap-1"
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>
                      {failedBoards.length} board{failedBoards.length > 1 ? "s" : ""} unreachable
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Results Grid */}
          {loadError ? (
            <div
              role="alert"
              className="bg-card border border-destructive/40 rounded-xl p-6 text-center space-y-3"
            >
              <p className="text-sm text-destructive font-medium">{loadError}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRefreshTick((t) => t + 1)}
              >
                Retry Loading Boards
              </Button>
            </div>
          ) : isLoading && jobs.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-44 rounded-xl border border-border/50 bg-card/60 animate-pulse p-4"
                />
              ))}
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="bg-card border border-dashed border-border/60 rounded-xl p-10 text-center space-y-3">
              <Building2 className="h-8 w-8 text-muted-foreground/40 mx-auto" />
              <h3 className="text-sm font-semibold text-foreground">
                No matching openings found
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Try clearing filters, adding more Greenhouse, Workday, or Lever company boards, or searching globally across all companies.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                {hasFilters && (
                  <Button variant="outline" size="sm" onClick={resetAllFilters}>
                    Reset Filters
                  </Button>
                )}
                {hasMoreWork && loadingMode === "idle" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleLoadPages("more")}
                  >
                    {unloadedBoards.length > 0
                      ? `Load Next ${Math.min(unloadedBoards.length, 12)} Companies`
                      : "Load More From Boards"}
                  </Button>
                )}
                <Button size="sm" onClick={() => setBoardsModalOpen(true)}>
                  Manage Company Boards
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <OpeningCards jobs={paginatedJobs} />

              {/* Page-wise Navigation & Incremental ATS Loader */}
              <div className="bg-card border border-border/50 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Page <strong className="text-foreground">{safePage}</strong> of{" "}
                    <strong className="text-foreground">{totalUiPages}</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span>Per page:</span>
                    <Select
                      aria-label="Openings per page"
                      value={String(uiPageSize)}
                      onChange={(e) => {
                        setUiPageSize(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="h-7 text-xs w-16"
                    >
                      {UI_PAGE_SIZE_OPTIONS.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {hasMoreWork && loadingMode === "idle" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleLoadPages("more")}
                      className="h-8 text-xs gap-1"
                    >
                      <DownloadCloud className="h-3.5 w-3.5" />
                      <span>
                        {unloadedBoards.length > 0
                          ? `Load Next Batch (${unloadedBoards.length} companies left)`
                          : `Load More Jobs (${boardsWithMore.length} boards)`}
                      </span>
                    </Button>
                  )}

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="h-8 px-2.5 text-xs gap-1"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Prev</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage >= totalUiPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalUiPages, p + 1))}
                      className="h-8 px-2.5 text-xs gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Powered-by ATS Attribution Strip */}
          <div className="pt-2 pb-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground border-t border-border/40">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-foreground/80">Powered by</span>
              {ALL_BOARD_PROVIDERS.map((p, idx) => (
                <span key={p} className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setProviderFilter(p);
                      setCurrentPage(1);
                    }}
                    className="hover:text-industry transition-colors font-medium"
                  >
                    {BOARD_PROVIDER_META[p].label}
                  </button>
                  {idx < ALL_BOARD_PROVIDERS.length - 1 && (
                    <span className="opacity-40">·</span>
                  )}
                </span>
              ))}
            </div>
            <span>
              Add any company career link in{" "}
              <button
                type="button"
                onClick={() => setBoardsModalOpen(true)}
                className="text-industry hover:underline font-medium"
              >
                Boards ({boards.length})
              </button>
            </span>
          </div>
        </div>
      </main>

      {/* Manage Company Boards Dialog */}
      <Dialog
        open={boardsModalOpen}
        onClose={() => setBoardsModalOpen(false)}
        title="Manage Company Career Boards"
        description="Add any Greenhouse, Workday, Lever, Ashby, SmartRecruiters, or Workable URL—or enable curated packs below."
        className="max-w-2xl"
      >
        <div className="space-y-5">
          {/* Automated Expansion Controls */}
          <div className="p-4 rounded-xl bg-industry/5 border border-industry/25 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-industry" />
                  <span>Auto-Discover Companies</span>
                </h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Automatically harvest live ATS boards from Hacker News &amp; career feeds, or enter company names to auto-detect their ATS endpoints.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={discoveringMode !== "idle"}
                onClick={handleAutoDiscoverCommunity}
                className="bg-industry hover:bg-industry/90 text-industry-foreground h-8 text-xs gap-1.5 shrink-0"
              >
                {discoveringMode === "community" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {discoveringMode === "community"
                    ? "Scanning Feeds..."
                    : "Harvest Live Boards"}
                </span>
              </Button>
            </div>

            <form onSubmit={handleProbeCompanies} className="flex flex-col sm:flex-row gap-2">
              <Input
                placeholder="Enter company names (e.g. Snowflake, Airbnb, Uber, Datadog, Twilio)..."
                value={probeInput}
                onChange={(e) => setProbeInput(e.target.value)}
                className="h-8 text-xs bg-background flex-1"
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={discoveringMode !== "idle" || !probeInput.trim()}
                className="h-8 text-xs shrink-0 gap-1"
              >
                {discoveringMode === "probe" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Search className="h-3 w-3" />
                )}
                <span>Detect ATS</span>
              </Button>
            </form>
          </div>

          {/* Add Board Form */}
          <form onSubmit={handleAddBoard} className="space-y-3 p-4 rounded-xl bg-secondary/20 border border-border/60">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-foreground block mb-1">
                  Career Board URL
                </label>
                <Input
                  placeholder="https://boards.greenhouse.io/..., https://jobs.ashbyhq.com/..., *.myworkdayjobs.com/..., or https://jobs.smartrecruiters.com/..."
                  value={newBoardUrl}
                  onChange={(e) => {
                    setNewBoardUrl(e.target.value);
                    setAddBoardError(null);
                  }}
                  className="h-9 text-xs bg-background"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">
                  Company Name (Optional)
                </label>
                <Input
                  placeholder={detectedPreview?.defaultLabel || "e.g. Stripe"}
                  value={newBoardLabel}
                  onChange={(e) => setNewBoardLabel(e.target.value)}
                  className="h-9 text-xs bg-background"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-muted-foreground">
                {detectedPreview ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    Detected: {BOARD_PROVIDER_META[detectedPreview.provider].label} ({detectedPreview.defaultLabel})
                  </span>
                ) : (
                  <span>
                    Supports Greenhouse, Workday, Lever, Ashby, SmartRecruiters, and Workable
                  </span>
                )}
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={!newBoardUrl.trim()}
                className="bg-industry hover:bg-industry/90 text-industry-foreground h-8 text-xs gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Board</span>
              </Button>
            </div>

            {addBoardError && (
              <p className="text-xs text-destructive font-medium">{addBoardError}</p>
            )}
          </form>

          {/* Curated Directory Packs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Curated Company Packs
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  handleAddBoardPack(ALL_DIRECTORY_BOARDS, "Full Company Directory")
                }
                className="h-7 text-xs gap-1"
              >
                <Plus className="h-3 w-3" />
                <span>Add All Directory ({ALL_DIRECTORY_BOARDS.length})</span>
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CURATED_BOARD_PACKS.map((pack) => {
                const activeUrls = new Set(boards.map((b) => b.url.toLowerCase()));
                const remainingCount = pack.boards.filter(
                  (b) => !activeUrls.has(b.url.toLowerCase())
                ).length;
                return (
                  <div
                    key={pack.id}
                    className="p-2.5 rounded-lg border border-border/60 bg-card flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground">{pack.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {pack.description}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant={remainingCount > 0 ? "secondary" : "ghost"}
                      size="sm"
                      disabled={remainingCount === 0}
                      onClick={() => handleAddBoardPack(pack.boards, pack.name)}
                      className="h-7 px-2 text-[11px] shrink-0"
                    >
                      {remainingCount > 0 ? `+ Add ${remainingCount}` : "Added"}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Boards List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                Monitored Boards ({boards.length} / {MAX_MONITORED_BOARDS})
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetBoards}
                className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Starter Boards</span>
              </Button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {boards.map((board) => {
                const status = boardStatuses.find((s) => s.url === board.url);
                return (
                  <div
                    key={board.url}
                    className="p-3 rounded-lg border border-border/60 bg-card flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-foreground">{board.label}</span>
                        <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                          {BOARD_PROVIDER_META[board.provider].label}
                        </span>
                        {status && (
                          <span
                            className={cn(
                              "text-[10px] font-medium px-1.5 py-0.5 rounded",
                              status.ok
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-amber-500/10 text-amber-500"
                            )}
                          >
                            {status.ok
                              ? status.totalAvailable && status.totalAvailable > status.count
                                ? `${status.count} / ${status.totalAvailable} jobs`
                                : `${status.count} jobs`
                              : status.error || "Unavailable"}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {board.url}
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveBoard(board.url)}
                      className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                      title={`Remove ${board.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  Loader2,
  Search,
  Sparkles,
} from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/form";
import { useFeedback } from "@/components/ui/feedback";
import { IndustryHeaderNav } from "@/components/industry/IndustryHeaderNav";
import { OpeningCards } from "@/components/industry/OpeningCards";
import { cn } from "@/lib/utils";
import type { Opening } from "@/lib/jobBoards";

const UI_PAGE_SIZE_OPTIONS = [24, 48, 96] as const;
type RoleTypeFilter = "all" | "fulltime" | "internship";

function formatRelativeSync(ts: number): string {
  if (!ts) return "Starting sync...";
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return "Updated just now";
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Updated ${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `Updated ${diffDays}d ago`;
}

export default function DiscoverPage() {
  const router = useRouter();
  const { toast } = useFeedback();

  const [roleTypeFilter, setRoleTypeFilter] = useState<RoleTypeFilter>("all");
  const [employerFilter, setEmployerFilter] = useState("");
  const [locationInput, setLocationInput] = useState("");
  const [queryInput, setQueryInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [debouncedLocation, setDebouncedLocation] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [uiPageSize, setUiPageSize] = useState<number>(24);
  const [probingCompany, setProbingCompany] = useState(false);

  const ensureWarm = useMutation(api.discover.ensureWarm);
  const probeAndIndexCompany = useAction(api.discoverSync.probeAndIndexCompany);
  const warmedRef = useRef(false);

  // Trigger shared background warm-up only if the global index is empty or stale (> 30m).
  // No-ops when already fresh, so N users opening Discover cause 0 extra upstream requests.
  useEffect(() => {
    if (warmedRef.current) return;
    warmedRef.current = true;
    ensureWarm({}).catch(() => {
      // Non-fatal: query still displays whatever is indexed
    });
  }, [ensureWarm]);

  // Debounce typing so Convex receives a single clean query per pause
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(queryInput.trim());
      setCurrentPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedLocation(locationInput.trim());
      setCurrentPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [locationInput]);

  // Single shared reactive Convex query returning jobs, employers, and sync stats together
  const result = useQuery(api.discover.searchOpenings, {
    query: debouncedQuery || undefined,
    employer: employerFilter || undefined,
    location: debouncedLocation || undefined,
    roleType: roleTypeFilter,
    page: currentPage,
    pageSize: uiPageSize,
    includeMeta: true,
  });

  const isLoading = result === undefined;
  const jobs: Opening[] = useMemo(() => (result?.jobs ?? []) as Opening[], [result]);
  const employers = result?.employers ?? [];
  const stats = result?.stats ?? {
    lastSyncAt: 0,
    lastDiscoveryAt: 0,
    totalOpenings: 0,
    activeCompanies: 0,
    totalBoards: 0,
    internshipCount: 0,
    fulltimeCount: 0,
    syncing: false,
  };

  const hasFilters = Boolean(
    queryInput.trim() ||
      locationInput.trim() ||
      employerFilter ||
      roleTypeFilter !== "all"
  );

  const resetAllFilters = () => {
    setQueryInput("");
    setDebouncedQuery("");
    setLocationInput("");
    setDebouncedLocation("");
    setEmployerFilter("");
    setRoleTypeFilter("all");
    setCurrentPage(1);
  };

  // Search immediately; if the query looks like a company not yet in the shared index,
  // probe once on the server and save all its jobs into the shared Convex database for everyone.
  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = queryInput.trim();
    setDebouncedQuery(term);
    setCurrentPage(1);

    if (!term || term.length < 2 || term.length > 50) return;

    const lower = term.toLowerCase();
    const alreadyIndexed = employers.some((emp) =>
      emp.name.toLowerCase().includes(lower)
    );
    const looksLikeRoleKeyword =
      /\b(?:engineer|engineering|intern|internship|developer|manager|designer|scientist|analyst|architect|remote|lead|senior|junior|new grad|co-op|coop|propulsion|avionics|software|hardware|backend|frontend|ml|ai|data|product)\b/i.test(
        term
      );

    if (!alreadyIndexed && !looksLikeRoleKeyword && !probingCompany) {
      setProbingCompany(true);
      try {
        const res = await probeAndIndexCompany({ companyName: term });
        if (res.added.length > 0) {
          toast.success(
            `Added ${res.added.join(", ")} (${res.indexedJobs.toLocaleString()} roles) to the shared index.`
          );
        }
      } catch {
        // Regular search index query still runs cleanly
      } finally {
        setProbingCompany(false);
      }
    }
  };

  const handleSelectEmployerFromModal = (employer: string) => {
    setEmployerFilter(employer);
    setCurrentPage(1);
  };

  const rangeStart = jobs.length === 0 ? 0 : (currentPage - 1) * uiPageSize + 1;
  const rangeEnd = (currentPage - 1) * uiPageSize + jobs.length;

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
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
                Shared Live Index
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Search companies and roles across software, AI, aerospace, hardware, robotics &amp; defense — click any role for full details
            </p>
          </div>
        </div>

        <IndustryHeaderNav />
      </header>

      {/* Main Scrollable Area */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Clean General Summary & Role-Type Filter Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => {
                setRoleTypeFilter("all");
                setCurrentPage(1);
              }}
              className={cn(
                "text-left bg-card border rounded-xl p-4 shadow-2xs transition-all cursor-pointer",
                roleTypeFilter === "all"
                  ? "border-industry ring-1 ring-industry/30"
                  : "border-border/50 hover:border-border"
              )}
            >
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-industry" />
                <span>All Openings</span>
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight font-mono">
                {isLoading ? "—" : stats.totalOpenings.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Across all teams &amp; industries
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRoleTypeFilter((prev) => (prev === "fulltime" ? "all" : "fulltime"));
                setCurrentPage(1);
              }}
              className={cn(
                "text-left bg-card border rounded-xl p-4 shadow-2xs transition-all cursor-pointer",
                roleTypeFilter === "fulltime"
                  ? "border-industry ring-1 ring-industry/30"
                  : "border-border/50 hover:border-border"
              )}
            >
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Full-time</span>
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight font-mono">
                {isLoading ? "—" : stats.fulltimeCount.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {roleTypeFilter === "fulltime" ? "Filtered" : "Click to filter"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRoleTypeFilter((prev) => (prev === "internship" ? "all" : "internship"));
                setCurrentPage(1);
              }}
              className={cn(
                "text-left bg-card border rounded-xl p-4 shadow-2xs transition-all cursor-pointer",
                roleTypeFilter === "internship"
                  ? "border-industry ring-1 ring-industry/30"
                  : "border-border/50 hover:border-border"
              )}
            >
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Intern / Co-op</span>
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight font-mono">
                {isLoading ? "—" : stats.internshipCount.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {roleTypeFilter === "internship" ? "Filtered" : "Click to filter"}
              </div>
            </button>

            <div className="bg-card border border-border/50 rounded-xl p-4 shadow-2xs">
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Active Companies</span>
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight font-mono">
                {isLoading ? "—" : stats.activeCompanies.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5 truncate">
                {stats.syncing ? (
                  <>
                    <Sparkles className="h-3 w-3 text-industry animate-pulse shrink-0" />
                    <span className="text-industry truncate">Refreshing shared index...</span>
                  </>
                ) : (
                  <span className="truncate">{formatRelativeSync(stats.lastSyncAt)}</span>
                )}
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="bg-card border border-border/50 rounded-xl p-4 space-y-3 shadow-2xs">
            <div className="flex flex-col lg:flex-row gap-3">
              <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-0 flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Search roles, companies, departments, or locations"
                    placeholder="Search role or company (e.g. Stripe, SpaceX, ML, Propulsion, Intern)..."
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    className="pl-9 h-10 sm:h-9 bg-background"
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={probingCompany}
                  className="h-9 text-xs shrink-0 bg-industry hover:bg-industry/90 text-industry-foreground gap-1.5"
                >
                  {probingCompany ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>{probingCompany ? "Finding..." : "Search"}</span>
                </Button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex items-center gap-2">
                <Select
                  aria-label="Filter by company"
                  value={employerFilter}
                  onChange={(e) => {
                    setEmployerFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  disabled={!employers.length}
                  className="h-10 sm:h-9 text-base sm:text-xs lg:w-48"
                >
                  <option value="">All Companies ({employers.length})</option>
                  {employers.map((emp) => (
                    <option key={emp.name} value={emp.name}>
                      {emp.name} ({emp.count})
                    </option>
                  ))}
                </Select>

                <Input
                  type="text"
                  aria-label="Filter by location"
                  placeholder="Location (e.g. Remote, Munich)"
                  value={locationInput}
                  onChange={(e) => setLocationInput(e.target.value)}
                  className="h-10 sm:h-9 text-base sm:text-xs bg-background lg:w-48"
                />

                <Select
                  aria-label="Filter by role type"
                  value={roleTypeFilter}
                  onChange={(e) => {
                    setRoleTypeFilter(e.target.value as RoleTypeFilter);
                    setCurrentPage(1);
                  }}
                  className="h-10 sm:h-9 text-base sm:text-xs lg:w-36"
                >
                  <option value="all">All Roles</option>
                  <option value="fulltime">Full-time</option>
                  <option value="internship">Intern / Co-op</option>
                </Select>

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
                    ? "Querying shared job index..."
                    : stats.totalOpenings === 0 && stats.syncing
                      ? "Populating the shared job index for the first time — results appear live as companies sync..."
                      : jobs.length === 0
                        ? "No matching openings found"
                        : `Showing ${rangeStart}–${rangeEnd} of ${(result?.matchedCount ?? 0).toLocaleString()}${
                            result?.matchedCapped ? "+" : ""
                          } matching roles`}
                </span>
                {debouncedQuery && (
                  <span className="px-1.5 py-0.5 rounded bg-industry/10 text-industry text-[11px] font-medium">
                    Query: &ldquo;{debouncedQuery}&rdquo;
                  </span>
                )}
              </div>

              <span className="text-[11px] text-muted-foreground">
                Single shared backend query · Auto-refreshed every 30 min
              </span>
            </div>
          </div>

          {/* Results Grid */}
          {isLoading || (stats.totalOpenings === 0 && stats.syncing) ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-44 rounded-xl border border-border/50 bg-card/60 animate-pulse p-4"
                />
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <div className="bg-card border border-dashed border-border/60 rounded-xl p-10 text-center space-y-3">
              <Search className="h-8 w-8 text-muted-foreground/40 mx-auto" />
              <h3 className="text-sm font-semibold text-foreground">
                No matching openings found
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Enter a company name and click Search to locate and add their live openings to the shared index, or clear your active filters.
              </p>
              {hasFilters && (
                <Button variant="outline" size="sm" onClick={resetAllFilters}>
                  Reset Filters
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <OpeningCards
                jobs={jobs}
                onSelectEmployer={handleSelectEmployerFromModal}
              />

              {/* Pagination */}
              <div className="bg-card border border-border/50 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Page <strong className="text-foreground">{currentPage}</strong>
                    {result?.matchedCount
                      ? ` (${rangeStart}–${rangeEnd})`
                      : ""}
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

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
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
                    disabled={!result?.hasMore}
                    onClick={() => setCurrentPage((p) => p + 1)}
                    className="h-8 px-2.5 text-xs gap-1"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

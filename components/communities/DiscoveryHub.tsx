"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type {
  ApplicantStatEntry,
  CitizenshipCode,
  CommunityCycle,
  CommunityInstitution,
  CommunityMeta,
  CommunityPoll,
  DiscoveryProgramItem,
  InterviewFormat,
  InterviewReport,
  InterviewRound,
  ProgramUpdate,
} from "@/lib/communities/types";
import {
  formatShortDate,
  getCitizenshipLabel,
  getFormatLabel,
  getRoundLabel,
} from "@/lib/communities/types";
import { useWatchlist } from "@/lib/communities/useWatchlist";
import {
  CitizenshipBadge,
  FormatBadge,
  InterviewCell,
  InviteBadge,
  RoundBadge,
} from "./CommunityBadges";
import { LevelBadge } from "./LevelBadge";
import { ShareTrackerButton } from "./ShareTrackerButton";
import { SourceCitationLink } from "./SourceCitationLink";
import { WatchlistButton } from "./WatchlistButton";
import { WaveTimelineView } from "./WaveTimelineView";
import { ApplicantStatsView } from "./ApplicantStatsView";
import { PollsView } from "./PollsView";

type HubTab =
  | "programs"
  | "categories"
  | "timeline"
  | "updates"
  | "stats"
  | "polls"
  | "reports";

type InterviewFilter = "" | "verified" | "unverified" | "any_out" | "none";

interface FilterState {
  q: string;
  cat: string;
  sub: string;
  country: string;
  degree: string;
  invites: InterviewFilter;
  cit: string;
  fmt: string;
  round: string;
  watch: boolean;
}

const DEFAULT_FILTERS: FilterState = {
  q: "",
  cat: "",
  sub: "",
  country: "",
  degree: "",
  invites: "",
  cit: "",
  fmt: "",
  round: "",
  watch: false,
};

function matchesFilters(
  p: DiscoveryProgramItem,
  f: FilterState,
  aliasMap: Map<string, string>,
  watchSet: Set<string>,
  omit?: keyof FilterState
): boolean {
  if (omit !== "watch" && f.watch && !watchSet.has(p.slug)) return false;
  if (omit !== "cat" && f.cat && p.broadCategorySlug !== f.cat) return false;
  if (omit !== "sub" && f.sub && p.subCategorySlug !== f.sub) return false;
  if (omit !== "country" && f.country && p.country !== f.country) return false;
  if (omit !== "degree" && f.degree && p.degreeLevel !== f.degree) return false;
  if (omit !== "invites" && f.invites) {
    if (f.invites === "verified" && !(p.interviewsOut && p.interviewVerified)) return false;
    if (f.invites === "unverified" && !(p.interviewsOut && !p.interviewVerified)) return false;
    if (f.invites === "any_out" && !p.interviewsOut) return false;
    if (f.invites === "none" && p.interviewsOut) return false;
  }
  if (omit !== "cit" && f.cit && p.citizenship !== f.cit) return false;
  if (omit !== "fmt" && f.fmt && p.format !== f.fmt) return false;
  if (omit !== "round" && f.round && p.round !== f.round) return false;
  if (omit !== "q" && f.q.trim()) {
    const q = f.q.trim().toLowerCase();
    const aliases = aliasMap.get(p.institutionSlug) ?? "";
    const hay = `${p.institutionName} ${aliases} ${p.programName} ${p.broadCategory} ${p.subCategory} ${p.country}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function DiscoveryHub({
  community,
  cycle,
  institutions,
  programs,
  recentReports,
  programUpdates,
  applicantStats,
  polls,
}: {
  community: CommunityMeta;
  cycle: CommunityCycle;
  institutions: CommunityInstitution[];
  programs: DiscoveryProgramItem[];
  recentReports: InterviewReport[];
  programUpdates: ProgramUpdate[];
  applicantStats: ApplicantStatEntry[];
  polls: CommunityPoll[];
}) {
  const basePath = `/communities/${community.slug}/${cycle.slug}`;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const watchlist = useWatchlist(community.slug);

  const initialTab = (searchParams.get("tab") as HubTab) || "programs";
  const [tab, setTab] = useState<HubTab>(
    ["programs", "categories", "timeline", "updates", "stats", "polls", "reports"].includes(initialTab)
      ? initialTab
      : "programs"
  );

  const [filters, setFilters] = useState<FilterState>(() => ({
    q: searchParams.get("q") ?? "",
    cat: searchParams.get("cat") ?? "",
    sub: searchParams.get("sub") ?? "",
    country: searchParams.get("country") ?? "",
    degree: searchParams.get("deg") ?? "",
    invites: (searchParams.get("invites") as InterviewFilter) ?? "",
    cit: searchParams.get("cit") ?? "",
    fmt: searchParams.get("fmt") ?? "",
    round: searchParams.get("round") ?? "",
    watch: searchParams.get("watch") === "1",
  }));

  const [expandedCat, setExpandedCat] = useState<string>(
    searchParams.get("cat") ?? ""
  );
  const [showAllCountries, setShowAllCountries] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"table" | "cards">("table");
  const [sortBy, setSortBy] = useState<"recent" | "alpha">("recent");
  const [visibleCount, setVisibleCount] = useState(40);
  const [reportCitizenship, setReportCitizenship] = useState<"" | "domestic" | "international">("");
  const [updateCategory, setUpdateCategory] = useState("");

  const interviewReports = recentReports;

  useEffect(() => {
    const params = new URLSearchParams();
    if (tab !== "programs") params.set("tab", tab);
    if (filters.q.trim()) params.set("q", filters.q.trim());
    if (filters.cat) params.set("cat", filters.cat);
    if (filters.sub) params.set("sub", filters.sub);
    if (filters.country) params.set("country", filters.country);
    if (filters.degree) params.set("deg", filters.degree);
    if (filters.invites) params.set("invites", filters.invites);
    if (filters.cit) params.set("cit", filters.cit);
    if (filters.fmt) params.set("fmt", filters.fmt);
    if (filters.round) params.set("round", filters.round);
    if (filters.watch) params.set("watch", "1");
    const qs = params.toString();
    const nextUrl = qs ? `${pathname}?${qs}` : pathname;
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [filters, tab, pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const aliasMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const inst of institutions) m.set(inst.slug, inst.aliases.join(" "));
    return m;
  }, [institutions]);

  const watchSet = useMemo(() => new Set(watchlist.slugs), [watchlist.slugs]);

  const updateFilter = <K extends keyof FilterState>(
    key: K,
    value: FilterState[K]
  ) => {
    setVisibleCount(40);
    setFilters((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "cat" && value !== prev.cat) next.sub = "";
      return next;
    });
  };

  const selectCategory = (catSlug: string, subSlug = "") => {
    setVisibleCount(40);
    setFilters((prev) => ({ ...prev, cat: catSlug, sub: subSlug }));
    if (catSlug) setExpandedCat(catSlug);
  };

  const clearAll = () => {
    setVisibleCount(40);
    setFilters(DEFAULT_FILTERS);
  };

  const filteredPrograms = useMemo(() => {
    const list = programs.filter((p) => matchesFilters(p, filters, aliasMap, watchSet));
    if (sortBy === "alpha") {
      return [...list].sort((a, b) => {
        const cmp = a.institutionName.localeCompare(b.institutionName);
        return cmp !== 0 ? cmp : a.programName.localeCompare(b.programName);
      });
    }
    return [...list].sort((a, b) => {
      const da = a.latestInviteDate ?? "";
      const db = b.latestInviteDate ?? "";
      if (da !== db) return db.localeCompare(da);
      if (a.interviewsOut !== b.interviewsOut) return a.interviewsOut ? -1 : 1;
      if (a.interviewVerified !== b.interviewVerified)
        return a.interviewVerified ? -1 : 1;
      return a.institutionName.localeCompare(b.institutionName);
    });
  }, [programs, filters, aliasMap, watchSet, sortBy]);

  const facets = useMemo(() => {
    const catCounts = new Map<string, number>();
    const subCounts = new Map<string, number>();
    const countryCounts = new Map<string, number>();
    const degreeCounts = new Map<string, number>();
    const inviteCounts = { any_out: 0, verified: 0, unverified: 0, none: 0 };
    const citCounts = new Map<string, number>();
    const fmtCounts = new Map<string, number>();
    const roundCounts = new Map<string, number>();

    for (const p of programs) {
      if (matchesFilters(p, { ...filters, cat: "", sub: "" }, aliasMap, watchSet)) {
        catCounts.set(p.broadCategorySlug, (catCounts.get(p.broadCategorySlug) ?? 0) + 1);
        const subKey = `${p.broadCategorySlug}::${p.subCategorySlug}`;
        subCounts.set(subKey, (subCounts.get(subKey) ?? 0) + 1);
      }
      if (matchesFilters(p, filters, aliasMap, watchSet, "country")) {
        countryCounts.set(p.country, (countryCounts.get(p.country) ?? 0) + 1);
      }
      if (matchesFilters(p, filters, aliasMap, watchSet, "degree")) {
        degreeCounts.set(p.degreeLevel, (degreeCounts.get(p.degreeLevel) ?? 0) + 1);
      }
      if (matchesFilters(p, filters, aliasMap, watchSet, "invites")) {
        if (p.interviewsOut) {
          inviteCounts.any_out += 1;
          if (p.interviewVerified) inviteCounts.verified += 1;
          else inviteCounts.unverified += 1;
        } else {
          inviteCounts.none += 1;
        }
      }
      if (matchesFilters(p, filters, aliasMap, watchSet, "cit")) {
        citCounts.set(p.citizenship, (citCounts.get(p.citizenship) ?? 0) + 1);
      }
      if (matchesFilters(p, filters, aliasMap, watchSet, "fmt")) {
        fmtCounts.set(p.format, (fmtCounts.get(p.format) ?? 0) + 1);
      }
      if (matchesFilters(p, filters, aliasMap, watchSet, "round")) {
        roundCounts.set(p.round, (roundCounts.get(p.round) ?? 0) + 1);
      }
    }

    return {
      catCounts,
      subCounts,
      countryCounts,
      degreeCounts,
      inviteCounts,
      citCounts,
      fmtCounts,
      roundCounts,
    };
  }, [programs, filters, aliasMap, watchSet]);

  const matchedInstitutions = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    if (q.length < 2) return [];
    return institutions
      .filter(
        (inst) =>
          inst.name.toLowerCase().includes(q) ||
          inst.aliases.some((a) => a.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [institutions, filters.q]);

  const activeCatNode = useMemo(
    () => cycle.categoryTree.find((c) => c.slug === filters.cat) ?? null,
    [cycle.categoryTree, filters.cat]
  );

  const activeSubNode = useMemo(
    () => activeCatNode?.subCategories.find((s) => s.slug === filters.sub) ?? null,
    [activeCatNode, filters.sub]
  );

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (filters.cat && activeCatNode) {
      chips.push({
        key: "cat",
        label: `Category: ${activeCatNode.name}`,
        onRemove: () => selectCategory("", ""),
      });
    }
    if (filters.sub && activeSubNode) {
      chips.push({
        key: "sub",
        label: `Sub-category: ${activeSubNode.name}`,
        onRemove: () => updateFilter("sub", ""),
      });
    }
    if (filters.invites) {
      const lbl =
        filters.invites === "verified"
          ? "Invites: Verified"
          : filters.invites === "unverified"
          ? "Invites: Reported"
          : filters.invites === "any_out"
          ? "Invites: Out"
          : "Invites: None yet";
      chips.push({
        key: "invites",
        label: lbl,
        onRemove: () => updateFilter("invites", ""),
      });
    }
    if (filters.country) {
      chips.push({
        key: "country",
        label: `Country: ${filters.country}`,
        onRemove: () => updateFilter("country", ""),
      });
    }
    if (filters.degree) {
      chips.push({
        key: "degree",
        label: `Degree: ${filters.degree}`,
        onRemove: () => updateFilter("degree", ""),
      });
    }
    if (filters.cit) {
      chips.push({
        key: "cit",
        label: `Citizenship: ${getCitizenshipLabel(filters.cit as CitizenshipCode)}`,
        onRemove: () => updateFilter("cit", ""),
      });
    }
    if (filters.fmt) {
      chips.push({
        key: "fmt",
        label: `Format: ${getFormatLabel(filters.fmt as InterviewFormat)}`,
        onRemove: () => updateFilter("fmt", ""),
      });
    }
    if (filters.round) {
      chips.push({
        key: "round",
        label: `Round: ${getRoundLabel(filters.round as InterviewRound)}`,
        onRemove: () => updateFilter("round", ""),
      });
    }
    if (filters.watch) {
      chips.push({
        key: "watch",
        label: "Watchlist only",
        onRemove: () => updateFilter("watch", false),
      });
    }
    if (filters.q.trim()) {
      chips.push({
        key: "q",
        label: `Search: "${filters.q.trim()}"`,
        onRemove: () => updateFilter("q", ""),
      });
    }
    return chips;
  }, [filters, activeCatNode, activeSubNode]);

  const filteredReports = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return interviewReports
      .filter((r) => {
        if (activeCatNode && r.broadCategory !== activeCatNode.name) return false;
        if (reportCitizenship && r.citizenship !== reportCitizenship) return false;
        if (
          q &&
          !`${r.university} ${r.program} ${r.broadCategory} ${r.subCategory} ${r.note ?? ""}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = a.dateReceived ?? a.datePosted ?? "";
        const db = b.dateReceived ?? b.datePosted ?? "";
        return db.localeCompare(da);
      });
  }, [interviewReports, activeCatNode, reportCitizenship, filters.q]);

  const updateCategories = useMemo(
    () => Array.from(new Set(programUpdates.map((u) => u.category))).sort(),
    [programUpdates]
  );

  const filteredUpdates = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return programUpdates
      .filter((u) => {
        if (activeCatNode && u.broadCategory !== activeCatNode.name) return false;
        if (updateCategory && u.category !== updateCategory) return false;
        if (
          q &&
          !`${u.university} ${u.program} ${u.category} ${u.summary} ${u.notes ?? ""} ${u.broadCategory} ${u.subCategory}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.datePosted ?? "").localeCompare(a.datePosted ?? ""));
  }, [programUpdates, activeCatNode, updateCategory, filters.q]);

  const categoryInviteStats = useMemo(() => {
    const byCat = new Map<string, number>();
    const bySub = new Map<string, number>();
    const byCountry = new Map<string, number>();
    for (const p of programs) {
      if (!p.interviewsOut) continue;
      byCat.set(p.broadCategorySlug, (byCat.get(p.broadCategorySlug) ?? 0) + 1);
      const subKey = `${p.broadCategorySlug}::${p.subCategorySlug}`;
      bySub.set(subKey, (bySub.get(subKey) ?? 0) + 1);
      byCountry.set(p.country, (byCountry.get(p.country) ?? 0) + 1);
    }
    return { byCat, bySub, byCountry };
  }, [programs]);

  const visiblePrograms = filteredPrograms.slice(0, visibleCount);
  const countriesList = showAllCountries
    ? cycle.countries
    : cycle.countries.slice(0, 6);

  const sidebarContent = (
    <div className="space-y-5 text-xs">
      <label className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 cursor-pointer hover:border-border/80">
        <span className="font-medium text-foreground">Watchlist only</span>
        <span className="flex items-center gap-2">
          <span className="font-mono text-muted-foreground">{watchlist.count}</span>
          <input
            type="checkbox"
            checked={filters.watch}
            onChange={(e) => updateFilter("watch", e.target.checked)}
            className="accent-primary"
          />
        </span>
      </label>

      <FacetGroup
        title="Interview invites"
        selected={filters.invites}
        onSelect={(v) => updateFilter("invites", v as InterviewFilter)}
        items={[
          { value: "any_out", label: "Invites out (all)", count: facets.inviteCounts.any_out },
          { value: "verified", label: "Verified", count: facets.inviteCounts.verified },
          { value: "unverified", label: "Reported (unverified)", count: facets.inviteCounts.unverified },
          { value: "none", label: "None reported", count: facets.inviteCounts.none },
        ]}
      />

      <FacetGroup
        title="Round"
        selected={filters.round}
        onSelect={(v) => updateFilter("round", v)}
        items={(["round_1", "final_single", "unknown"] as InterviewRound[]).map((r) => ({
          value: r,
          label: r === "unknown" ? "Not reported" : getRoundLabel(r),
          count: facets.roundCounts.get(r) ?? 0,
        }))}
      />

      <FacetGroup
        title="Format"
        selected={filters.fmt}
        onSelect={(v) => updateFilter("fmt", v)}
        items={(["virtual", "in_person", "hybrid", "unknown"] as InterviewFormat[]).map((m) => ({
          value: m,
          label: m === "unknown" ? "Not reported" : getFormatLabel(m),
          count: facets.fmtCounts.get(m) ?? 0,
        }))}
      />

      <FacetGroup
        title="Citizenship notified"
        selected={filters.cit}
        onSelect={(v) => updateFilter("cit", v)}
        items={(["both", "domestic_only", "international_only", "unknown"] as CitizenshipCode[]).map(
          (c) => ({
            value: c,
            label: c === "unknown" ? "Not reported" : getCitizenshipLabel(c),
            count: facets.citCounts.get(c) ?? 0,
          })
        )}
      />

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Category
          </h3>
          {(filters.cat || filters.sub) && (
            <button
              type="button"
              onClick={() => selectCategory("", "")}
              className="text-[11px] text-primary hover:underline"
            >
              Reset
            </button>
          )}
        </div>

        <div className="space-y-0.5">
          {cycle.categoryTree.map((cat) => {
            const catCount = facets.catCounts.get(cat.slug) ?? 0;
            const isSelected = filters.cat === cat.slug;
            const isExpanded = expandedCat === cat.slug || isSelected;
            return (
              <div key={cat.slug}>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCat((cur) => (cur === cat.slug ? "" : cat.slug))
                    }
                    className="p-0.5 text-muted-foreground hover:text-foreground shrink-0"
                    aria-label={isExpanded ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      selectCategory(isSelected && !filters.sub ? "" : cat.slug, "")
                    }
                    className={`flex-1 flex items-center justify-between gap-2 rounded px-2 py-1 text-left transition-colors ${
                      isSelected && !filters.sub
                        ? "bg-primary/15 text-primary font-medium"
                        : isSelected
                        ? "text-foreground font-medium"
                        : "text-secondary-foreground hover:bg-secondary/60"
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                      {catCount}
                    </span>
                  </button>
                </div>

                {isExpanded && (
                  <div className="ml-5 pl-2 border-l border-border space-y-0.5 py-0.5">
                    {cat.subCategories.map((sub) => {
                      const subSelected =
                        filters.cat === cat.slug && filters.sub === sub.slug;
                      const subCount =
                        facets.subCounts.get(`${cat.slug}::${sub.slug}`) ?? 0;
                      return (
                        <button
                          key={sub.slug}
                          type="button"
                          onClick={() =>
                            selectCategory(cat.slug, subSelected ? "" : sub.slug)
                          }
                          className={`w-full flex items-center justify-between gap-2 rounded px-2 py-1 text-left transition-colors ${
                            subSelected
                              ? "bg-primary/15 text-primary font-medium"
                              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                          }`}
                        >
                          <span className="truncate">{sub.name}</span>
                          <span className="font-mono text-[11px] shrink-0">
                            {subCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <FacetGroup
          title="Country"
          selected={filters.country}
          onSelect={(v) => updateFilter("country", v)}
          items={countriesList.map((c) => ({
            value: c.name,
            label: c.name,
            count: facets.countryCounts.get(c.name) ?? 0,
          }))}
        />
        {cycle.countries.length > 6 && (
          <button
            type="button"
            onClick={() => setShowAllCountries((v) => !v)}
            className="px-2 text-[11px] text-primary hover:underline"
          >
            {showAllCountries
              ? "Show fewer countries"
              : `Show all ${cycle.countries.length} countries`}
          </button>
        )}
      </div>

      <FacetGroup
        title="Degree"
        selected={filters.degree}
        onSelect={(v) => updateFilter("degree", v)}
        items={cycle.degrees.map((d) => ({
          value: d.name,
          label: d.name,
          count: facets.degreeCounts.get(d.name) ?? 0,
        }))}
      />
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link href="/communities" className="hover:text-foreground">
              Community
            </Link>
            <span>/</span>
            <span>{community.category}</span>
            <span>/</span>
            <span className="font-mono text-foreground">{cycle.label}</span>
            <span>·</span>
            <span>Updated {formatShortDate(cycle.lastSyncedAt)}</span>
            {community.sources && community.sources[0] && (
              <>
                <span>·</span>
                <SourceCitationLink source={community.sources[0]} compact />
                <span>· Daily sync</span>
              </>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight flex flex-wrap items-center gap-2.5">
            <span>{community.name}</span>
            <LevelBadge level={community.level} />
          </h1>
          <p className="text-xs text-muted-foreground">
            {cycle.kpis.programCount} programs · {cycle.kpis.institutionCount} schools ·{" "}
            <button
              type="button"
              onClick={() => {
                setTab("programs");
                updateFilter("invites", filters.invites === "any_out" ? "" : "any_out");
              }}
              className="text-academia hover:underline font-medium"
            >
              {cycle.kpis.interviewsOutCount} with interview invites out
            </button>
            {" · Final acceptances & rejections are tracked on GradCafe."}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs">
          <ShareTrackerButton path={basePath} />
          <Link
            href={`/sign-in?redirect_url=${encodeURIComponent(basePath)}`}
            className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:opacity-90"
          >
            Sign in to add report
          </Link>
        </div>
      </div>

      {/* Latest interview invite reports at a glance */}
      {tab === "programs" &&
        interviewReports.length > 0 &&
        !filters.q &&
        activeFilterChips.length === 0 && (
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="px-3.5 py-2 border-b border-border flex items-center justify-between text-[11px] bg-secondary/25">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground">
                Latest interview reports
              </span>
              <button
                type="button"
                onClick={() => setTab("reports")}
                className="text-primary hover:underline"
              >
                All {interviewReports.length} reports
              </button>
            </div>
            <div className="divide-y divide-border text-xs">
              {interviewReports.slice(0, 4).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => updateFilter("q", r.university)}
                  className="w-full text-left px-3.5 py-1.5 flex items-center justify-between gap-3 hover:bg-secondary/30 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] text-muted-foreground w-12 shrink-0">
                      {formatShortDate(r.dateReceived ?? r.datePosted)}
                    </span>
                    <span className="font-medium text-foreground truncate">
                      {r.university}
                    </span>
                    <span className="text-muted-foreground truncate hidden sm:inline">
                      {r.program}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] capitalize text-muted-foreground hidden md:inline">
                      {r.citizenship === "unknown" ? "—" : r.citizenship}
                    </span>
                    <InviteBadge verified={r.verified} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

      {/* Navigation Tabs */}
      <nav className="flex items-center gap-1 overflow-x-auto border-b border-border">
        <TabBtn
          active={tab === "programs"}
          onClick={() => setTab("programs")}
          label="Programs"
          count={filteredPrograms.length}
        />
        <TabBtn
          active={tab === "categories"}
          onClick={() => setTab("categories")}
          label="Categories"
          count={cycle.categoryTree.length}
        />
        <TabBtn
          active={tab === "timeline"}
          onClick={() => setTab("timeline")}
          label="Invite dates"
        />
        <TabBtn
          active={tab === "reports"}
          onClick={() => setTab("reports")}
          label="Interview reports"
          count={interviewReports.length}
        />
        <TabBtn
          active={tab === "updates"}
          onClick={() => setTab("updates")}
          label="Coordinator updates"
          count={programUpdates.length}
        />
        <TabBtn
          active={tab === "stats"}
          onClick={() => setTab("stats")}
          label="Invited profiles"
          count={applicantStats.length}
        />
        <TabBtn
          active={tab === "polls"}
          onClick={() => setTab("polls")}
          label="Polls"
          count={polls.length}
        />
      </nav>

      {/* Search Bar */}
      {(tab === "programs" || tab === "updates" || tab === "reports" || tab === "timeline") && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                value={filters.q}
                onChange={(e) => updateFilter("q", e.target.value)}
                placeholder="Search university, alias (UCSD, ASU, MIT, WashU), program, category, or country"
                className="w-full h-10 rounded-md border border-border bg-card pl-9 pr-14 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/60"
              />
              {filters.q ? (
                <button
                  type="button"
                  onClick={() => updateFilter("q", "")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <kbd className="hidden sm:inline absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                  /
                </kbd>
              )}
            </div>

            {tab === "programs" && (
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className="lg:hidden inline-flex items-center gap-1.5 h-10 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>
                  Filters
                  {activeFilterChips.length > 0
                    ? ` (${activeFilterChips.length})`
                    : ""}
                </span>
              </button>
            )}
          </div>

          {matchedInstitutions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">Institutions:</span>
              {matchedInstitutions.map((inst) => (
                <Link
                  key={inst.slug}
                  href={`${basePath}/u/${inst.slug}`}
                  className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-0.5 text-foreground hover:border-primary/60 hover:text-primary"
                >
                  <span>{inst.name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {inst.interviewsOutCount}/{inst.programCount}
                  </span>
                </Link>
              ))}
            </div>
          )}

          {activeFilterChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-1 rounded border border-primary/35 bg-primary/10 px-2 py-0.5 text-primary hover:bg-primary/15"
                >
                  <span>{chip.label}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearAll}
                className="px-1.5 text-muted-foreground hover:text-foreground underline"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}

      {/* PROGRAMS TAB — Separate procedure columns */}
      {tab === "programs" && (
        <div className="grid grid-cols-1 lg:grid-cols-[248px_1fr] gap-6 items-start">
          <aside className="hidden lg:block sticky top-18 max-h-[calc(100vh-5.5rem)] overflow-y-auto pr-2">
            {sidebarContent}
          </aside>

          {mobileFiltersOpen && (
            <div className="lg:hidden rounded-lg border border-border bg-card p-4">
              {sidebarContent}
            </div>
          )}

          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                <strong className="text-foreground font-mono">
                  {filteredPrograms.length}
                </strong>{" "}
                programs
                {filteredPrograms.length > visibleCount && ` (showing ${visibleCount})`}
              </span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Sort results"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "recent" | "alpha")}
                  className="h-7 rounded border border-border bg-card px-2 text-xs text-foreground"
                >
                  <option value="recent">Sort: Latest invite</option>
                  <option value="alpha">Sort: Institution A-Z</option>
                </select>
                <div className="inline-flex rounded border border-border bg-card p-0.5">
                  <button
                    type="button"
                    onClick={() => setLayoutMode("table")}
                    aria-label="Table view"
                    title="Table"
                    className={`rounded p-1 ${
                      layoutMode === "table"
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode("cards")}
                    aria-label="Card view"
                    title="Cards"
                    className={`rounded p-1 ${
                      layoutMode === "cards"
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {filteredPrograms.length === 0 ? (
              <div className="rounded-lg border border-border bg-card p-8 text-center space-y-2">
                <p className="text-sm font-medium">No matching programs</p>
                <p className="text-xs text-muted-foreground">
                  {filters.watch
                    ? "Bookmark programs to add them to your local watchlist."
                    : "Remove one or more filters to widen the list."}
                </p>
                <button
                  type="button"
                  onClick={clearAll}
                  className="mt-1 rounded border border-border bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-secondary/80"
                >
                  Clear filters
                </button>
              </div>
            ) : layoutMode === "table" ? (
              <div className="rounded-lg border border-border bg-card overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-secondary/35 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <tr>
                      <th className="py-2 pl-3 pr-1 w-9" aria-label="Watchlist" />
                      <th className="py-2 px-2.5 font-medium">
                        <button
                          type="button"
                          onClick={() => setSortBy("alpha")}
                          className={`uppercase tracking-wider hover:text-foreground ${
                            sortBy === "alpha" ? "text-foreground" : ""
                          }`}
                        >
                          Institution{sortBy === "alpha" ? " ↑" : ""}
                        </button>
                      </th>
                      <th className="py-2 px-2.5 font-medium">Program</th>
                      <th className="py-2 px-2.5 font-medium">Invites</th>
                      <th className="py-2 px-2.5 font-medium whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSortBy("recent")}
                          className={`uppercase tracking-wider hover:text-foreground ${
                            sortBy === "recent" ? "text-foreground" : ""
                          }`}
                        >
                          Invite date{sortBy === "recent" ? " ↓" : ""}
                        </button>
                      </th>
                      <th className="py-2 px-2.5 font-medium hidden md:table-cell">Round</th>
                      <th className="py-2 px-2.5 font-medium hidden sm:table-cell">Format</th>
                      <th className="py-2 px-2.5 font-medium hidden xl:table-cell whitespace-nowrap">Interview dates</th>
                      <th className="py-2 pl-2.5 pr-3.5 font-medium hidden lg:table-cell">Citizenship</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visiblePrograms.map((p) => (
                      <tr key={p.slug} className="hover:bg-secondary/25">
                        <td className="py-2 pl-3 pr-1">
                          <WatchlistButton
                            communityKey={community.slug}
                            programSlug={p.slug}
                            compact
                          />
                        </td>
                        <td
                          className="py-2 px-2.5 whitespace-nowrap max-w-[175px] truncate"
                          title={p.institutionName}
                        >
                          <Link
                            href={`${basePath}/u/${p.institutionSlug}`}
                            className="text-secondary-foreground hover:text-foreground"
                          >
                            {p.institutionName}
                          </Link>
                          {p.country !== "United States" && (
                            <span className="ml-1.5 text-[10px] text-muted-foreground">
                              {p.country}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 max-w-[230px]" title={p.programName}>
                          <Link
                            href={`${basePath}/p/${p.slug}`}
                            className="font-medium text-foreground hover:text-primary block truncate"
                          >
                            {p.programName}
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              selectCategory(p.broadCategorySlug, p.subCategorySlug)
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground hover:underline truncate block"
                          >
                            {p.subCategory}
                          </button>
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <InterviewCell
                            out={p.interviewsOut}
                            verified={p.interviewVerified}
                          />
                        </td>
                        <td className="py-2 px-2.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {formatShortDate(p.latestInviteDate)}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap hidden md:table-cell">
                          <RoundBadge value={p.round} />
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap hidden sm:table-cell">
                          <FormatBadge value={p.format} />
                        </td>
                        <td
                          className="py-2 px-2.5 text-[11px] text-muted-foreground whitespace-nowrap max-w-[140px] truncate hidden xl:table-cell"
                          title={p.interviewDatesText ?? undefined}
                        >
                          {p.interviewDatesText ?? "—"}
                        </td>
                        <td className="py-2 pl-2.5 pr-3.5 whitespace-nowrap hidden lg:table-cell">
                          <CitizenshipBadge value={p.citizenship} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visiblePrograms.map((p) => (
                  <article
                    key={p.slug}
                    className="rounded-lg border border-border bg-card p-4 flex flex-col justify-between gap-3 hover:border-primary/45 transition-colors"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`${basePath}/u/${p.institutionSlug}`}
                          className="text-xs text-muted-foreground hover:text-foreground truncate"
                        >
                          {p.institutionName}
                        </Link>
                        <WatchlistButton
                          communityKey={community.slug}
                          programSlug={p.slug}
                          compact
                        />
                      </div>
                      <Link
                        href={`${basePath}/p/${p.slug}`}
                        className="text-sm font-semibold text-foreground hover:text-primary transition-colors block leading-snug"
                      >
                        {p.programName}
                      </Link>
                      <p className="text-[11px] text-muted-foreground">
                        {p.broadCategory} › {p.subCategory}
                      </p>
                    </div>

                    <dl className="grid grid-cols-2 gap-2 pt-2.5 border-t border-border/60 text-[11px]">
                      <div>
                        <dt className="text-muted-foreground">Invites</dt>
                        <dd className="mt-0.5">
                          <InterviewCell out={p.interviewsOut} verified={p.interviewVerified} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Invite date</dt>
                        <dd className="mt-0.5 font-mono text-foreground">
                          {formatShortDate(p.latestInviteDate)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Round</dt>
                        <dd className="mt-0.5">
                          <RoundBadge value={p.round} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Format</dt>
                        <dd className="mt-0.5">
                          <FormatBadge value={p.format} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Citizenship</dt>
                        <dd className="mt-0.5">
                          <CitizenshipBadge value={p.citizenship} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Interview dates</dt>
                        <dd className="mt-0.5 text-secondary-foreground truncate">
                          {p.interviewDatesText ?? "—"}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            )}

            {filteredPrograms.length > visibleCount && (
              <div className="pt-2 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + 50)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-secondary"
                >
                  Show more ({filteredPrograms.length - visibleCount} remaining)
                </button>
                {filteredPrograms.length <= 250 && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount(filteredPrograms.length)}
                    className="rounded-md border border-border bg-background px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary"
                  >
                    Show all ({filteredPrograms.length})
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CATEGORIES TAB */}
      {tab === "categories" && (
        <div className="space-y-4">
          <div className="text-xs text-muted-foreground">
            <strong className="text-foreground font-mono">{cycle.kpis.programCount}</strong> programs grouped by category, sub-category, and country. Selecting any item opens the list with clean filters.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {cycle.categoryTree.map((cat) => {
              const catInvites = categoryInviteStats.byCat.get(cat.slug) ?? 0;
              return (
                <section
                  key={cat.slug}
                  className="rounded-lg border border-border bg-card p-4 space-y-3"
                >
                  <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
                    <button
                      type="button"
                      onClick={() => {
                        setVisibleCount(40);
                        setFilters({ ...DEFAULT_FILTERS, cat: cat.slug, sub: "" });
                        setExpandedCat(cat.slug);
                        setTab("programs");
                      }}
                      className="text-sm font-semibold text-foreground hover:text-primary text-left"
                    >
                      {cat.name}
                    </button>
                    <span className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                      {cat.count} ·{" "}
                      <span className="text-academia">{catInvites} invites out</span>
                    </span>
                  </div>

                  <div className="space-y-1">
                    {cat.subCategories.map((sub) => {
                      const subInvites =
                        categoryInviteStats.bySub.get(`${cat.slug}::${sub.slug}`) ?? 0;
                      return (
                        <button
                          key={sub.slug}
                          type="button"
                          onClick={() => {
                            setVisibleCount(40);
                            setFilters({
                              ...DEFAULT_FILTERS,
                              cat: cat.slug,
                              sub: sub.slug,
                            });
                            setExpandedCat(cat.slug);
                            setTab("programs");
                          }}
                          className="w-full flex items-center justify-between gap-3 rounded px-2 py-1.5 text-xs hover:bg-secondary/60 text-left transition-colors"
                        >
                          <span className="text-secondary-foreground truncate">
                            {sub.name}
                          </span>
                          <span className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                            <span className="text-muted-foreground">{sub.count}</span>
                            <span
                              className={`w-16 text-right ${
                                subInvites > 0
                                  ? "text-academia"
                                  : "text-muted-foreground/50"
                              }`}
                            >
                              {subInvites} out
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          <section className="rounded-lg border border-border bg-card p-4 space-y-3">
            <h2 className="text-sm font-semibold">By country</h2>
            <div className="flex flex-wrap gap-1.5">
              {cycle.countries.map((c) => {
                const countryInvites = categoryInviteStats.byCountry.get(c.name) ?? 0;
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      setVisibleCount(40);
                      setFilters({ ...DEFAULT_FILTERS, country: c.name });
                      setTab("programs");
                    }}
                    className="inline-flex items-center gap-1.5 rounded border border-border bg-background px-2.5 py-1 text-xs hover:border-primary/60 hover:text-primary"
                  >
                    <span>{c.name}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {c.count}
                    </span>
                    {countryInvites > 0 && (
                      <span className="font-mono text-[10px] text-academia">
                        ({countryInvites} out)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* INVITE DATES TIMELINE */}
      {tab === "timeline" && (
        <WaveTimelineView
          basePath={basePath}
          communitySlug={community.slug}
          programs={filteredPrograms}
        />
      )}

      {/* INTERVIEW REPORTS */}
      {tab === "reports" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filter reports by category"
              value={filters.cat}
              onChange={(e) => selectCategory(e.target.value, "")}
              className="h-8 rounded border border-border bg-card px-2.5 text-foreground"
            >
              <option value="">All categories</option>
              {cycle.categoryTree.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter reports by citizenship"
              value={reportCitizenship}
              onChange={(e) =>
                setReportCitizenship(e.target.value as "" | "domestic" | "international")
              }
              className="h-8 rounded border border-border bg-card px-2.5 text-foreground"
            >
              <option value="">All citizenships</option>
              <option value="domestic">Domestic</option>
              <option value="international">International</option>
            </select>
            <span className="text-muted-foreground">
              {filteredReports.length} interview reports
            </span>
            {(filters.cat || reportCitizenship || filters.q.trim()) && (
              <button
                type="button"
                onClick={() => {
                  selectCategory("", "");
                  setReportCitizenship("");
                  updateFilter("q", "");
                }}
                className="text-primary hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          {filteredReports.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-xs text-muted-foreground">
              No interview reports match these filters.
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-card divide-y divide-border overflow-hidden">
              {filteredReports.map((r) => (
                <div
                  key={r.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-secondary/20 transition-colors"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          updateFilter("q", r.university);
                          setTab("programs");
                        }}
                        className="font-semibold text-foreground hover:text-primary text-left"
                      >
                        {r.university}
                      </button>
                      <span className="text-muted-foreground">{r.program}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {r.broadCategory} › {r.subCategory}
                      {r.note ? ` · ${r.note}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="capitalize text-muted-foreground">
                      {r.citizenship === "unknown" ? "—" : r.citizenship}
                    </span>
                    <InviteBadge verified={r.verified} />
                    <span className="font-mono text-muted-foreground text-right whitespace-nowrap">
                      {formatShortDate(r.dateReceived ?? r.datePosted)}
                      {r.timeReceived ? ` · ${r.timeReceived}` : ""}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* COORDINATOR UPDATES */}
      {tab === "updates" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filter updates by category"
              value={filters.cat}
              onChange={(e) => selectCategory(e.target.value, "")}
              className="h-8 rounded border border-border bg-card px-2.5 text-foreground"
            >
              <option value="">All categories</option>
              {cycle.categoryTree.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter updates by type"
              value={updateCategory}
              onChange={(e) => setUpdateCategory(e.target.value)}
              className="h-8 rounded border border-border bg-card px-2.5 text-foreground"
            >
              <option value="">All types</option>
              {updateCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span className="text-muted-foreground">
              {filteredUpdates.length} verified replies
            </span>
            {(filters.cat || updateCategory || filters.q.trim()) && (
              <button
                type="button"
                onClick={() => {
                  selectCategory("", "");
                  setUpdateCategory("");
                  updateFilter("q", "");
                }}
                className="text-primary hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          {filteredUpdates.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-xs text-muted-foreground">
              No coordinator updates match these filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredUpdates.map((u) => (
                <article
                  key={u.id}
                  className="rounded-lg border border-border bg-card p-4 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            updateFilter("q", u.university);
                            setTab("programs");
                          }}
                          className="text-xs text-muted-foreground hover:text-primary text-left"
                        >
                          {u.university}
                        </button>
                        <h3 className="text-sm font-semibold text-foreground">
                          {u.program}
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                          {u.broadCategory} › {u.subCategory}
                        </p>
                      </div>
                      <span className="rounded border border-border bg-secondary/50 px-1.5 py-0.5 text-[10px] text-secondary-foreground shrink-0">
                        {u.category}
                      </span>
                    </div>
                    <p className="text-xs text-secondary-foreground leading-relaxed">
                      {u.summary}
                    </p>
                    {u.notes && (
                      <p className="text-[11px] text-muted-foreground">
                        {u.notes}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px] text-muted-foreground">
                    <span>
                      {u.source}
                      {u.datePosted ? ` · ${formatShortDate(u.datePosted)}` : ""}
                    </span>
                    {u.keyDates && (
                      <span className="font-mono text-foreground">{u.keyDates}</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* INVITED PROFILES */}
      {tab === "stats" && (
        <ApplicantStatsView
          stats={applicantStats}
          categoryTree={cycle.categoryTree}
          selectedCategorySlug={filters.cat}
          onSelectCategory={(slug) => selectCategory(slug, "")}
          onSelectUniversity={(university) => {
            updateFilter("q", university);
            setTab("programs");
          }}
        />
      )}

      {/* POLLS */}
      {tab === "polls" && <PollsView basePath={basePath} polls={polls} />}
    </div>
  );
}

function FacetGroup({
  title,
  items,
  selected,
  onSelect,
}: {
  title: string;
  items: { value: string; label: string; count: number }[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        {selected && (
          <button
            type="button"
            onClick={() => onSelect("")}
            className="text-[11px] text-primary hover:underline"
          >
            Reset
          </button>
        )}
      </div>
      <div className="space-y-0.5">
        {items.map((item) => {
          const active = selected === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => onSelect(active ? "" : item.value)}
              className={`w-full flex items-center justify-between gap-2 rounded px-2 py-1 text-left transition-colors ${
                active
                  ? "bg-primary/15 text-primary font-medium"
                  : item.count === 0
                  ? "text-muted-foreground/50 hover:bg-secondary/30"
                  : "text-secondary-foreground hover:bg-secondary/60"
              }`}
            >
              <span className="truncate">{item.label}</span>
              <span className="font-mono text-[11px] shrink-0">{item.count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
        active
          ? "border-primary text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      <span>{label}</span>
      {typeof count === "number" && (
        <span className="font-mono text-[11px] text-muted-foreground">
          {count}
        </span>
      )}
    </button>
  );
}

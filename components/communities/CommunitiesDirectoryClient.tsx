"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { ExternalLink, Search, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { resolveCanonicalDiscipline } from "@/lib/communities/dedup";
import { SHEET_SOURCES } from "@/lib/communities/sources";
import type {
  CommunityDirectoryEntry,
  EducationLevel,
} from "@/lib/communities/types";
import { formatShortDate } from "@/lib/communities/types";
import { InviteBadge } from "./CommunityBadges";
import { LevelBadge } from "./LevelBadge";
import { ShareTrackerButton } from "./ShareTrackerButton";
import { SourceCitationLink } from "./SourceCitationLink";

export function CommunitiesDirectoryClient({
  entries,
}: {
  entries: CommunityDirectoryEntry[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawLevel = searchParams.get("level");
  const levelFilter: "all" | EducationLevel =
    rawLevel === "graduate" || rawLevel === "undergraduate" ? rawLevel : "all";
  const setLevelFilter = (next: "all" | EducationLevel) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "all") params.delete("level");
    else params.set("level", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const [query, setQuery] = useState("");
  const liveTrackers = useQuery(api.communities.listTrackers, { limit: 100 });
  const liveSources = useQuery(api.communities.listSources, {});

  const liveSourceMap = useMemo(() => {
    const map = new Map<string, NonNullable<typeof liveSources>[number]>();
    for (const s of liveSources ?? []) map.set(s.sourceId, s);
    return map;
  }, [liveSources]);

  const combinedEntries = useMemo<CommunityDirectoryEntry[]>(() => {
    const merged: CommunityDirectoryEntry[] = [...entries];
    const seenKeys = new Set(
      entries.map((e) => `${e.community.slug}/${e.community.activeCycle}`)
    );
    for (const t of liveTrackers ?? []) {
      const key = `${t.slug}/${t.cycle}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      merged.push({
        community: {
          slug: t.slug,
          name: t.name,
          shortName: t.shortName,
          level: t.level,
          category: t.disciplineLabel,
          categorySlug: t.disciplineSlug,
          degreeGroup: t.degreeGroup,
          degreeLevel: t.degreeLabel,
          description: t.description,
          accentColor: t.level === "undergraduate" ? "industry" : "academia",
          activeCycle: t.cycle,
          historicalCycles: [],
          enabledModules: ["programs"],
        },
        activeCycleLabel: t.cycle,
        kpis: {
          programCount: t.programCount,
          institutionCount: t.institutionCount,
          interviewsOutCount: t.interviewsOutCount,
          verifiedCount: t.verifiedCount,
          internationalNotifiedCount: 0,
          domesticOnlyCount: 0,
          updatesCount: 0,
          statsCount: 0,
          pollVotesTotal: 0,
        },
        verifiedInterviewsCount: t.verifiedCount,
        lastSyncedAt: new Date(t.updatedAt).toISOString().slice(0, 10),
        topCategories: [],
        latestReports: [],
        sources: [],
      });
    }
    return merged;
  }, [entries, liveTrackers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const resolved = q ? resolveCanonicalDiscipline(q) : null;
    return combinedEntries.filter((e) => {
      if (levelFilter !== "all" && e.community.level !== levelFilter) return false;
      if (q) {
        if (resolved && e.community.categorySlug === resolved.slug) return true;
        const catsText = e.topCategories.map((c) => c.name).join(" ");
        const hay = `${e.community.name} ${e.community.shortName} ${e.community.category} ${e.community.degreeLevel} ${e.community.description} ${catsText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedEntries, levelFilter, query]);

  const gradCount = combinedEntries.filter((e) => e.community.level === "graduate").length;
  const ugCount = combinedEntries.filter((e) => e.community.level === "undergraduate").length;

  const latestInvites = useMemo(() => {
    return filtered
      .flatMap((e) =>
        e.latestReports.map((r) => ({
          ...r,
          level: e.community.level,
          communitySlug: e.community.slug,
          communityCycle: e.community.activeCycle,
        }))
      )
      .sort((a, b) => {
        const da = a.dateReceived ?? a.datePosted ?? "";
        const db = b.dateReceived ?? b.datePosted ?? "";
        return db.localeCompare(da);
      })
      .slice(0, 8);
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs self-start">
          {(
            [
              { id: "all", label: `All (${combinedEntries.length})` },
              { id: "graduate", label: `Graduate (${gradCount})` },
              { id: "undergraduate", label: `Undergraduate (${ugCount})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLevelFilter(opt.id)}
              className={`rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                levelFilter === opt.id
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by field, category, or alias"
            className="w-full h-9 rounded-md border border-border bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/60"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live Boards */}
      <section className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-muted-foreground">
              {levelFilter === "undergraduate" && !query.trim()
                ? "No undergraduate boards yet."
                : "No boards match that filter."}
            </span>
            <Link
              href={
                levelFilter === "undergraduate"
                  ? "/communities/new?level=undergraduate"
                  : "/communities/new"
              }
              className="rounded-md border border-border bg-secondary px-3 py-1.5 font-medium text-foreground hover:bg-secondary/80 self-start"
            >
              New board
            </Link>
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-secondary/35 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Board</th>
                  <th className="py-2.5 px-3 font-medium">Level</th>
                  <th className="py-2.5 px-3 font-medium hidden sm:table-cell">Cycle</th>
                  <th className="py-2.5 px-3 font-medium text-right">Programs</th>
                  <th className="py-2.5 px-3 font-medium text-right">Invites out</th>
                  <th className="py-2.5 px-3 font-medium text-right hidden md:table-cell">Verified</th>
                  <th className="py-2.5 px-4 font-medium text-right">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((e) => {
                  const base = `/communities/${e.community.slug}/${e.community.activeCycle}`;
                  return (
                    <Fragment key={e.community.slug}>
                      <tr className="hover:bg-secondary/20">
                        <td className="py-3 px-4">
                          <Link
                            href={base}
                            className="font-semibold text-sm text-foreground hover:text-primary"
                          >
                            {e.community.name}
                          </Link>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {e.community.category} · {e.community.degreeLevel}
                            {e.lastSyncedAt
                              ? ` · Updated ${formatShortDate(e.lastSyncedAt)}`
                              : ""}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <LevelBadge level={e.community.level} />
                        </td>
                        <td className="py-3 px-3 font-mono text-muted-foreground whitespace-nowrap hidden sm:table-cell">
                          {e.activeCycleLabel}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          {e.kpis?.programCount ?? 0}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-academia">
                          {e.kpis?.interviewsOutCount ?? 0}
                        </td>
                        <td className="py-3 px-3 text-right font-mono hidden md:table-cell">
                          {e.verifiedInterviewsCount}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <ShareTrackerButton path={base} />
                        </td>
                      </tr>
                      {e.topCategories.length > 0 && (
                        <tr className="bg-background/35">
                          <td colSpan={7} className="px-4 py-2.5 space-y-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-muted-foreground mr-1">
                                Categories:
                              </span>
                              {e.topCategories.map((cat) => (
                                <Link
                                  key={cat.slug}
                                  href={`${base}?cat=${encodeURIComponent(cat.slug)}`}
                                  className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-0.5 text-[11px] text-foreground hover:border-primary/60 hover:text-primary"
                                >
                                  <span>{cat.name}</span>
                                  <span className="font-mono text-[10px] text-muted-foreground">
                                    {cat.count}
                                  </span>
                                </Link>
                              ))}
                            </div>
                            {e.sources.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                                {e.sources.map((src) => (
                                  <SourceCitationLink key={src.sourceId} source={src} />
                                ))}
                                <span className="text-muted-foreground">
                                  · Syncs daily
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Latest Interview Reports */}
      {latestInvites.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Latest interview reports
            </h2>
            {filtered.length === 1 && (
              <Link
                href={`/communities/${filtered[0].community.slug}/${filtered[0].community.activeCycle}?tab=reports`}
                className="text-xs text-primary hover:underline"
              >
                View all
              </Link>
            )}
          </div>

          <div className="rounded-lg border border-border bg-card overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-secondary/35 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                <tr>
                  <th className="py-2 px-4 font-medium">Date</th>
                  <th className="py-2 px-2 font-medium hidden sm:table-cell">Level</th>
                  <th className="py-2 px-3 font-medium">Institution</th>
                  <th className="py-2 px-3 font-medium">Program</th>
                  <th className="py-2 px-3 font-medium hidden md:table-cell">Category</th>
                  <th className="py-2 px-3 font-medium hidden lg:table-cell">Citizenship</th>
                  <th className="py-2 px-4 font-medium text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {latestInvites.map((r) => {
                  const href = `/communities/${r.communitySlug}/${r.communityCycle}?q=${encodeURIComponent(r.university)}`;
                  return (
                    <tr key={r.id} className="hover:bg-secondary/20">
                      <td className="py-2 px-4 font-mono text-muted-foreground whitespace-nowrap">
                        {formatShortDate(r.dateReceived ?? r.datePosted)}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap hidden sm:table-cell">
                        <LevelBadge level={r.level} />
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <Link
                          href={href}
                          className="font-medium text-foreground hover:text-primary"
                        >
                          {r.university}
                        </Link>
                      </td>
                      <td className="py-2 px-3 text-muted-foreground truncate max-w-xs">
                        <Link href={href} className="hover:text-foreground">
                          {r.program}
                        </Link>
                      </td>
                      <td className="py-2 px-3 text-muted-foreground hidden md:table-cell whitespace-nowrap">
                        {r.subCategory}
                      </td>
                      <td className="py-2 px-3 capitalize text-muted-foreground hidden lg:table-cell whitespace-nowrap">
                        {r.citizenship === "unknown" ? "—" : r.citizenship}
                      </td>
                      <td className="py-2 px-4 text-right whitespace-nowrap">
                        <InviteBadge verified={r.verified} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Source Spreadsheets Registry */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Source spreadsheets
          </h2>
          <span className="text-[11px] text-muted-foreground">
            Public community sheets checked once daily · rows are routed by field and degree
          </span>
        </div>
        <div className="rounded-lg border border-border bg-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/25 text-[11px] text-muted-foreground">
                <th className="py-2 pl-4 pr-3 font-medium">Source sheet</th>
                <th className="py-2 px-2 font-medium">Level</th>
                <th className="py-2 px-2 font-medium whitespace-nowrap">Cycle</th>
                <th className="py-2 px-2 font-medium hidden sm:table-cell">Status</th>
                <th className="py-2 pl-2 pr-4 font-medium hidden md:table-cell">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SHEET_SOURCES.filter((s) =>
                levelFilter === "all" ? true : s.level === levelFilter
              ).map((src) => (
                <tr key={src.id} className="hover:bg-secondary/20">
                  <td className="py-2 pl-4 pr-3">
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary hover:underline"
                    >
                      <span>{src.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                    </a>
                    {src.tabName && (
                      <span className="block text-[11px] text-muted-foreground">
                        Tab: {src.tabName}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap">
                    <LevelBadge level={src.level} />
                  </td>
                  <td className="py-2 px-2 font-mono text-muted-foreground whitespace-nowrap">
                    {src.cycle}
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap hidden sm:table-cell">
                    {(() => {
                      const live = liveSourceMap.get(src.id);
                      if (live) {
                        const ok = live.syncStatus === "ok" || live.syncStatus === "unchanged";
                        return (
                          <div className="space-y-0.5">
                            <span
                              className={`text-[11px] font-medium ${
                                ok
                                  ? "text-academia"
                                  : live.syncStatus === "running"
                                  ? "text-sky-300"
                                  : "text-amber-400"
                              }`}
                            >
                              {live.syncStatus.replace(/_/g, " ")}
                            </span>
                            {live.lastUniqueKeyCount !== undefined && (
                              <span className="block text-[10px] font-mono text-muted-foreground">
                                {live.lastUniqueKeyCount} programs
                              </span>
                            )}
                          </div>
                        );
                      }
                      return (
                        <span
                          className={`text-[11px] ${
                            src.status === "active" && src.verifiedReadable
                              ? "text-academia"
                              : "text-muted-foreground"
                          }`}
                        >
                          {src.verifiedReadable
                            ? src.status === "active"
                              ? "Active · readable"
                              : src.status === "defunct"
                              ? "Defunct · readable"
                              : "Archive · readable"
                            : "Discovered · unverified"}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="py-2 pl-2 pr-4 text-[11px] text-muted-foreground hidden md:table-cell max-w-md">
                    {src.schemaHints.notes ?? "From Master Link Directory"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

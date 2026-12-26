"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { DiscoveryProgramItem } from "@/lib/communities/types";
import { formatShortDate } from "@/lib/communities/types";
import {
  CitizenshipBadge,
  FormatBadge,
  InterviewCell,
  RoundBadge,
} from "./CommunityBadges";
import { WatchlistButton } from "./WatchlistButton";

interface DayBucket {
  date: string;
  interviews: DiscoveryProgramItem[];
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function WaveTimelineView({
  basePath,
  communitySlug,
  programs,
}: {
  basePath: string;
  communitySlug: string;
  programs: DiscoveryProgramItem[];
}) {
  const { buckets, uniqueProgramCount, peakBucket } = useMemo(() => {
    const map = new Map<string, { date: string; seen: Set<string>; interviews: DiscoveryProgramItem[] }>();
    const uniqueSlugs = new Set<string>();

    for (const p of programs) {
      for (const d of p.interviewInviteDates) {
        if (!ISO_DATE_RE.test(d)) continue;
        let b = map.get(d);
        if (!b) {
          b = { date: d, seen: new Set(), interviews: [] };
          map.set(d, b);
        }
        if (!b.seen.has(p.slug)) {
          b.seen.add(p.slug);
          b.interviews.push(p);
          uniqueSlugs.add(p.slug);
        }
      }
    }

    const sorted: DayBucket[] = Array.from(map.values())
      .map((b) => ({
        date: b.date,
        interviews: b.interviews.sort((a, c) => {
          const cmp = a.institutionName.localeCompare(c.institutionName);
          return cmp !== 0 ? cmp : a.programName.localeCompare(c.programName);
        }),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const peak = sorted.reduce<DayBucket | null>(
      (best, cur) =>
        !best || cur.interviews.length > best.interviews.length ? cur : best,
      null
    );

    return { buckets: sorted, uniqueProgramCount: uniqueSlugs.size, peakBucket: peak };
  }, [programs]);

  const maxTotal = useMemo(
    () => Math.max(1, ...buckets.map((b) => b.interviews.length)),
    [buckets]
  );

  const [selectedDate, setSelectedDate] = useState<string | null>(
    buckets.length > 0 ? buckets[buckets.length - 1].date : null
  );

  const activeBucket =
    buckets.find((b) => b.date === selectedDate) ??
    buckets[buckets.length - 1] ??
    null;

  if (buckets.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center text-xs text-muted-foreground">
        No dated interview invites for the current filters.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Interview invite dates</h2>
            <p className="text-xs text-muted-foreground">
              Select a date to list programs that sent invitations that day.
            </p>
          </div>
          <p className="text-[11px] font-mono text-muted-foreground">
            {uniqueProgramCount} programs · {formatShortDate(buckets[0].date)} –{" "}
            {formatShortDate(buckets[buckets.length - 1].date)}
            {peakBucket && (
              <>
                {" "}· Peak: {formatShortDate(peakBucket.date)} (
                {peakBucket.interviews.length})
              </>
            )}
          </p>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="flex items-end gap-2 min-w-max h-44 px-1">
            {buckets.map((b) => {
              const isSelected = activeBucket?.date === b.date;
              const pct = (b.interviews.length / maxTotal) * 100;
              return (
                <button
                  key={b.date}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedDate(b.date)}
                  className={`flex flex-col items-center gap-1.5 rounded p-1.5 transition-colors ${
                    isSelected
                      ? "bg-secondary ring-1 ring-primary/60"
                      : "hover:bg-secondary/50"
                  }`}
                >
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {b.interviews.length}
                  </span>
                  <div className="w-8 h-28 flex flex-col-reverse rounded-sm bg-background p-0.5">
                    <div
                      className="w-full rounded-sm bg-academia"
                      style={{ height: `${Math.max(6, pct)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                    {formatShortDate(b.date)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {activeBucket && (
        <div className="rounded-lg border border-border bg-card overflow-x-auto">
          <div className="px-4 py-2.5 border-b border-border flex items-center justify-between text-xs bg-secondary/25">
            <span className="font-semibold text-foreground">
              {formatShortDate(activeBucket.date)}
            </span>
            <span className="text-muted-foreground">
              {activeBucket.interviews.length} programs
            </span>
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
              <tr>
                <th className="py-2 pl-3 pr-1 w-9" aria-label="Watchlist" />
                <th className="py-2 px-2.5 font-medium">Institution</th>
                <th className="py-2 px-2.5 font-medium">Program</th>
                <th className="py-2 px-2.5 font-medium">Invites</th>
                <th className="py-2 px-2.5 font-medium hidden md:table-cell">Round</th>
                <th className="py-2 px-2.5 font-medium hidden sm:table-cell">Format</th>
                <th className="py-2 px-2.5 font-medium hidden xl:table-cell whitespace-nowrap">Interview dates</th>
                <th className="py-2 pl-2.5 pr-4 font-medium hidden lg:table-cell">Citizenship</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {activeBucket.interviews.map((p) => (
                <tr key={p.slug} className="hover:bg-secondary/25">
                  <td className="py-2 pl-3 pr-1">
                    <WatchlistButton
                      communityKey={communitySlug}
                      programSlug={p.slug}
                      compact
                    />
                  </td>
                  <td
                    className="py-2 px-2.5 whitespace-nowrap max-w-[180px] truncate"
                    title={p.institutionName}
                  >
                    <Link
                      href={`${basePath}/u/${p.institutionSlug}`}
                      className="text-secondary-foreground hover:text-foreground"
                    >
                      {p.institutionName}
                    </Link>
                  </td>
                  <td className="py-2 px-2.5 max-w-[260px]" title={p.programName}>
                    <Link
                      href={`${basePath}/p/${p.slug}`}
                      className="font-medium text-foreground hover:text-primary block truncate"
                    >
                      {p.programName}
                    </Link>
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <InterviewCell
                      out={p.interviewsOut}
                      verified={p.interviewVerified}
                    />
                  </td>
                  <td className="py-2 px-2.5 hidden md:table-cell whitespace-nowrap">
                    <RoundBadge value={p.round} />
                  </td>
                  <td className="py-2 px-2.5 hidden sm:table-cell whitespace-nowrap">
                    <FormatBadge value={p.format} />
                  </td>
                  <td
                    className="py-2 px-2.5 text-[11px] text-muted-foreground whitespace-nowrap max-w-[140px] truncate hidden xl:table-cell"
                    title={p.interviewDatesText ?? undefined}
                  >
                    {p.interviewDatesText ?? "—"}
                  </td>
                  <td className="py-2 pl-2.5 pr-4 hidden lg:table-cell whitespace-nowrap">
                    <CitizenshipBadge value={p.citizenship} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePaginatedQuery, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { AlertTriangle, Search, Shield, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatShortDate } from "@/lib/communities/types";
import {
  CitizenshipBadge,
  FormatBadge,
  InterviewCell,
  RoundBadge,
} from "./CommunityBadges";
import { LevelBadge } from "./LevelBadge";
import { ShareTrackerButton } from "./ShareTrackerButton";
import { SourceCitationLink } from "./SourceCitationLink";
import { SubmitReportModal } from "./SubmitReportModal";

export function LiveBoardView({
  slug,
  cycle,
}: {
  slug: string;
  cycle: string;
}) {
  const { user, loading } = useAuth();
  const isSignedIn = !loading && Boolean(user);

  const tracker = useQuery(api.communities.getTrackerBySlug, { slug });

  if (tracker === undefined) {
    return (
      <div className="text-xs text-muted-foreground py-8">Loading board...</div>
    );
  }
  if (!tracker || tracker.cycle !== cycle) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center space-y-3 text-xs">
        <p className="text-foreground font-medium">Board not found.</p>
        <Link href="/communities" className="text-primary hover:underline">
          Back to Community
        </Link>
      </div>
    );
  }

  return (
    <LiveBoardContent
      tracker={tracker}
      basePath={`/communities/${tracker.slug}/${tracker.cycle}`}
      isSignedIn={isSignedIn}
    />
  );
}

function LiveBoardContent({
  tracker,
  basePath,
  isSignedIn,
}: {
  tracker: {
    _id: Id<"community_trackers">;
    slug: string;
    name: string;
    level: "graduate" | "undergraduate";
    disciplineLabel: string;
    degreeLabel: string;
    cycle: string;
    programCount: number;
    institutionCount: number;
    interviewsOutCount: number;
    verifiedCount: number;
  };
  basePath: string;
  isSignedIn: boolean;
}) {
  const [query, setQuery] = useState("");
  const [interviewsOnly, setInterviewsOnly] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    programId: Id<"community_programs">;
    label: string;
  } | null>(null);

  const citations = useQuery(api.communities.listBoardCitations, {
    trackerId: tracker._id,
  });
  const modAccess = useQuery(api.communities.getModeratorAccess, {
    trackerId: tracker._id,
  });

  const { results, status, loadMore } = usePaginatedQuery(
    api.communities.listProgramsByTracker,
    { trackerId: tracker._id, interviewsOnly: interviewsOnly || undefined },
    { initialNumItems: 50 }
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return results;
    return results.filter((p) => {
      const hay = `${p.institutionName} ${p.programName} ${p.broadCategory} ${p.subCategory} ${p.country ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [results, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link href="/communities" className="hover:text-foreground">
              Community
            </Link>
            <span>/</span>
            <span>{tracker.disciplineLabel}</span>
            <span>/</span>
            <span className="font-mono text-foreground">{tracker.cycle}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight flex flex-wrap items-center gap-2.5">
            <span>{tracker.name}</span>
            <LevelBadge level={tracker.level} />
          </h1>
          <p className="text-xs text-muted-foreground">
            {tracker.programCount} programs · {tracker.institutionCount} schools ·{" "}
            <span className="text-academia font-medium">
              {tracker.interviewsOutCount} with interview invites out
            </span>{" "}
            ({tracker.verifiedCount} verified) · Acceptances &amp; rejections live on GradCafe.
          </p>
          {citations && citations.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] pt-0.5">
              {citations.map((c) => (
                <SourceCitationLink
                  key={c.source_id}
                  compact
                  source={{
                    sourceId: c.source_id,
                    sourceTitle: c.source_title,
                    sourceUrl: c.source_url,
                    sourceTab: c.source_tab,
                    sheetId: c.sheet_id,
                    cycle: c.cycle,
                    active: c.is_active,
                  }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
          <ShareTrackerButton path={basePath} />
          {modAccess?.canModerate && (
            <Link
              href={`/communities/${tracker.slug}/mod`}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/50 px-3 py-1.5 font-medium hover:bg-secondary"
            >
              <Shield className="h-3.5 w-3.5" />
              Moderation
            </Link>
          )}
          {!isSignedIn && (
            <Link
              href={`/sign-in?redirect_url=${encodeURIComponent(basePath)}`}
              className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:opacity-90"
            >
              Sign in to report
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="relative w-full sm:w-80">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter loaded programs by school or track"
            className="h-9 w-full rounded-md border border-border bg-card pl-8 pr-8 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/60"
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
        <label className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 h-9 cursor-pointer">
          <input
            type="checkbox"
            checked={interviewsOnly}
            onChange={(e) => setInterviewsOnly(e.target.checked)}
            className="accent-primary"
          />
          <span>Invites out only</span>
        </label>
        <span className="text-muted-foreground">
          Showing {filtered.length} loaded
        </span>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-secondary/25 text-[11px] text-muted-foreground">
              <th className="py-2 pl-4 pr-3 font-medium">Institution</th>
              <th className="py-2 px-3 font-medium">Program</th>
              <th className="py-2 px-2 font-medium">Invites</th>
              <th className="py-2 px-2 font-medium whitespace-nowrap">First invite</th>
              <th className="py-2 px-2 font-medium whitespace-nowrap">Latest invite</th>
              <th className="py-2 px-2 font-medium hidden md:table-cell">Round</th>
              <th className="py-2 px-2 font-medium hidden md:table-cell">Format</th>
              <th className="py-2 px-2 font-medium hidden lg:table-cell">Interview dates</th>
              <th className="py-2 px-2 font-medium hidden sm:table-cell">Citizenship</th>
              <th className="py-2 px-2 font-medium hidden xl:table-cell">Sources</th>
              {isSignedIn && <th className="py-2 pl-2 pr-4 font-medium text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={isSignedIn ? 11 : 10}
                  className="py-8 text-center text-muted-foreground"
                >
                  {status === "LoadingFirstPage"
                    ? "Loading programs..."
                    : "No programs match these filters."}
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p._id} className="hover:bg-secondary/20">
                  <td className="py-2 pl-4 pr-3 font-medium text-foreground whitespace-nowrap">
                    {p.institutionName}
                    {p.countryCode && (
                      <span className="ml-1.5 text-[10px] font-mono text-muted-foreground">
                        {p.countryCode}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-muted-foreground max-w-xs truncate" title={p.programName}>
                    {p.programName}
                  </td>
                  <td className="py-2 px-2">
                    <InterviewCell out={p.interviewsOut} verified={p.interviewVerified} />
                  </td>
                  <td className="py-2 px-2 font-mono text-muted-foreground whitespace-nowrap">
                    {formatShortDate(p.firstInviteDate ?? null)}
                  </td>
                  <td className="py-2 px-2 font-mono text-muted-foreground whitespace-nowrap">
                    {formatShortDate(p.latestInviteDate ?? null)}
                  </td>
                  <td className="py-2 px-2 hidden md:table-cell whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <RoundBadge value={p.interviewRound} />
                      {p.conflictingRounds && p.conflictingRounds.length > 1 && (
                        <span
                          title={`Conflicting sources: ${p.conflictingRounds.join(", ")}`}
                          className="text-amber-400"
                        >
                          <AlertTriangle className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-2 hidden md:table-cell whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <FormatBadge value={p.interviewFormat} />
                      {p.conflictingFormats && p.conflictingFormats.length > 1 && (
                        <span
                          title={`Conflicting sources: ${p.conflictingFormats.join(", ")}`}
                          className="text-amber-400"
                        >
                          <AlertTriangle className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-2 text-muted-foreground hidden lg:table-cell max-w-[180px] truncate" title={p.interviewDatesText ?? ""}>
                    {p.interviewDatesText ?? "—"}
                  </td>
                  <td className="py-2 px-2 hidden sm:table-cell">
                    <CitizenshipBadge value={p.citizenship} />
                  </td>
                  <td className="py-2 px-2 hidden xl:table-cell">
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {p.sources.slice(0, 2).map((src) => (
                        <a
                          key={src.source_id}
                          href={src.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`hover:underline ${
                            src.active ? "text-primary" : "text-muted-foreground line-through"
                          }`}
                          title={src.active ? src.source_title : `${src.source_title} (historical)`}
                        >
                          {src.source_id}
                        </a>
                      ))}
                    </div>
                  </td>
                  {isSignedIn && (
                    <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({
                            programId: p._id,
                            label: `${p.institutionName} — ${p.programName}`,
                          })
                        }
                        className="text-primary hover:underline"
                      >
                        Report
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {status === "CanLoadMore" && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => loadMore(50)}
            className="rounded-md border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-secondary"
          >
            Load more programs
          </button>
        </div>
      )}

      {reportTarget && (
        <SubmitReportModal
          trackerId={tracker._id}
          programId={reportTarget.programId}
          programLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}

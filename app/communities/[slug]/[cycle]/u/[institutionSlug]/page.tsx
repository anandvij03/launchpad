import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getInstitutionDetailData } from "@/lib/communities/catalog";
import { formatShortDate } from "@/lib/communities/types";
import {
  CitizenshipBadge,
  FormatBadge,
  InterviewCell,
  InviteBadge,
  RoundBadge,
} from "@/components/communities/CommunityBadges";
import { LevelBadge } from "@/components/communities/LevelBadge";
import { ShareTrackerButton } from "@/components/communities/ShareTrackerButton";
import { SourceCitationLink } from "@/components/communities/SourceCitationLink";
import { WatchlistButton } from "@/components/communities/WatchlistButton";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; cycle: string; institutionSlug: string }>;
}): Promise<Metadata> {
  const { slug, cycle, institutionSlug } = await params;
  const data = getInstitutionDetailData(slug, cycle, institutionSlug);
  if (!data) return { title: "Institution Not Found | Launchpad" };
  return {
    title: `${data.institution.name} | ${data.bundle.community.name}`,
    description: `${data.institution.programCount} programs at ${data.institution.name} for ${data.bundle.cycle.label}.`,
  };
}

export default async function InstitutionHubPage({
  params,
}: {
  params: Promise<{ slug: string; cycle: string; institutionSlug: string }>;
}) {
  const { slug, cycle, institutionSlug } = await params;
  const data = getInstitutionDetailData(slug, cycle, institutionSlug);
  if (!data) notFound();

  const { bundle, institution, programs, matchingReports, matchingUpdates } = data;
  const basePath = `/communities/${bundle.community.slug}/${bundle.cycle.slug}`;
  const currentUrl = `${basePath}/u/${institution.slug}`;

  const sortedPrograms = [...programs].sort((a, b) => {
    if (a.interviewsOut !== b.interviewsOut) return a.interviewsOut ? -1 : 1;
    if (a.interviewVerified !== b.interviewVerified)
      return a.interviewVerified ? -1 : 1;
    return a.programName.localeCompare(b.programName);
  });

  const verifiedInvitesCount = programs.filter(
    (p) => p.interviewsOut && p.interviewVerified
  ).length;

  const inviteReports = [...matchingReports].sort((a, b) =>
    (b.dateReceived ?? b.datePosted ?? "").localeCompare(
      a.dateReceived ?? a.datePosted ?? ""
    )
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Link href="/communities" className="hover:text-foreground">
          Community
        </Link>
        <span>›</span>
        <Link href={basePath} className="hover:text-foreground">
          {bundle.community.shortName}
        </Link>
        <span>›</span>
        <Link
          href={`${basePath}?country=${encodeURIComponent(institution.country)}`}
          className="hover:text-foreground"
        >
          {institution.country}
        </Link>
        <span>›</span>
        <span className="text-foreground">{institution.name}</span>
      </div>

      <section className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <LevelBadge level={bundle.community.level} />
              <span>
                {institution.country} · {institution.region} · {bundle.cycle.label}
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {institution.name}
            </h1>
            {institution.aliases.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Also searched as: {institution.aliases.join(", ")}
              </p>
            )}
            {bundle.community.sources && bundle.community.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] pt-0.5">
                {bundle.community.sources.map((src) => (
                  <SourceCitationLink key={src.sourceId} source={src} />
                ))}
                <span className="text-muted-foreground">
                  · Updated {formatShortDate(bundle.cycle.lastSyncedAt)}
                </span>
              </div>
            )}
          </div>
          <ShareTrackerButton path={currentUrl} />
        </div>

        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-border text-xs">
          <div>
            <p className="text-muted-foreground">Programs</p>
            <p className="text-lg font-semibold font-mono">{institution.programCount}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Invites out</p>
            <p className="text-lg font-semibold font-mono text-academia">
              {institution.interviewsOutCount}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Verified invites</p>
            <p className="text-lg font-semibold font-mono">{verifiedInvitesCount}</p>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card overflow-x-auto">
        <div className="px-4 py-2.5 bg-secondary/25 border-b border-border text-xs font-semibold">
          Programs ({sortedPrograms.length})
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead className="text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
            <tr>
              <th className="py-2 pl-3 pr-1 w-9" aria-label="Watchlist" />
              <th className="py-2 px-2.5 font-medium">Program</th>
              <th className="py-2 px-2.5 font-medium">Invites</th>
              <th className="py-2 px-2.5 font-medium whitespace-nowrap">Invite date</th>
              <th className="py-2 px-2.5 font-medium hidden md:table-cell">Round</th>
              <th className="py-2 px-2.5 font-medium hidden sm:table-cell">Format</th>
              <th className="py-2 px-2.5 font-medium hidden lg:table-cell whitespace-nowrap">Interview dates</th>
              <th className="py-2 pl-2.5 pr-3.5 font-medium hidden md:table-cell">Citizenship</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sortedPrograms.map((p) => {
              const latestInvite =
                p.interviewInviteDates.length > 0
                  ? [...p.interviewInviteDates].sort().at(-1) ?? null
                  : null;
              return (
                <tr key={p.slug} className="hover:bg-secondary/25">
                  <td className="py-2 pl-3 pr-1">
                    <WatchlistButton
                      communityKey={bundle.community.slug}
                      programSlug={p.slug}
                      compact
                    />
                  </td>
                  <td className="py-2 px-2.5" title={p.programName}>
                    <Link
                      href={`${basePath}/p/${p.slug}`}
                      className="font-medium text-foreground hover:text-primary block"
                    >
                      {p.programName}
                    </Link>
                    <Link
                      href={`${basePath}?cat=${encodeURIComponent(p.broadCategorySlug)}&sub=${encodeURIComponent(p.subCategorySlug)}`}
                      className="text-[10px] text-muted-foreground hover:text-foreground hover:underline"
                    >
                      {p.broadCategory} › {p.subCategory}
                    </Link>
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <InterviewCell
                      out={p.interviewsOut}
                      verified={p.interviewVerified}
                    />
                  </td>
                  <td className="py-2 px-2.5 font-mono text-muted-foreground whitespace-nowrap">
                    {latestInvite
                      ? formatShortDate(latestInvite)
                      : p.interviewInviteDateRaw ?? "—"}
                  </td>
                  <td className="py-2 px-2.5 hidden md:table-cell whitespace-nowrap">
                    <RoundBadge value={p.round} />
                  </td>
                  <td className="py-2 px-2.5 hidden sm:table-cell whitespace-nowrap">
                    <FormatBadge value={p.format} />
                  </td>
                  <td
                    className="py-2 px-2.5 text-muted-foreground whitespace-nowrap max-w-[160px] truncate hidden lg:table-cell"
                    title={p.interviewDatesText ?? undefined}
                  >
                    {p.interviewDatesText ?? "—"}
                  </td>
                  <td className="py-2 pl-2.5 pr-3.5 hidden md:table-cell whitespace-nowrap">
                    <CitizenshipBadge value={p.citizenship} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {matchingUpdates.length > 0 && (
        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold">Coordinator updates</h2>
          <div className="divide-y divide-border text-xs">
            {matchingUpdates.map((u) => (
              <div key={u.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{u.program}</span>
                  <span className="text-muted-foreground">{u.category}</span>
                </div>
                <p className="text-secondary-foreground leading-relaxed">{u.summary}</p>
                {u.notes && (
                  <p className="text-[11px] text-muted-foreground">{u.notes}</p>
                )}
                <p className="font-mono text-[11px] text-muted-foreground">
                  {u.source}
                  {u.datePosted ? ` · ${formatShortDate(u.datePosted)}` : ""}
                  {u.keyDates ? ` · ${u.keyDates}` : ""}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {inviteReports.length > 0 && (
        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold">Recent interview reports</h2>
          <div className="divide-y divide-border text-xs">
            {inviteReports.slice(0, 12).map((r) => (
              <div key={r.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{r.program}</span>
                  <InviteBadge verified={r.verified} />
                </div>
                {r.note && <p className="text-muted-foreground">{r.note}</p>}
                <p className="text-[11px] text-muted-foreground font-mono">
                  {formatShortDate(r.dateReceived ?? r.datePosted)}
                  {r.timeReceived ? ` · ${r.timeReceived}` : ""} ·{" "}
                  {r.citizenship === "unknown" ? "Not reported" : r.citizenship}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

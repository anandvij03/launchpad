import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProgramDetailData } from "@/lib/communities/catalog";
import {
  formatShortDate,
  getCitizenshipLabel,
  getFormatLabel,
  getRoundLabel,
} from "@/lib/communities/types";
import {
  CitizenshipBadge,
  FormatBadge,
  InterviewCell,
  InviteBadge,
} from "@/components/communities/CommunityBadges";
import { LevelBadge } from "@/components/communities/LevelBadge";
import { ProgramDetailActions } from "@/components/communities/ProgramDetailActions";
import { SourceCitationLink } from "@/components/communities/SourceCitationLink";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; cycle: string; programSlug: string }>;
}): Promise<Metadata> {
  const { slug, cycle, programSlug } = await params;
  const data = getProgramDetailData(slug, cycle, programSlug);
  if (!data) return { title: "Program Not Found | Launchpad" };
  return {
    title: `${data.program.institutionName} - ${data.program.programName} | Launchpad`,
    description: `${data.bundle.cycle.label} interview procedure and invite dates for ${data.program.programName} at ${data.program.institutionName}.`,
  };
}

export default async function ProgramDetailPage({
  params,
}: {
  params: Promise<{ slug: string; cycle: string; programSlug: string }>;
}) {
  const { slug, cycle, programSlug } = await params;
  const data = getProgramDetailData(slug, cycle, programSlug);
  if (!data) notFound();

  const {
    bundle,
    program,
    institution,
    siblings,
    matchingReports,
    matchingUpdates,
    matchingStats,
  } = data;

  const basePath = `/communities/${bundle.community.slug}/${bundle.cycle.slug}`;
  const currentUrl = `${basePath}/p/${program.slug}`;
  const inviteReports = [...matchingReports].sort((a, b) =>
    (b.dateReceived ?? b.datePosted ?? "").localeCompare(
      a.dateReceived ?? a.datePosted ?? ""
    )
  );
  const invitedProfiles = [...matchingStats].sort((a, b) =>
    (b.date ?? "").localeCompare(a.date ?? "")
  );

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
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
          href={`${basePath}?cat=${encodeURIComponent(program.broadCategorySlug)}`}
          className="hover:text-foreground"
        >
          {program.broadCategory}
        </Link>
        <span>›</span>
        <Link
          href={`${basePath}?cat=${encodeURIComponent(program.broadCategorySlug)}&sub=${encodeURIComponent(program.subCategorySlug)}`}
          className="hover:text-foreground"
        >
          {program.subCategory}
        </Link>
        <span>›</span>
        <Link
          href={`${basePath}/u/${program.institutionSlug}`}
          className="hover:text-foreground"
        >
          {program.institutionName}
        </Link>
      </div>

      {/* Header + Separate Procedure Fields */}
      <section className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <LevelBadge level={bundle.community.level} />
              <span>{program.degreeLevel}</span>
              <span>·</span>
              <span>{program.country}</span>
              <span>·</span>
              <span className="font-mono">{bundle.cycle.label}</span>
            </div>
            <Link
              href={`${basePath}/u/${program.institutionSlug}`}
              className="text-sm text-muted-foreground hover:text-foreground block"
            >
              {program.institutionName}
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight">
              {program.programName}
            </h1>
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

          <ProgramDetailActions
            communitySlug={bundle.community.slug}
            programSlug={program.slug}
            currentPath={currentUrl}
          />
        </div>

        {/* Separate procedure columns */}
        <dl className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-4 border-t border-border text-xs">
          <div>
            <dt className="text-muted-foreground">Interview invites</dt>
            <dd className="mt-1">
              <InterviewCell
                out={program.interviewsOut}
                verified={program.interviewVerified}
              />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Citizenship notified</dt>
            <dd className="font-medium text-foreground mt-1">
              {program.citizenship === "unknown"
                ? "Not reported"
                : getCitizenshipLabel(program.citizenship)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Interview format</dt>
            <dd className="font-medium text-foreground mt-1">
              {program.format === "unknown"
                ? "Not reported"
                : getFormatLabel(program.format)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Interview round</dt>
            <dd className="font-medium text-foreground mt-1">
              {program.round === "unknown"
                ? "Not reported"
                : getRoundLabel(program.round)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Contact channel</dt>
            <dd className="font-medium text-foreground mt-1">
              {program.contactMethod ?? "Not reported"}
            </dd>
          </div>
        </dl>

        {(program.interviewDatesText || program.notes) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-border text-xs">
            {program.interviewDatesText && (
              <div>
                <p className="text-muted-foreground mb-1">Scheduled interview dates</p>
                <p className="text-foreground font-medium">
                  {program.interviewDatesText}
                </p>
              </div>
            )}
            {program.notes && (
              <div>
                <p className="text-muted-foreground mb-1">Notes</p>
                <p className="text-secondary-foreground leading-relaxed">
                  {program.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start">
        <div className="space-y-5">
          {/* Interview invite dates */}
          <section className="rounded-lg border border-border bg-card p-5 space-y-3">
            <h2 className="text-sm font-semibold">Interview invite dates</h2>
            {program.interviewInviteDates.length > 0 ? (
              <div className="divide-y divide-border text-xs">
                {[...program.interviewInviteDates].sort().map((d) => (
                  <div key={`i-${d}`} className="py-2 flex items-center justify-between">
                    <span className="font-mono">{formatShortDate(d)}</span>
                    <InviteBadge verified={program.interviewVerified} />
                  </div>
                ))}
              </div>
            ) : program.interviewInviteDateRaw ? (
              <div className="flex items-center justify-between text-xs py-1">
                <span className="text-foreground">{program.interviewInviteDateRaw}</span>
                <InviteBadge verified={program.interviewVerified} />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No dated interview invites reported for this program yet.
              </p>
            )}
          </section>

          {matchingUpdates.length > 0 && (
            <section className="rounded-lg border border-border bg-card p-5 space-y-3">
              <h2 className="text-sm font-semibold">
                Coordinator updates at {program.institutionName}
              </h2>
              <div className="divide-y divide-border text-xs">
                {matchingUpdates.map((u) => (
                  <div key={u.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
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

          <section className="rounded-lg border border-border bg-card p-5 space-y-3">
            <h2 className="text-sm font-semibold">
              Recent interview reports at {program.institutionName}
            </h2>
            {inviteReports.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No recent interview reports matched this institution.
              </p>
            ) : (
              <div className="divide-y divide-border text-xs">
                {inviteReports.slice(0, 12).map((r) => (
                  <div key={r.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{r.program}</span>
                      <InviteBadge verified={r.verified} />
                    </div>
                    {r.note && (
                      <p className="text-muted-foreground">{r.note}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground font-mono">
                      {formatShortDate(r.dateReceived ?? r.datePosted)}
                      {r.timeReceived ? ` · ${r.timeReceived}` : ""} ·{" "}
                      {r.citizenship === "unknown" ? "Not reported" : r.citizenship}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {invitedProfiles.length > 0 && (
            <section className="rounded-lg border border-border bg-card p-5 space-y-3">
              <h2 className="text-sm font-semibold">
                Invited applicant profiles at {program.institutionName} ({invitedProfiles.length})
              </h2>
              <div className="divide-y divide-border text-xs">
                {invitedProfiles.slice(0, 8).map((s) => (
                  <div key={s.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">{s.program || "Unspecified"}</span>
                      <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                        {formatShortDate(s.date)}
                      </span>
                    </div>
                    <p className="text-muted-foreground capitalize">
                      {s.citizenship === "unknown" ? "Not reported" : s.citizenship}
                      {s.gpaText ? ` · GPA ${s.gpaText}` : ""}
                      {s.highestDegree ? ` · ${s.highestDegree}` : ""}
                    </p>
                    {s.publications && (
                      <p className="text-[11px] text-secondary-foreground">
                        Publications: {s.publications}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <section className="rounded-lg border border-border bg-card p-4 space-y-3 text-xs">
            <h2 className="font-semibold">Self-reported counts</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-muted-foreground">Applied</p>
                <p className="text-lg font-semibold font-mono">{program.appliedCount}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Invited</p>
                <p className="text-lg font-semibold font-mono text-academia">
                  {program.inviteCount}
                </p>
              </div>
            </div>
          </section>

          {siblings.length > 0 && (
            <section className="rounded-lg border border-border bg-card p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">
                  Other programs at {institution?.name ?? program.institutionName}
                </h2>
                <Link
                  href={`${basePath}/u/${program.institutionSlug}`}
                  className="text-primary hover:underline"
                >
                  All ({siblings.length + 1})
                </Link>
              </div>
              <div className="divide-y divide-border">
                {siblings.slice(0, 10).map((s) => (
                  <Link
                    key={s.slug}
                    href={`${basePath}/p/${s.slug}`}
                    title={s.programName}
                    className="py-2 block hover:text-primary transition-colors"
                  >
                    <p className="font-medium truncate">{s.programName}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span className="text-[10px] text-muted-foreground">
                        {s.subCategory}
                      </span>
                      {s.citizenship !== "unknown" && (
                        <CitizenshipBadge value={s.citizenship} />
                      )}
                      {s.format !== "unknown" && <FormatBadge value={s.format} />}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookmarkPlus,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  DollarSign,
  Filter,
  Globe2,
  Loader2,
  MapPin,
} from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useFeedback } from "@/components/ui/feedback";
import { CompanyIcon } from "@/components/industry/CompanyIcon";
import { cn } from "@/lib/utils";
import {
  BOARD_PROVIDER_META,
  type Opening,
  type OpeningDetail,
} from "@/lib/jobBoards";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

function inferRoleType(title: string): "internship" | "job" {
  return /\b(?:intern|internship|co-op|coop)\b/i.test(title) ? "internship" : "job";
}

function FormattedDescriptionText({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const lines = text.split("\n");
    const out: Array<{ type: "list"; items: string[] } | { type: "para"; text: string }> = [];
    let currentList: string[] = [];

    const flushList = () => {
      if (currentList.length > 0) {
        out.push({ type: "list", items: currentList });
        currentList = [];
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        continue;
      }
      if (/^[•\-*]\s+/.test(line)) {
        currentList.push(line.replace(/^[•\-*]\s+/, "").trim());
      } else {
        flushList();
        out.push({ type: "para", text: line });
      }
    }
    flushList();
    return out;
  }, [text]);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-foreground/90">
      {blocks.map((block, idx) =>
        block.type === "list" ? (
          <ul key={idx} className="list-disc pl-5 space-y-1.5 text-sm text-foreground/85">
            {block.items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={idx} className="text-sm text-foreground/85">
            {block.text}
          </p>
        )
      )}
    </div>
  );
}

const detailCache = new Map<string, OpeningDetail>();

function JobOpeningModal({
  job,
  trackedId,
  isSaving,
  onClose,
  onSave,
  onSelectEmployer,
}: {
  job: Opening | null;
  trackedId?: string;
  isSaving: boolean;
  onClose: () => void;
  onSave: (job: Opening, detail?: OpeningDetail) => void;
  onSelectEmployer?: (employer: string) => void;
}) {
  const [detailState, setDetailState] = useState<{
    url: string;
    detail: OpeningDetail | null;
    error: string | null;
  }>({ url: "", detail: null, error: null });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    if (!job) return;

    const cached = detailCache.get(job.url);
    if (cached) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const url = job.url;

    (async () => {
      try {
        const response = await fetch("/api/job-boards/detail", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (!response.ok || !payload?.detail) {
          setDetailState({
            url,
            detail: null,
            error:
              payload?.error ||
              "Full posting text isn't exposed directly by this employer. Open the posting page to read everything.",
          });
          return;
        }
        detailCache.set(url, payload.detail as OpeningDetail);
        setDetailState({
          url,
          detail: payload.detail as OpeningDetail,
          error: null,
        });
      } catch {
        if (!controller.signal.aborted) {
          setDetailState({
            url,
            detail: null,
            error:
              "Couldn't fetch the live description right now. Open the posting page directly.",
          });
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [job]);

  if (!job) return null;

  const cachedDetail = detailCache.get(job.url) ?? null;
  const activeDetail =
    cachedDetail || (detailState.url === job.url ? detailState.detail : null);
  const activeError =
    !cachedDetail && detailState.url === job.url ? detailState.error : null;
  const isLoadingDetail = !activeDetail && !activeError;

  const location = activeDetail?.location || job.location;
  const department = activeDetail?.department || job.department;
  const published = activeDetail?.published || job.published;
  const employmentType = activeDetail?.employmentType || job.employmentType;
  const workplaceType = activeDetail?.workplaceType || job.workplaceType;
  const compensation = activeDetail?.compensation || job.compensation;
  const applyUrl = activeDetail?.applyUrl || job.url;
  const roleTypeLabel = inferRoleType(job.title) === "internship" ? "Internship" : "Full-time";

  return (
    <Dialog
      open={Boolean(job)}
      onClose={onClose}
      title={job.title}
      description={`${job.employer}${location ? ` · ${location}` : ""}`}
      className="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Employer Header Card */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-secondary/25 border border-border/50">
          <div className="flex items-center gap-3 min-w-0">
            <CompanyIcon
              employer={job.employer}
              logoUrl={activeDetail?.logoUrl || job.logoUrl}
              domain={job.employerDomain}
              boardUrl={job.boardUrl}
              jobUrl={job.url}
              size="lg"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-foreground">{job.employer}</span>
                <span
                  className={cn(
                    "text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border",
                    roleTypeLabel === "Internship"
                      ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
                      : "bg-industry/10 text-industry border-industry/25"
                  )}
                >
                  {roleTypeLabel}
                </span>
              </div>
              {job.employerDomain && (
                <a
                  href={`https://${job.employerDomain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-industry transition-colors"
                >
                  <Globe2 className="h-3 w-3" />
                  <span>{job.employerDomain}</span>
                </a>
              )}
            </div>
          </div>

          {onSelectEmployer && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onSelectEmployer(job.employer);
                onClose();
              }}
              className="h-8 text-xs gap-1.5 shrink-0 self-start sm:self-center"
            >
              <Filter className="h-3 w-3" />
              <span>All {job.employer} roles</span>
            </Button>
          )}
        </div>

        {/* Metadata Chips */}
        <div className="flex flex-wrap gap-2 text-xs">
          {location && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border/60 text-foreground/90">
              <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{location}</span>
            </span>
          )}
          {department && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border/60 text-foreground/90">
              <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{department}</span>
            </span>
          )}
          {(employmentType || workplaceType) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border/60 text-foreground/90">
              <Briefcase className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{[employmentType, workplaceType].filter(Boolean).join(" · ")}</span>
            </span>
          )}
          {compensation && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-medium">
              <DollarSign className="h-3.5 w-3.5" />
              <span>{compensation}</span>
            </span>
          )}
          {published && Number.isFinite(Date.parse(published)) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border/60 text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              <span>Posted {dateFormat.format(new Date(published))}</span>
            </span>
          )}
        </div>

        {/* Full Description Body */}
        <div className="rounded-xl border border-border/50 bg-background/50 p-4 sm:p-5 max-h-[48dvh] overflow-y-auto">
          {isLoadingDetail ? (
            <div className="space-y-3 py-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-industry" />
                <span>Loading full role description from {job.employer}...</span>
              </div>
              <div className="space-y-2 animate-pulse pt-1">
                <div className="h-3.5 bg-muted rounded w-11/12" />
                <div className="h-3.5 bg-muted rounded w-full" />
                <div className="h-3.5 bg-muted rounded w-4/5" />
                <div className="h-3.5 bg-muted rounded w-10/12 mt-4" />
                <div className="h-3.5 bg-muted rounded w-3/4" />
              </div>
            </div>
          ) : activeDetail && activeDetail.sections.length > 0 ? (
            <div className="space-y-5">
              {activeDetail.sections.map((section, idx) => (
                <div key={idx} className="space-y-2">
                  {section.heading && (
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border/40 pb-1">
                      {section.heading}
                    </h4>
                  )}
                  <FormattedDescriptionText text={section.body} />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2 py-2 text-xs text-muted-foreground">
              <p>
                {activeError ||
                  "No extra description was provided by this posting. Click Apply on Employer Site to view the full listing."}
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="pt-3 border-t border-border/50 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-[11px] text-muted-foreground">
            {job.provider ? `Auto-synced from ${job.employer} (${BOARD_PROVIDER_META[job.provider].label})` : `Listing from ${job.employer}`}
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end">
            {trackedId ? (
              <Link href={`/industry/${trackedId}`}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-1.5 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>View in Launchpad</span>
                </Button>
              </Link>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSaving}
                onClick={() => onSave(job, activeDetail ?? undefined)}
                className="h-9 text-xs gap-1.5"
              >
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5" />
                )}
                <span>{isSaving ? "Saving..." : "Save Draft"}</span>
              </Button>
            )}

            <a href={applyUrl} target="_blank" rel="noopener noreferrer">
              <Button
                type="button"
                size="sm"
                className="bg-industry hover:bg-industry/90 text-industry-foreground h-9 text-xs gap-1.5"
              >
                <span>Open on {job.employer}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </a>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

export function OpeningCards({
  jobs,
  onSelectEmployer,
}: {
  jobs: Opening[];
  onSelectEmployer?: (employer: string) => void;
}) {
  const { toast } = useFeedback();
  const existingOpps = useWorkspaceQuery(api.opportunities.list, {});
  const upsertOrg = useWorkspaceMutation(api.data_import.upsertOrganization);
  const createOpportunity = useWorkspaceMutation(api.opportunities.create);
  const [savingUrl, setSavingUrl] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<Opening | null>(null);

  const trackedByUrl = useMemo(() => {
    const map = new Map<string, string>();
    for (const opp of existingOpps || []) {
      if (opp.website) {
        map.set(opp.website.trim().replace(/\/+$/, ""), String(opp._id));
      }
    }
    return map;
  }, [existingOpps]);

  const handleSaveToShortlist = async (job: Opening, detail?: OpeningDetail) => {
    setSavingUrl(job.url);
    try {
      const orgId = await upsertOrg({
        name: job.employer,
        type: "company",
        location: detail?.location || job.location || "Multi-location",
        website: job.employerDomain
          ? `https://${job.employerDomain}`
          : job.boardUrl || job.url,
      });

      const publishedRaw = detail?.published || job.published;
      const parsedPosted = publishedRaw ? Date.parse(publishedRaw) : NaN;
      const jdDetails = detail?.descriptionText
        ? detail.descriptionText
        : [
            `Role: ${job.title}`,
            `Company: ${job.employer}`,
            job.location ? `Location: ${job.location}` : null,
            job.department ? `Team/Department: ${job.department}` : null,
            `Posting URL: ${job.url}`,
          ]
            .filter(Boolean)
            .join("\n");

      await createOpportunity({
        organization_id: orgId,
        title: job.title,
        type: inferRoleType(job.title),
        website: job.url,
        posted_date: Number.isFinite(parsedPosted) ? parsedPosted : undefined,
        jd_text: jdDetails,
        source: "career_page",
        ingestion_method: "scraped",
        initial_status: "draft",
      });

      toast.success(`Saved "${job.title}" to Industry Shortlist.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save opening to shortlist."
      );
    } finally {
      setSavingUrl(null);
    }
  };

  const selectedTrackedId = selectedJob
    ? trackedByUrl.get(selectedJob.url.trim().replace(/\/+$/, ""))
    : undefined;

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {jobs.map((job) => {
          const normalizedUrl = job.url.trim().replace(/\/+$/, "");
          const trackedId = trackedByUrl.get(normalizedUrl);
          const roleTypeLabel = inferRoleType(job.title) === "internship" ? "Intern" : "Full-time";
          const isSaving = savingUrl === job.url;

          return (
            <div
              key={`${job.provider || "ext"}-${job.id}-${job.url}`}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedJob(job)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedJob(job);
                }
              }}
              className="group bg-card border border-border/50 rounded-xl p-4 flex flex-col justify-between gap-3.5 shadow-2xs hover:border-industry/60 hover:bg-card/90 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-industry/50"
            >
              <div className="space-y-3 min-w-0">
                {/* Top row: employer icon + name + sector badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CompanyIcon
                      employer={job.employer}
                      logoUrl={job.logoUrl}
                      domain={job.employerDomain}
                      boardUrl={job.boardUrl}
                      jobUrl={job.url}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate">
                        {job.employer}
                      </div>
                      {job.department && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {job.department}
                        </div>
                      )}
                    </div>
                  </div>

                  <span
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0",
                      roleTypeLabel === "Intern"
                        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
                        : "bg-secondary/70 text-muted-foreground border-border/60"
                    )}
                  >
                    {roleTypeLabel}
                  </span>
                </div>

                {/* Title */}
                <h3 className="text-sm font-semibold leading-snug text-foreground group-hover:text-industry transition-colors line-clamp-2">
                  {job.title}
                </h3>

                {/* Metadata */}
                <div className="space-y-1 text-xs text-muted-foreground">
                  {job.location && (
                    <p className="flex items-center gap-1.5 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      <span className="truncate">{job.location}</span>
                    </p>
                  )}
                  <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                    {job.published && Number.isFinite(Date.parse(job.published)) && (
                      <span>
                        Posted{" "}
                        <time dateTime={job.published}>
                          {dateFormat.format(new Date(job.published))}
                        </time>
                      </span>
                    )}
                    {job.compensation && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium truncate">
                        {job.compensation}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer actions */}
              <div className="pt-2.5 border-t border-border/40 flex items-center justify-between gap-2">
                {trackedId ? (
                  <Link
                    href={`/industry/${trackedId}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>In Launchpad</span>
                  </Link>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSaving}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSaveToShortlist(job);
                    }}
                    className="h-7 px-2.5 text-xs gap-1"
                  >
                    {isSaving ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <BookmarkPlus className="h-3 w-3" />
                    )}
                    <span>{isSaving ? "Saving..." : "Save Draft"}</span>
                  </Button>
                )}

                <span className="inline-flex items-center gap-1 text-xs font-medium text-industry group-hover:underline">
                  <span>View details</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <JobOpeningModal
        job={selectedJob}
        trackedId={selectedTrackedId}
        isSaving={selectedJob ? savingUrl === selectedJob.url : false}
        onClose={() => setSelectedJob(null)}
        onSave={handleSaveToShortlist}
        onSelectEmployer={onSelectEmployer}
      />
    </>
  );
}

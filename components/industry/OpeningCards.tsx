"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookmarkPlus, CheckCircle2, Loader2, MapPin } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { useFeedback } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";
import type { BoardProvider, Opening } from "@/lib/jobBoards";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

const PROVIDER_BADGE: Record<BoardProvider, { label: string; className: string }> = {
  greenhouse: {
    label: "Greenhouse",
    className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  },
  workday: {
    label: "Workday",
    className: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25",
  },
  lever: {
    label: "Lever",
    className: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/25",
  },
  ashby: {
    label: "Ashby",
    className: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25",
  },
  smartrecruiters: {
    label: "SmartRecruiters",
    className: "bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/25",
  },
  workable: {
    label: "Workable",
    className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
  },
};

function inferRoleType(title: string): "internship" | "job" {
  return /\b(?:intern|internship|co-op|coop)\b/i.test(title) ? "internship" : "job";
}

function getInitials(employer: string): string {
  const words = employer.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function OpeningCards({ jobs }: { jobs: Opening[] }) {
  const { toast } = useFeedback();
  const existingOpps = useWorkspaceQuery(api.opportunities.list, {});
  const upsertOrg = useWorkspaceMutation(api.data_import.upsertOrganization);
  const createOpportunity = useWorkspaceMutation(api.opportunities.create);
  const [savingUrl, setSavingUrl] = useState<string | null>(null);

  const trackedByUrl = useMemo(() => {
    const map = new Map<string, string>();
    for (const opp of existingOpps || []) {
      if (opp.website) {
        map.set(opp.website.trim().replace(/\/+$/, ""), String(opp._id));
      }
    }
    return map;
  }, [existingOpps]);

  const handleSaveToShortlist = async (job: Opening) => {
    setSavingUrl(job.url);
    try {
      const orgId = await upsertOrg({
        name: job.employer,
        type: "company",
        location: job.location || "Multi-location",
        website: job.boardUrl || job.url,
      });

      const parsedPosted = job.published ? Date.parse(job.published) : NaN;
      const jdDetails = [
        `Role: ${job.title}`,
        `Company: ${job.employer}`,
        job.location ? `Location: ${job.location}` : null,
        job.department ? `Team/Department: ${job.department}` : null,
        job.provider ? `Board: ${PROVIDER_BADGE[job.provider].label}` : null,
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

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {jobs.map((job) => {
        const normalizedUrl = job.url.trim().replace(/\/+$/, "");
        const trackedId = trackedByUrl.get(normalizedUrl);
        const providerBadge = job.provider ? PROVIDER_BADGE[job.provider] : null;
        const isSaving = savingUrl === job.url;

        return (
          <div
            key={`${job.provider || "ext"}-${job.id}-${job.url}`}
            className="bg-card border border-border/50 rounded-xl p-4 flex flex-col justify-between gap-3.5 shadow-2xs hover:border-industry/50 transition-all"
          >
            <div className="space-y-3 min-w-0">
              {/* Top row: employer + ATS badge */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-lg bg-industry/10 text-xs font-bold text-industry border border-industry/20"
                  >
                    {getInitials(job.employer)}
                  </span>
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

                {providerBadge && (
                  <span
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0",
                      providerBadge.className
                    )}
                  >
                    {providerBadge.label}
                  </span>
                )}
              </div>

              {/* Title */}
              <a
                href={job.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block group"
              >
                <h3 className="text-sm font-semibold leading-snug text-foreground group-hover:text-industry transition-colors line-clamp-2">
                  {job.title}
                </h3>
              </a>

              {/* Metadata */}
              <div className="space-y-1 text-xs text-muted-foreground">
                {job.location && (
                  <p className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{job.location}</span>
                  </p>
                )}
                {job.published && Number.isFinite(Date.parse(job.published)) && (
                  <p className="text-[11px] text-muted-foreground">
                    Posted{" "}
                    <time dateTime={job.published}>
                      {dateFormat.format(new Date(job.published))}
                    </time>
                  </p>
                )}
              </div>
            </div>

            {/* Footer actions */}
            <div className="pt-2.5 border-t border-border/40 flex items-center justify-between gap-2">
              {trackedId ? (
                <Link
                  href={`/industry/${trackedId}`}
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
                  onClick={() => handleSaveToShortlist(job)}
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

              <a
                href={job.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-industry hover:underline"
              >
                <span>Open</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}

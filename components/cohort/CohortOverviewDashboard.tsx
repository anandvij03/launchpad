"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useConvexAuth } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Calendar,
  CheckSquare,
  Columns2,
  Eye,
  GraduationCap,
  LayoutGrid,
  List,
  Pencil,
  Search,
  Square,
  Users,
} from "lucide-react";

type CohortViewTab = "overview" | "timeline" | "compare";

export function CohortOverviewDashboard() {
  const router = useRouter();
  const { isAuthenticated } = useConvexAuth();
  const { useCaseConfig, openClientWorkspace } = useWorkspace();
  const allowAcademia = useCaseConfig.tracks.academia;
  const allowIndustry = useCaseConfig.tracks.industry;

  const [viewTab, setViewTab] = useState<CohortViewTab>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyNeedsAttention, setOnlyNeedsAttention] = useState(false);
  const [hidePersonal, setHidePersonal] = useState(false);
  const [trackFilter, setTrackFilter] = useState<"all" | "academia" | "industry">("all");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"alerts" | "deadline" | "name">("alerts");

  const data = useQuery(
    api.cohort.getCohortOverview,
    isAuthenticated
      ? {
          includeAcademia: allowAcademia,
          includeIndustry: allowIndustry,
        }
      : "skip"
  );

  const clientSingular = useCaseConfig.terms.clientSingular;
  const clientPlural = useCaseConfig.terms.clientPlural;

  const filteredMembers = useMemo(() => {
    const members = data?.members ?? [];
    const q = searchQuery.trim().toLowerCase();

    const list = members.filter((m) => {
      if (hidePersonal && m.isPersonal) return false;
      if (onlyNeedsAttention && m.alertsCount === 0 && m.overdueCount === 0) {
        return false;
      }
      if (q) {
        const hit =
          m.name.toLowerCase().includes(q) ||
          m.ownerEmail.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "alerts") {
        if (a.alertsCount !== b.alertsCount) return b.alertsCount - a.alertsCount;
        if (a.overdueCount !== b.overdueCount) return b.overdueCount - a.overdueCount;
      } else if (sortBy === "deadline") {
        const ad = a.nextDeadline?.date ?? Number.MAX_SAFE_INTEGER;
        const bd = b.nextDeadline?.date ?? Number.MAX_SAFE_INTEGER;
        if (ad !== bd) return ad - bd;
      }
      return a.name.localeCompare(b.name);
    });
  }, [data?.members, searchQuery, hidePersonal, onlyNeedsAttention, sortBy]);

  const filteredTimeline = useMemo(() => {
    const items = data?.timeline ?? [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (trackFilter !== "all" && item.track !== trackFilter) return false;
      if (hidePersonal) {
        const owner = data?.members.find((m) => m.workspaceId === item.workspaceId);
        if (owner?.isPersonal) return false;
      }
      if (q) {
        const hit =
          item.workspaceName.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [data?.timeline, data?.members, trackFilter, hidePersonal, searchQuery]);

  const comparedMembers = useMemo(() => {
    const members = data?.members ?? [];
    return members.filter((m) => compareIds.includes(String(m.workspaceId)));
  }, [data?.members, compareIds]);

  const toggleCompare = (workspaceId: Id<"workspaces">) => {
    const idStr = String(workspaceId);
    setCompareIds((prev) => {
      if (prev.includes(idStr)) return prev.filter((id) => id !== idStr);
      if (prev.length >= 4) return [...prev.slice(1), idStr];
      return [...prev, idStr];
    });
  };

  const handleOpenWorkspace = (
    workspaceId: Id<"workspaces">,
    targetPath?: string
  ) => {
    openClientWorkspace(workspaceId);
    if (targetPath) {
      router.push(targetPath);
    } else if (allowAcademia && !allowIndustry) {
      router.push("/academia");
    } else if (allowIndustry && !allowAcademia) {
      router.push("/industry");
    }
  };

  if (data === undefined) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 bg-card border border-border/50 rounded-xl"
            />
          ))}
        </div>
        <div className="h-64 bg-card border border-border/50 rounded-xl" />
      </div>
    );
  }

  const { totals } = data;
  const hasSharedWorkspaces = totals.sharedCount > 0;

  return (
    <div className="space-y-6 pb-10">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              <Users className="w-3.5 h-3.5 text-primary" /> Total {clientPlural}
            </span>
            {hasSharedWorkspaces && (
              <span className="text-[10px] bg-secondary px-1.5 py-0.5 rounded">
                {totals.sharedCount} shared
              </span>
            )}
          </div>
          <div className="text-3xl font-bold text-foreground my-1">
            {totals.clientCount}
          </div>
          <div className="text-[11px] text-muted-foreground pt-2 border-t border-border/40">
            Across all accessible workspaces
          </div>
        </div>

        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              <Calendar className="w-3.5 h-3.5 text-blue-500" /> Due in 30 Days
            </span>
          </div>
          <div className="text-3xl font-bold text-foreground my-1">
            {totals.upcoming30dCount}
          </div>
          <div className="text-[11px] text-muted-foreground pt-2 border-t border-border/40 flex flex-wrap gap-x-3 gap-y-0.5">
            {allowAcademia && (
              <span>Programs: {totals.academia.programsTotal}</span>
            )}
            {allowIndustry && (
              <span>Open Roles: {totals.industry.oppsActive}</span>
            )}
          </div>
        </div>

        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              {allowAcademia && !allowIndustry ? (
                <>
                  <GraduationCap className="w-3.5 h-3.5 text-academia" />{" "}
                  Submitted / Decisions
                </>
              ) : allowIndustry && !allowAcademia ? (
                <>
                  <Briefcase className="w-3.5 h-3.5 text-industry" />{" "}
                  Submitted / Interviews
                </>
              ) : (
                <>
                  <LayoutGrid className="w-3.5 h-3.5 text-emerald-500" />{" "}
                  Submitted Total
                </>
              )}
            </span>
          </div>
          <div className="text-3xl font-bold text-foreground my-1">
            {allowAcademia && allowIndustry
              ? totals.academia.programsSubmitted + totals.industry.appsSubmitted
              : allowAcademia
              ? totals.academia.programsSubmitted
              : totals.industry.appsSubmitted}
          </div>
          <div className="text-[11px] text-muted-foreground pt-2 border-t border-border/40 flex flex-wrap gap-x-3 gap-y-0.5">
            {allowAcademia && (
              <span>
                {totals.academia.admitsCount} admits ·{" "}
                {totals.academia.lorsPendingCount} LORs pending
              </span>
            )}
            {allowIndustry && (
              <span>
                {totals.industry.interviewsCount} interviewing ·{" "}
                {totals.industry.offersCount} offers
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOnlyNeedsAttention((v) => !v)}
          className={cn(
            "text-left bg-card border rounded-xl p-4 flex flex-col justify-between transition-all cursor-pointer",
            onlyNeedsAttention
              ? "border-rose-500 ring-1 ring-rose-500/40"
              : totals.alertsCount > 0
              ? "border-border/60 hover:border-rose-500/60"
              : "border-border/60 hover:border-emerald-500/60"
          )}
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              <AlertTriangle
                className={cn(
                  "w-3.5 h-3.5",
                  totals.alertsCount > 0 ? "text-rose-500" : "text-emerald-500"
                )}
              />
              Needs Attention
            </span>
            {onlyNeedsAttention && (
              <span className="text-[10px] font-semibold text-rose-500">
                Filtered
              </span>
            )}
          </div>
          <div
            className={cn(
              "text-3xl font-bold my-1",
              totals.alertsCount > 0 ? "text-rose-500" : "text-emerald-500"
            )}
          >
            {totals.alertsCount}
          </div>
          <div className="text-[11px] text-muted-foreground pt-2 border-t border-border/40">
            {totals.alertsCount > 0
              ? "Click to filter urgent items"
              : "All clear across workspaces"}
          </div>
        </button>
      </div>

      {/* Info Banner if no shared workspaces yet */}
      {!hasSharedWorkspaces && (
        <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-foreground">
              No shared {clientPlural.toLowerCase()} linked yet
            </h3>
            <p className="text-xs text-muted-foreground">
              Ask each {clientSingular.toLowerCase()} to open{" "}
              <strong>Settings → Counselors, Advisors &amp; Access</strong> and
              add your email. Their name and progress will automatically appear
              here.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/settings")}
            className="text-xs shrink-0"
          >
            Open Settings
          </Button>
        </div>
      )}

      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${clientPlural.toLowerCase()}, schools, or companies...`}
              className="pl-8 h-9 text-xs"
            />
          </div>

          {hasSharedWorkspaces && (
            <button
              type="button"
              onClick={() => setHidePersonal((v) => !v)}
              className={cn(
                "h-9 px-3 rounded-md border text-xs font-medium transition-colors",
                hidePersonal
                  ? "bg-secondary text-foreground border-border"
                  : "bg-background text-muted-foreground border-border/60 hover:text-foreground"
              )}
            >
              {hidePersonal ? "Shared Only" : "Include Mine"}
            </button>
          )}

          {viewTab === "overview" && (
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "alerts" | "deadline" | "name")
              }
              className="h-9 rounded-md border border-border/60 bg-background px-2.5 text-xs text-foreground"
            >
              <option value="alerts">Sort: Most Urgent</option>
              <option value="deadline">Sort: Next Deadline</option>
              <option value="name">Sort: Name (A–Z)</option>
            </select>
          )}

          {viewTab === "timeline" && allowAcademia && allowIndustry && (
            <div className="inline-flex items-center bg-secondary/40 p-1 rounded-md border border-border/50 text-xs">
              {(["all", "academia", "industry"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTrackFilter(t)}
                  className={cn(
                    "px-2.5 py-1 rounded font-medium capitalize transition-colors",
                    trackFilter === t
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tab Switcher */}
        <div className="inline-flex items-center gap-1 bg-secondary/50 p-1 rounded-lg border border-border/60 text-xs w-fit">
          <button
            type="button"
            onClick={() => setViewTab("overview")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 transition-all",
              viewTab === "overview"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <List className="w-3.5 h-3.5" />
            Roster ({filteredMembers.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab("timeline")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 transition-all",
              viewTab === "timeline"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Calendar className="w-3.5 h-3.5" />
            Deadlines ({filteredTimeline.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab("compare")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 transition-all",
              viewTab === "compare"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Columns2 className="w-3.5 h-3.5" />
            Compare ({compareIds.length})
          </button>
        </div>
      </div>

      {/* ROSTER VIEW */}
      {viewTab === "overview" && (
        <div className="bg-card border border-border/60 rounded-xl overflow-hidden">
          {filteredMembers.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              No {clientPlural.toLowerCase()} match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-secondary/35 border-b border-border/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 px-4 text-left font-semibold w-10">
                      <span className="sr-only">Compare</span>
                    </th>
                    <th className="py-3 px-4 text-left font-semibold">
                      {clientSingular}
                    </th>
                    {allowAcademia && (
                      <th className="py-3 px-4 text-left font-semibold">
                        Academia
                      </th>
                    )}
                    {allowIndustry && (
                      <th className="py-3 px-4 text-left font-semibold">
                        Industry
                      </th>
                    )}
                    <th className="py-3 px-4 text-left font-semibold">
                      Next Deadline
                    </th>
                    <th className="py-3 px-4 text-left font-semibold">
                      Alerts
                    </th>
                    <th className="py-3 px-4 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {filteredMembers.map((m) => {
                    const isChecked = compareIds.includes(String(m.workspaceId));
                    return (
                      <tr
                        key={m.workspaceId}
                        className="hover:bg-secondary/20 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => toggleCompare(m.workspaceId)}
                            className="text-muted-foreground hover:text-primary transition-colors"
                            title={
                              isChecked
                                ? "Remove from comparison"
                                : "Add to side-by-side comparison (up to 4)"
                            }
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-primary" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-foreground">
                              {m.name}
                            </span>
                            {m.isPersonal ? (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                                Mine
                              </span>
                            ) : m.role === "editor" ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                <Pencil className="w-2.5 h-2.5" /> Editor
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20">
                                <Eye className="w-2.5 h-2.5" /> View
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground truncate max-w-[220px]">
                            {m.ownerEmail}
                          </div>
                        </td>

                        {allowAcademia && (
                          <td className="py-3.5 px-4 text-xs">
                            <div className="font-medium text-foreground">
                              {m.academia.programsSubmitted} /{" "}
                              {m.academia.programsTotal} submitted
                            </div>
                            <div className="text-muted-foreground mt-0.5">
                              {m.academia.lorsPendingCount} LORs pending
                              {m.academia.admitsCount > 0
                                ? ` · ${m.academia.admitsCount} admits`
                                : ""}
                            </div>
                          </td>
                        )}

                        {allowIndustry && (
                          <td className="py-3.5 px-4 text-xs">
                            <div className="font-medium text-foreground">
                              {m.industry.appsSubmitted} /{" "}
                              {m.industry.oppsActive} applied
                            </div>
                            <div className="text-muted-foreground mt-0.5">
                              {m.industry.interviewsCount} interviewing
                              {m.industry.offersCount > 0
                                ? ` · ${m.industry.offersCount} offers`
                                : ""}
                            </div>
                          </td>
                        )}

                        <td className="py-3.5 px-4 text-xs">
                          {m.nextDeadline ? (
                            <div>
                              <div className="font-medium text-foreground truncate max-w-[200px]">
                                {m.nextDeadline.title}
                              </div>
                              <div
                                className={cn(
                                  "mt-0.5",
                                  m.nextDeadline.daysLeft < 0
                                    ? "text-rose-500 font-semibold"
                                    : m.nextDeadline.daysLeft <= 7
                                    ? "text-amber-500 font-semibold"
                                    : "text-muted-foreground"
                                )}
                              >
                                {formatDate(m.nextDeadline.date)} (
                                {m.nextDeadline.daysLeft < 0
                                  ? `${Math.abs(m.nextDeadline.daysLeft)}d overdue`
                                  : m.nextDeadline.daysLeft === 0
                                  ? "Today"
                                  : `${m.nextDeadline.daysLeft}d`}
                                )
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic">
                              No upcoming deadlines
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          {m.alertsCount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/20">
                              <AlertTriangle className="w-3 h-3" />
                              {m.alertsCount}
                            </span>
                          ) : (
                            <span className="text-xs text-emerald-500 font-medium">
                              Clear
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenWorkspace(m.workspaceId)}
                            className="h-8 text-xs gap-1"
                          >
                            Open <ArrowRight className="w-3 h-3" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* COMBINED DEADLINES TIMELINE */}
      {viewTab === "timeline" && (
        <div className="space-y-2.5">
          {filteredTimeline.length === 0 ? (
            <div className="bg-card border border-border/60 rounded-xl p-10 text-center text-sm text-muted-foreground">
              No upcoming deadlines across your {clientPlural.toLowerCase()}.
            </div>
          ) : (
            filteredTimeline.map((item) => (
              <button
                key={`${item.workspaceId}_${item.id}`}
                type="button"
                onClick={() => handleOpenWorkspace(item.workspaceId, item.linkUrl)}
                className="w-full text-left bg-card border border-border/60 hover:border-primary/50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-secondary text-foreground border border-border/60">
                      {item.workspaceName}
                    </span>
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border",
                        item.track === "academia"
                          ? "bg-academia/10 text-academia border-academia/20"
                          : "bg-industry/10 text-industry border-industry/20"
                      )}
                    >
                      {item.track}
                    </span>
                    <span className="text-xs font-semibold text-foreground truncate">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {item.subtitle}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-xs font-medium text-foreground">
                      {formatDate(item.date)}
                    </div>
                    <div
                      className={cn(
                        "text-[11px] font-semibold",
                        item.daysLeft < 0
                          ? "text-rose-500"
                          : item.daysLeft <= 7
                          ? "text-amber-500"
                          : "text-muted-foreground"
                      )}
                    >
                      {item.daysLeft < 0
                        ? `${Math.abs(item.daysLeft)}d overdue`
                        : item.daysLeft === 0
                        ? "Today"
                        : `In ${item.daysLeft}d`}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* SIDE-BY-SIDE COMPARE VIEW */}
      {viewTab === "compare" && (
        <div className="space-y-4">
          {comparedMembers.length === 0 ? (
            <div className="bg-card border border-border/60 rounded-xl p-10 text-center space-y-2">
              <Columns2 className="w-6 h-6 text-muted-foreground mx-auto opacity-60" />
              <div className="text-sm font-medium text-foreground">
                Select up to 4 {clientPlural.toLowerCase()} to compare side by side
              </div>
              <p className="text-xs text-muted-foreground">
                Check the boxes in the Roster tab to pin {clientPlural.toLowerCase()} here.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewTab("overview")}
                className="mt-2 text-xs"
              >
                Go to Roster
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {comparedMembers.map((m) => (
                <div
                  key={m.workspaceId}
                  className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm text-foreground truncate">
                          {m.name}
                        </h3>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {m.ownerEmail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCompare(m.workspaceId)}
                        className="text-[11px] text-muted-foreground hover:text-foreground shrink-0"
                      >
                        Remove
                      </button>
                    </div>

                    {allowAcademia && (
                      <div className="rounded-lg bg-academia/5 border border-academia/15 p-3 space-y-1 text-xs">
                        <div className="font-semibold text-academia flex items-center gap-1.5">
                          <GraduationCap className="w-3.5 h-3.5" /> Academia
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Programs</span>
                          <span className="font-medium">
                            {m.academia.programsSubmitted} /{" "}
                            {m.academia.programsTotal}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            LORs pending
                          </span>
                          <span className="font-medium">
                            {m.academia.lorsPendingCount}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            Upcoming exams
                          </span>
                          <span className="font-medium">
                            {m.academia.testsUpcomingCount}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Admits</span>
                          <span className="font-medium">
                            {m.academia.admitsCount}
                          </span>
                        </div>
                      </div>
                    )}

                    {allowIndustry && (
                      <div className="rounded-lg bg-industry/5 border border-industry/15 p-3 space-y-1 text-xs">
                        <div className="font-semibold text-industry flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5" /> Industry
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Applied</span>
                          <span className="font-medium">
                            {m.industry.appsSubmitted} / {m.industry.oppsActive}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            Interviewing
                          </span>
                          <span className="font-medium">
                            {m.industry.interviewsCount}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Offers</span>
                          <span className="font-medium">
                            {m.industry.offersCount}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Next Milestones
                      </div>
                      {m.topItems.length === 0 ? (
                        <div className="text-xs text-muted-foreground italic">
                          None scheduled
                        </div>
                      ) : (
                        m.topItems.map((item) => (
                          <div
                            key={item.id}
                            className="text-xs flex items-center justify-between gap-2 py-1 border-b border-border/30 last:border-b-0"
                          >
                            <span className="truncate text-foreground">
                              {item.title}
                            </span>
                            <span
                              className={cn(
                                "shrink-0 font-medium text-[11px]",
                                item.daysLeft < 0
                                  ? "text-rose-500"
                                  : "text-muted-foreground"
                              )}
                            >
                              {item.daysLeft < 0
                                ? `${Math.abs(item.daysLeft)}d late`
                                : `${item.daysLeft}d`}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenWorkspace(m.workspaceId)}
                    className="w-full text-xs gap-1.5"
                  >
                    Open {clientSingular} <ArrowRight className="w-3 h-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

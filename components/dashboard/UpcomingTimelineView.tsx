"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { 
  GraduationCap, 
  Briefcase, 
  Calendar, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  ChevronRight, 
  ExternalLink, 
  Search, 
  Filter, 
  ClipboardCheck, 
  Award, 
  MessageSquare, 
  Users, 
  Flame, 
  Sparkles, 
  ChevronDown, 
  ChevronUp, 
  X,
  Compass,
  GitFork
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn, formatDate, toSafeExternalUrl } from "@/lib/utils";
import { SystemMapItem } from "@/convex/systemMap";

interface UpcomingTimelineViewProps {
  items: SystemMapItem[];
  selectedTrack: "all" | "academia" | "industry";
}

type CategoryFilter = "all" | "deadlines" | "tests" | "scholarships" | "interviews" | "decisions";

export function UpcomingTimelineView({ items, selectedTrack }: UpcomingTimelineViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showOverdue, setShowOverdue] = useState(false);

  // Filter items based on selectedTrack, categoryFilter, and searchQuery
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // 1. Track filter
      if (selectedTrack !== "all" && item.track !== selectedTrack) {
        return false;
      }

      // 2. Category filter
      if (categoryFilter === "deadlines") {
        if (item.category !== "program_deadline" && item.category !== "job_deadline" && item.category !== "scholarship_deadline") return false;
        // Do NOT show already submitted applications or post-application items under pending submission deadlines!
        if ((item.details?.is_post_application && !item.details?.is_oa) || item.status === "applied" || item.status === "submitted") return false;
      } else if (categoryFilter === "tests") {
        if (item.category !== "test_date" && item.category !== "test_registration") return false;
      } else if (categoryFilter === "scholarships") {
        if (
          item.category !== "scholarship_deadline" && 
          item.category !== "scholarship_decision" && 
          item.category !== "scholarship_status" && 
          !(item.category === "follow_up" && item.id.startsWith("sch_"))
        ) return false;
      } else if (categoryFilter === "interviews") {
        if (item.category !== "interview" && (item.category !== "follow_up" || item.id.startsWith("sch_"))) return false;
      } else if (categoryFilter === "decisions") {
        if (
          item.category !== "scholarship_decision" && 
          item.category !== "job_decision" && 
          item.category !== "scholarship_status" && 
          item.category !== "job_status" && 
          !item.details?.is_post_application
        ) return false;
      }

      // 3. Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesTitle = item.title.toLowerCase().includes(query);
        const matchesSubtitle = item.subtitle.toLowerCase().includes(query);
        const matchesTier = item.tier?.toLowerCase().includes(query);
        const matchesStatus = item.status?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesSubtitle && !matchesTier && !matchesStatus) {
          return false;
        }
      }

      return true;
    });
  }, [items, selectedTrack, categoryFilter, searchQuery]);

  // Group into horizons
  const horizons = useMemo(() => {
    const immediate = filteredItems.filter((i) => i.horizon === "immediate_7d");
    const active = filteredItems.filter((i) => i.horizon === "active_30d");
    const medium = filteredItems.filter((i) => i.horizon === "medium_90d");
    const future = filteredItems.filter((i) => i.horizon === "future");
    const overdue = filteredItems.filter((i) => i.horizon === "overdue");

    return { immediate, active, medium, future, overdue };
  }, [filteredItems]);

  const overdueCount = horizons.overdue.length;

  // Helper to render Category Badge & Icon
  const renderCategoryInfo = (category: SystemMapItem["category"], isPostApp?: boolean) => {
    switch (category) {
      case "program_deadline":
        return {
          icon: <GraduationCap className="w-3 h-3 text-academia" />,
          label: "Application Deadline",
          color: "bg-academia/10 text-academia border-academia/20",
        };
      case "scholarship_deadline":
        return {
          icon: <Award className="w-3 h-3 text-emerald-500" />,
          label: "Scholarship Deadline",
          color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
        };
      case "scholarship_decision":
        return {
          icon: <Sparkles className="w-3 h-3 text-indigo-500" />,
          label: "Scholarship Result Expected",
          color: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
        };
      case "scholarship_status":
        return {
          icon: <CheckCircle2 className="w-3 h-3 text-emerald-500" />,
          label: "Scholarship Submitted",
          color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
        };
      case "test_date":
        return {
          icon: <ClipboardCheck className="w-3 h-3 text-amber-500" />,
          label: "Test / Exam Date",
          color: "bg-amber-500/10 text-amber-500 border-amber-500/20",
        };
      case "test_registration":
        return {
          icon: <Calendar className="w-3 h-3 text-amber-500" />,
          label: "Test Registration Deadline",
          color: "bg-amber-500/10 text-amber-500 border-amber-500/20",
        };
      case "job_deadline":
        return {
          icon: <Briefcase className="w-3 h-3 text-blue-500" />,
          label: isPostApp ? "Online Assessment (OA)" : "Job Application Deadline",
          color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
        };
      case "job_decision":
        return {
          icon: <Sparkles className="w-3 h-3 text-indigo-500" />,
          label: "Result Expected",
          color: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
        };
      case "job_status":
        return {
          icon: <CheckCircle2 className="w-3 h-3 text-blue-500" />,
          label: "Internship Active",
          color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
        };
      case "interview":
        return {
          icon: <MessageSquare className="w-3 h-3 text-indigo-500" />,
          label: "Interview / OA",
          color: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
        };
      case "follow_up":
        return {
          icon: isPostApp ? <Clock className="w-3 h-3 text-cyan-500" /> : <Users className="w-3 h-3 text-cyan-500" />,
          label: isPostApp ? "Post-Application Follow-up" : "Contact Follow-up",
          color: "bg-cyan-500/10 text-cyan-500 border-cyan-500/20",
        };
      default:
        return {
          icon: <Calendar className="w-3 h-3 text-muted-foreground" />,
          label: "Milestone",
          color: "bg-secondary text-muted-foreground border-border",
        };
    }
  };

  // Helper for Urgency Accent
  const getUrgencyBorder = (urgency: SystemMapItem["urgency"], isOverdue: boolean) => {
    if (isOverdue) return "border-l-4 border-l-rose-500/70";
    if (urgency === "critical") return "border-l-4 border-l-rose-500";
    if (urgency === "high") return "border-l-4 border-l-amber-500";
    if (urgency === "medium") return "border-l-4 border-l-blue-500";
    return "border-l-4 border-l-muted-foreground/30";
  };

  // Render a Single Milestone Card
  const renderItemCard = (item: SystemMapItem) => {
    const isOverdue = item.daysLeft < 0;
    const isPostApp = Boolean(item.details?.is_post_application || item.status === "applied" || item.status === "submitted");
    const cat = renderCategoryInfo(item.category, item.details?.is_post_application);

    return (
      <div
        key={item.id}
        className={cn(
          "bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between hover:shadow-md transition-all group",
          getUrgencyBorder(item.urgency, isOverdue)
        )}
      >
        <div>
          {/* Top Row: Track + Category + Countdown / Post-App Status */}
          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Track Badge */}
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border",
                  item.track === "academia"
                    ? "bg-academia/10 text-academia border-academia/20"
                    : "bg-industry/10 text-industry border-industry/20"
                )}
              >
                {item.track}
              </span>

              {/* Category Pill */}
              <span
                className={cn(
                  "flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border",
                  cat.color
                )}
              >
                {cat.icon}
                <span>{cat.label}</span>
              </span>

              {/* Tier Badge (if applicable) */}
              {item.tier && (
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border",
                    item.tier === "reach"
                      ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                      : item.tier === "match"
                      ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                      : "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                  )}
                >
                  {item.tier}
                </span>
              )}
            </div>

            {/* Countdown / Post-Application Status Badge */}
            <div>
              {item.details?.is_post_application || item.status === "applied" ? (
                item.category === "follow_up" ? (
                  isOverdue ? (
                    <span className="text-[11px] font-bold text-rose-500 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-full">
                      Follow-up {Math.abs(item.daysLeft)}d overdue
                    </span>
                  ) : item.daysLeft === 0 ? (
                    <span className="text-[11px] font-bold text-amber-500 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full">
                      Follow-up Today
                    </span>
                  ) : item.daysLeft === 1 ? (
                    <span className="text-[11px] font-bold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                      Follow-up Tomorrow
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-full">
                      Follow-up in {item.daysLeft}d
                    </span>
                  )
                ) : item.category === "scholarship_decision" || item.category === "job_decision" ? (
                  <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-indigo-500" />
                    {item.daysLeft <= 0 ? "Result Expected Now" : `Decision in ${item.daysLeft}d`}
                  </span>
                ) : item.details?.is_oa ? (
                  <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <ClipboardCheck className="w-3 h-3 text-blue-500" />
                    {item.daysLeft <= 0 ? "OA Due Today" : `OA in ${item.daysLeft}d`}
                  </span>
                ) : (
                  <span className={cn(
                    "text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1 border",
                    item.track === "industry"
                      ? "text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20 capitalize"
                      : "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                  )}>
                    <CheckCircle2 className="w-3 h-3" />
                    {item.track === "industry" ? (item.status ? item.status.replace(/_/g, " ") : "Applied") : "Applied • Awaiting Decision"}
                  </span>
                )
              ) : item.status === "submitted" ? (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                  Submitted • Under Review
                </span>
              ) : isOverdue ? (
                <span className="text-[11px] font-bold text-rose-500 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-full">
                  {Math.abs(item.daysLeft)}d overdue
                </span>
              ) : item.daysLeft === 0 ? (
                <span className="text-[11px] font-bold text-rose-500 bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded-full animate-pulse">
                  Due Today!
                </span>
              ) : item.daysLeft === 1 ? (
                <span className="text-[11px] font-bold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                  Due Tomorrow
                </span>
              ) : (
                <span
                  className={cn(
                    "text-[11px] font-medium px-2 py-0.5 rounded-full border",
                    item.daysLeft <= 7
                      ? "text-amber-500 bg-amber-500/10 border-amber-500/20 font-semibold"
                      : "text-muted-foreground bg-secondary/60 border-border/50"
                  )}
                >
                  In {item.daysLeft} days
                </span>
              )}
            </div>
          </div>

          {/* Title & Subtitle */}
          <Link href={item.linkUrl} className="block group/link">
            <h4 className="font-bold text-base text-foreground group-hover/link:text-academia transition-colors line-clamp-1">
              {item.title}
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
              {item.subtitle}
            </p>
          </Link>

          {/* Post-Application Details Block */}
          {item.details?.is_post_application && (
            <div className="mt-2.5 p-2.5 rounded-lg bg-secondary/30 border border-border/40 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground flex-wrap gap-2">
                {item.details.applied_at && (
                  <span>Applied: <strong className="text-foreground">{formatDate(item.details.applied_at)}</strong></span>
                )}
                {item.details.is_oa && (
                  <span>OA Due: <strong className="text-blue-500">{formatDate(item.date)}</strong></span>
                )}
                {item.details.decision_date && (
                  <span>Decision Expected: <strong className="text-foreground">{formatDate(item.details.decision_date)}</strong></span>
                )}
                {item.details.amount && (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{item.details.amount}</span>
                )}
              </div>
              {item.details.follow_up_notes && (
                <div className="text-[11px] text-muted-foreground pt-1 border-t border-border/30">
                  <span className="font-semibold text-foreground">Follow-up Note: </span>
                  {item.details.follow_up_notes}
                </div>
              )}
            </div>
          )}

          {/* Extra Details / Status / Score targets */}
          {item.details && !item.details.is_post_application && (
            <div className="flex items-center gap-2 mt-2 text-[11px] text-muted-foreground flex-wrap">
              {item.details.degree_type && (
                <span className="bg-secondary/50 px-1.5 py-0.5 rounded text-foreground/80 font-medium">
                  {item.details.degree_type}
                </span>
              )}
              {item.details.term && (
                <span className="bg-secondary/40 px-1.5 py-0.5 rounded">
                  {item.details.term}
                </span>
              )}
              {item.details.is_target_intake !== undefined && (
                <span className={cn(
                  "px-1.5 py-0.5 rounded font-semibold text-[10px] border",
                  item.details.is_target_intake
                    ? "bg-academia/15 text-academia border-academia/30"
                    : "bg-secondary text-muted-foreground border-border/40"
                )}>
                  {item.details.is_target_intake ? "Target Cycle" : "Alternate Cycle"}
                </span>
              )}
              {item.details.score_target && (
                <span className="text-amber-500 font-medium">
                  Target: {item.details.score_target}
                </span>
              )}
              {item.details.test_type && (
                <span className="bg-secondary/40 px-1.5 py-0.5 rounded">
                  {item.details.test_type}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Card Footer: Date + Action Buttons */}
        <div className="flex items-center justify-between pt-3 mt-3 border-t border-border/40 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Calendar className="w-3.5 h-3.5" />
            <span className="font-medium text-foreground/90">
              {item.details?.is_post_application && item.details.applied_at && !item.details.follow_up_notes && !item.details.decision_date
                ? `Submitted: ${formatDate(item.details.applied_at)}`
                : formatDate(item.date)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {toSafeExternalUrl(item.details?.portal || item.details?.portal_url) && (
              <a
                href={toSafeExternalUrl(item.details?.portal || item.details?.portal_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 px-2 py-1 rounded bg-secondary/40 hover:bg-secondary border border-border/40 transition-colors"
                title="Open Application Portal"
              >
                Check Portal <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
            <Link
              href={item.linkUrl}
              className="text-[11px] font-semibold text-academia hover:text-academia/80 flex items-center gap-0.5 px-2.5 py-1 rounded bg-academia/10 hover:bg-academia/20 border border-academia/20 transition-colors"
            >
              Open <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div id="upcoming-timeline" className="space-y-6 scroll-mt-20">
      {/* Filter & Search Bar */}
      <div className="bg-card border border-border/50 rounded-xl p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Category Filter Pills */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 text-xs scrollbar-none">
          <span className="text-muted-foreground flex items-center gap-1 mr-1 text-[11px] font-medium shrink-0">
            <Filter className="w-3 h-3" /> Category:
          </span>
          <button
            onClick={() => setCategoryFilter("all")}
            className={cn(
              "px-2.5 py-1 rounded-md transition-colors shrink-0 font-medium",
              categoryFilter === "all"
                ? "bg-foreground text-background font-semibold"
                : "bg-secondary/50 text-muted-foreground hover:text-foreground"
            )}
          >
            All Milestones ({filteredItems.length})
          </button>
          <button
            onClick={() => setCategoryFilter("deadlines")}
            className={cn(
              "px-2.5 py-1 rounded-md transition-colors shrink-0 font-medium flex items-center gap-1",
              categoryFilter === "deadlines"
                ? "bg-foreground text-background font-semibold"
                : "bg-secondary/50 text-muted-foreground hover:text-foreground"
            )}
          >
            <GraduationCap className="w-3 h-3" /> Deadlines
          </button>
          <button
            onClick={() => setCategoryFilter("tests")}
            className={cn(
              "px-2.5 py-1 rounded-md transition-colors shrink-0 font-medium flex items-center gap-1",
              categoryFilter === "tests"
                ? "bg-foreground text-background font-semibold"
                : "bg-secondary/50 text-muted-foreground hover:text-foreground"
            )}
          >
            <ClipboardCheck className="w-3 h-3" /> Tests & Exams
          </button>
          <button
            onClick={() => setCategoryFilter("scholarships")}
            className={cn(
              "px-2.5 py-1 rounded-md transition-colors shrink-0 font-medium flex items-center gap-1",
              categoryFilter === "scholarships"
                ? "bg-foreground text-background font-semibold"
                : "bg-secondary/50 text-muted-foreground hover:text-foreground"
            )}
          >
            <Award className="w-3 h-3" /> Scholarships
          </button>
          <button
            onClick={() => setCategoryFilter("interviews")}
            className={cn(
              "px-2.5 py-1 rounded-md transition-colors shrink-0 font-medium flex items-center gap-1",
              categoryFilter === "interviews"
                ? "bg-foreground text-background font-semibold"
                : "bg-secondary/50 text-muted-foreground hover:text-foreground"
            )}
          >
            <Briefcase className="w-3 h-3" /> Interviews & Jobs
          </button>
          <button
            onClick={() => setCategoryFilter("decisions")}
            className={cn(
              "px-2.5 py-1 rounded-md transition-colors shrink-0 font-medium flex items-center gap-1",
              categoryFilter === "decisions"
                ? "bg-foreground text-background font-semibold"
                : "bg-secondary/50 text-muted-foreground hover:text-foreground"
            )}
          >
            <GitFork className="w-3 h-3 text-amber-500" /> In Review & Decisions
          </button>
        </div>

        {/* Search Input */}
        <div className="relative md:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search milestones..."
            className="pl-8 pr-7 h-8 text-xs bg-secondary/30"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* OVERDUE ACCORDION (If any exist) */}
      {overdueCount > 0 && (
        <div className="border border-rose-500/30 bg-rose-500/5 rounded-xl overflow-hidden">
          <button
            onClick={() => setShowOverdue(!showOverdue)}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-rose-500/10 transition-colors"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500" />
              <span className="font-bold text-sm text-foreground">
                Past / Overdue Milestones
              </span>
              <span className="bg-rose-500/20 text-rose-500 text-xs font-bold px-2 py-0.5 rounded-full">
                {overdueCount} {overdueCount === 1 ? "item" : "items"}
              </span>
            </div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <span>{showOverdue ? "Hide" : "Show"} overdue</span>
              {showOverdue ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {showOverdue && (
            <div className="p-4 border-t border-rose-500/20 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {horizons.overdue.map(renderItemCard)}
            </div>
          )}
        </div>
      )}

      {/* HORIZON SECTION 1: Next 7 Days (Immediate Radar) */}
      {horizons.immediate.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-1 rounded-md bg-rose-500/10 text-rose-500 border border-rose-500/20">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                Immediate Radar (Next 7 Days)
                <span className="bg-rose-500/10 text-rose-500 text-[10px] font-bold px-1.5 py-0.2 rounded-full border border-rose-500/20">
                  {horizons.immediate.length} Critical
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                Requires active submission, test attendance, or immediate follow-up
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {horizons.immediate.map(renderItemCard)}
          </div>
        </div>
      )}

      {/* HORIZON SECTION 2: 8 – 30 Days (Active Sprint) */}
      {horizons.active.length > 0 && (
        <div id="horizon-active-30d" className="space-y-3 scroll-mt-24 transition-all">
          <div className="flex items-center gap-2">
            <div className="p-1 rounded-md bg-blue-500/10 text-blue-500 border border-blue-500/20">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                Active Sprint (8 – 30 Days)
                <span className="bg-blue-500/10 text-blue-500 text-[10px] font-bold px-1.5 py-0.2 rounded-full border border-blue-500/20">
                  {horizons.active.length} Upcoming
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                Finalizing SOP drafts, LOR submission follow-ups, and practice mocks
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {horizons.active.map(renderItemCard)}
          </div>
        </div>
      )}

      {/* HORIZON SECTION 3: 31 – 90 Days (Medium Horizon) */}
      {horizons.medium.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-1 rounded-md bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                Medium Horizon (31 – 90 Days)
                <span className="bg-secondary text-muted-foreground text-[10px] font-semibold px-1.5 py-0.2 rounded-full border border-border">
                  {horizons.medium.length} Scheduled
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                Secondary deadlines, scholarship application openings, and subsequent test windows
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {horizons.medium.map(renderItemCard)}
          </div>
        </div>
      )}

      {/* HORIZON SECTION 4: 90+ Days (Future Pipeline) */}
      {horizons.future.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-1 rounded-md bg-purple-500/10 text-purple-500 border border-purple-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                Long-Term Pipeline (90+ Days)
                <span className="bg-secondary text-muted-foreground text-[10px] font-semibold px-1.5 py-0.2 rounded-full border border-border">
                  {horizons.future.length} Planned
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                Late round admissions, summer programs, and deferred deadlines
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {horizons.future.map(renderItemCard)}
          </div>
        </div>
      )}

      {/* Empty State when no items matched */}
      {filteredItems.length === 0 && (
        <div className="bg-card border border-dashed border-border/80 rounded-xl py-12 px-4 text-center flex flex-col items-center justify-center">
          <Compass className="w-10 h-10 text-muted-foreground/50 mb-3" />
          <h4 className="font-bold text-sm text-foreground">No Milestones Found</h4>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            {searchQuery || categoryFilter !== "all"
              ? "No items match your active search or category filters. Try clearing filters to view all upcoming milestones."
              : "There are no upcoming milestones logged for the selected track yet."}
          </p>
          {(searchQuery || categoryFilter !== "all") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCategoryFilter("all");
                setSearchQuery("");
              }}
              className="mt-4 text-xs"
            >
              Reset Filters
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

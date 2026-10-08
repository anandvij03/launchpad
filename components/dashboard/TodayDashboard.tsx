"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { 
  AlertTriangle, 
  ChevronRight, 
  GraduationCap, 
  Briefcase, 
  ExternalLink, 
  CheckCircle2, 
  Sparkles,
  RefreshCw
} from "lucide-react";
import { SystemMapHeader } from "./SystemMapHeader";
import { UpcomingTimelineView } from "./UpcomingTimelineView";
import { DecisionMapView } from "./DecisionMapView";
import { PendingDecisionsDialog } from "./PendingDecisionsDialog";
import { SystemReadinessDialog } from "./SystemReadinessDialog";
import { PendingDecisionItem } from "@/convex/systemMap";
import { cn } from "@/lib/utils";

export function TodayDashboard() {
  const data = useQuery(api.systemMap.getSystemMapData);
  const livePrograms = useQuery(api.programs.listWithOrg);
  const liveScholarships = useQuery(api.scholarships.listAll);
  const liveApplications = useQuery(api.applications.listWithDetails);

  const [selectedTrack, setSelectedTrack] = useState<"all" | "academia" | "industry">("all");
  const [viewMode, setViewMode] = useState<"timeline" | "decision_map">("timeline");
  const [alertsDismissed, setAlertsDismissed] = useState<Record<string, boolean>>({});
  const [pendingDecisionsOpen, setPendingDecisionsOpen] = useState(false);
  const [readinessOpen, setReadinessOpen] = useState(false);

  // Fallback-resilient computation for in-review pending decisions across programs, scholarships, and industry
  const effectivePendingDecisions = useMemo(() => {
    if (data?.pendingDecisions && data.pendingDecisions.length > 0) {
      return data.pendingDecisions;
    }

    const list: PendingDecisionItem[] = [];

    // 1. Academia Programs
    if (livePrograms) {
      for (const prog of livePrograms) {
        if (
          prog.status === "submitted" ||
          prog.status === "interview_additional_requested" ||
          prog.status === "decision_received"
        ) {
          const univName = prog.university || (prog as any).organization?.name || "University";
          let statusDisplay = "Submitted & In Review";
          if (prog.status === "interview_additional_requested") statusDisplay = "Interview / Info Requested";
          if (prog.status === "decision_received") statusDisplay = "Decision Released";

          list.push({
            id: `dec_prog_${prog._id}`,
            title: univName,
            subtitle: `${prog.program_name || prog.department} (${prog.degree_type?.toUpperCase() || "DEGREE"})`,
            track: "academia",
            type: "program",
            status: prog.status,
            statusDisplay,
            portalUrl: prog.portal_url,
            linkUrl: `/academia/${prog._id}`,
          });
        }
      }
    }

    // 2. Applied Scholarships
    if (liveScholarships) {
      for (const sch of liveScholarships) {
        if (sch.status === "applied") {
          list.push({
            id: `dec_sch_${sch._id}`,
            title: sch.name,
            subtitle: `${sch.provider} • ${sch.amount || "Funding"}`,
            track: "academia",
            type: "scholarship",
            status: sch.status,
            statusDisplay: "Applied & Awaiting Result",
            decisionDate: sch.decision_date,
            appliedAt: sch.applied_at,
            portalUrl: sch.application_portal || sch.link,
            linkUrl: `/academia/scholarships`,
            amount: sch.amount,
          });
        }
      }
    }

    // 3. Industry Applications
    if (liveApplications) {
      for (const app of liveApplications) {
        if (
          app.status === "submitted_or_outreach" ||
          app.status === "applied_outreach_sent" ||
          (app.status as string) === "oa_or_initial_chat" ||
          app.status === "awaiting_response" ||
          app.status === "interview_scheduled" ||
          app.status === "interview_or_proposal" ||
          app.status === "interview_complete" ||
          app.status === "offer" ||
          app.status === "offer_or_accepted"
        ) {
          const companyName = (app as any).organization?.name || (app as any).opportunity?.title || "Industry Opportunity";
          let statusDisplay = "Submitted & In Review";
          if ((app.status as string) === "oa_or_initial_chat") statusDisplay = "OA / Initial Assessment";
          if (app.status.includes("interview")) statusDisplay = "Interview Stage";
          if (app.status.includes("offer")) statusDisplay = "Offer Extended";
          if (app.status === "awaiting_response") statusDisplay = "Awaiting Response";

          list.push({
            id: `dec_app_${app._id}`,
            title: companyName,
            subtitle: (app as any).opportunity?.title || "8th Sem Internship",
            track: "industry",
            type: "job",
            status: app.status,
            statusDisplay,
            decisionDate: app.decision_date,
            appliedAt: app.applied_at || app.submitted_at,
            portalUrl: app.portal_url || (app as any).opportunity?.website,
            linkUrl: (app as any).opportunity ? `/8thsemapplications/${(app as any).opportunity._id}` : `/8thsemapplications`,
          });
        }
      }
    }

    return list;
  }, [data?.pendingDecisions, livePrograms, liveScholarships, liveApplications]);

  // Scholarship Funnel computation
  const effectiveScholarshipFunnel = useMemo(() => {
    if (data?.funnel && (data.funnel as any).scholarships) {
      return (data.funnel as any).scholarships;
    }
    if (!liveScholarships) {
      return { total: 0, byStatus: { exploring: 0, applied: 0, awarded: 0, rejected: 0 } };
    }
    return {
      total: liveScholarships.length,
      byStatus: {
        exploring: liveScholarships.filter((s) => s.status === "exploring").length,
        applied: liveScholarships.filter((s) => s.status === "applied").length,
        awarded: liveScholarships.filter((s) => s.status === "awarded").length,
        rejected: liveScholarships.filter((s) => s.status === "rejected").length,
      },
    };
  }, [data?.funnel, liveScholarships]);

  // Decision Forks with Awarded Scholarships included
  const effectiveDecisionForks = useMemo(() => {
    const baseForks = data?.decisionForks || {
      hasForks: false,
      admittedProgramsCount: 0,
      offersCount: 0,
      items: [],
    };

    const awardedSchs = (liveScholarships || []).filter((s) => s.status === "awarded");
    if (awardedSchs.length === 0) return baseForks;

    const hasSchs = baseForks.items.some((i: any) => i.type === "scholarship_award");
    if (hasSchs) return baseForks;

    const schItems = awardedSchs.map((s) => ({
      id: s._id,
      type: "scholarship_award",
      title: s.name,
      subtitle: `${s.provider} • ${s.amount || "Funding Awarded"}`,
      linkUrl: "/academia/scholarships",
    }));

    return {
      ...baseForks,
      hasForks: true,
      awardedScholarshipsCount: awardedSchs.length,
      items: [...baseForks.items, ...schItems],
    };
  }, [data?.decisionForks, liveScholarships]);

  // Effective stats
  const effectiveStats = useMemo(() => {
    if (!data?.stats) return undefined;
    return {
      ...data.stats,
      pendingDecisionsCount: Math.max(data.stats.pendingDecisionsCount, effectivePendingDecisions.length),
    };
  }, [data?.stats, effectivePendingDecisions.length]);

  // Effective funnel
  const effectiveFunnel = useMemo(() => {
    if (!data?.funnel) {
      return {
        academia: {
          total: 0,
          byTier: { reach: 0, match: 0, safety: 0 },
          byStatus: { shortlisted: 0, prepAndChecklist: 0, submitted: 0, decisionReceived: 0 },
        },
        industry: {
          total: 0,
          byStatus: { draft: 0, active: 0, interviews: 0, offers: 0 },
        },
        scholarships: effectiveScholarshipFunnel,
      };
    }
    return {
      ...data.funnel,
      scholarships: effectiveScholarshipFunnel,
    };
  }, [data?.funnel, effectiveScholarshipFunnel]);

  const handleJumpTo30d = () => {
    setViewMode("timeline");
    setTimeout(() => {
      const el = document.getElementById("horizon-active-30d") || document.getElementById("upcoming-timeline");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 100);
  };

  const handleOpenPendingDecisions = () => {
    setPendingDecisionsOpen(true);
  };

  const handleJumpToBottlenecks = () => {
    if (activeAlerts.length > 0 || (effectiveStats?.alertsCount || 0) > 0) {
      const el = document.getElementById("readiness-bottlenecks");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("ring-2", "ring-rose-500", "transition-all");
        setTimeout(() => el.classList.remove("ring-2", "ring-rose-500"), 2000);
      }
    } else {
      setReadinessOpen(true);
    }
  };

  const handleNavigateToDecisionMap = () => {
    setViewMode("decision_map");
    setTimeout(() => {
      const el = document.getElementById("decision-map");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 100);
  };

  // Filter alerts by track and dismissed state
  const activeAlerts = useMemo(() => {
    if (!data?.alerts) return [];
    return data.alerts.filter((alert) => {
      if (alertsDismissed[alert.id]) return false;
      if (selectedTrack !== "all" && alert.track !== selectedTrack) return false;
      return true;
    });
  }, [data?.alerts, selectedTrack, alertsDismissed]);

  if (data === undefined || !effectiveStats) {
    return (
      <div className="space-y-6 animate-pulse">
        {/* Skeleton HUD */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-card border border-border/50 rounded-xl" />
          ))}
        </div>
        {/* Skeleton Content */}
        <div className="h-10 bg-secondary/30 rounded-lg w-72" />
        <div className="space-y-3">
          <div className="h-24 bg-card border border-border/50 rounded-xl" />
          <div className="h-24 bg-card border border-border/50 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-10">
      {/* ─── 1. TOP SYSTEM MAP HUD & CONTROLS ─────────────────────────────── */}
      <SystemMapHeader
        stats={effectiveStats}
        selectedTrack={selectedTrack}
        onSelectTrack={setSelectedTrack}
        viewMode={viewMode}
        onSelectViewMode={setViewMode}
        onJumpTo30d={handleJumpTo30d}
        onOpenPendingDecisions={handleOpenPendingDecisions}
        onJumpToBottlenecks={handleJumpToBottlenecks}
      />

      {/* ─── 2. READINESS & BOTTLENECK ALERTS BANNER ──────────────────────── */}
      {activeAlerts.length > 0 && (
        <div id="readiness-bottlenecks" className="bg-rose-500/10 border border-rose-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs scroll-mt-24 transition-all">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-rose-500 font-bold text-sm">
              <AlertTriangle className="w-4 h-4" />
              <span>Readiness Bottlenecks & Warnings</span>
              <span className="bg-rose-500/20 text-rose-500 text-[10px] font-bold px-2 py-0.5 rounded-full">
                {activeAlerts.length} Action{activeAlerts.length > 1 ? "s" : ""}
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground hidden sm:inline">
              Requires immediate checklist progression or mock tests
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeAlerts.map((alert) => (
              <div
                key={alert.id}
                className="bg-card/90 border border-rose-500/20 rounded-xl p-3.5 flex flex-col justify-between gap-2 shadow-xs hover:border-rose-500/40 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border",
                        alert.track === "academia"
                          ? "bg-academia/10 text-academia border-academia/20"
                          : "bg-industry/10 text-industry border-industry/20"
                      )}
                    >
                      {alert.track}
                    </span>
                    <button
                      onClick={() =>
                        setAlertsDismissed((prev) => ({ ...prev, [alert.id]: true }))
                      }
                      className="text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      Dismiss
                    </button>
                  </div>
                  <h4 className="font-bold text-sm text-foreground">
                    {alert.title}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    {alert.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-border/40 flex justify-end">
                  <Link
                    href={alert.linkUrl}
                    className="text-xs font-semibold text-rose-500 hover:text-rose-400 flex items-center gap-0.5"
                  >
                    Fix Bottleneck <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── 3. ACTIVE VIEW: TIMELINE VS DECISION MAP ──────────────────────── */}
      {viewMode === "timeline" ? (
        <UpcomingTimelineView
          items={data.timeline}
          selectedTrack={selectedTrack}
        />
      ) : (
        <DecisionMapView
          funnel={effectiveFunnel}
          decisionForks={effectiveDecisionForks}
          pendingDecisions={effectivePendingDecisions}
          selectedTrack={selectedTrack}
        />
      )}

      {/* ─── 4. MODALS FOR INTERACTIVE HUD ACTIONS ────────────────────────── */}
      <PendingDecisionsDialog
        open={pendingDecisionsOpen}
        onClose={() => setPendingDecisionsOpen(false)}
        items={effectivePendingDecisions}
      />

      <SystemReadinessDialog
        open={readinessOpen}
        onClose={() => setReadinessOpen(false)}
        alertsCount={effectiveStats.alertsCount}
        onReviewBottlenecks={handleJumpToBottlenecks}
      />
    </div>
  );
}

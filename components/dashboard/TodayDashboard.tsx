"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { api } from "@/convex/_generated/api";
import { useWorkspace, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { SystemMapHeader } from "./SystemMapHeader";
import { UpcomingTimelineView } from "./UpcomingTimelineView";
import { cn } from "@/lib/utils";

const DecisionMapView = dynamic(
  () => import("./DecisionMapView").then((m) => m.DecisionMapView),
  { ssr: false, loading: () => <div className="p-8 text-sm text-muted-foreground">Loading decision map...</div> }
);
const PendingDecisionsDialog = dynamic(
  () => import("./PendingDecisionsDialog").then((m) => m.PendingDecisionsDialog),
  { ssr: false }
);
const SystemReadinessDialog = dynamic(
  () => import("./SystemReadinessDialog").then((m) => m.SystemReadinessDialog),
  { ssr: false }
);

export function TodayDashboard() {
  const { useCaseConfig } = useWorkspace();
  const data = useWorkspaceQuery(api.systemMap.getSystemMapData);
  const { academia: allowAcademia, industry: allowIndustry } = useCaseConfig.tracks;
  const showBothTracks = allowAcademia && allowIndustry;

  const [trackOverride, setTrackOverride] = useState<"all" | "academia" | "industry" | null>(null);
  const selectedTrack: "all" | "academia" | "industry" = !showBothTracks
    ? allowAcademia
      ? "academia"
      : "industry"
    : trackOverride ?? "all";
  const setSelectedTrack = setTrackOverride;
  const [viewMode, setViewMode] = useState<"timeline" | "decision_map">("timeline");
  const [alertsDismissed, setAlertsDismissed] = useState<Record<string, boolean>>({});
  const [pendingDecisionsOpen, setPendingDecisionsOpen] = useState(false);
  const [readinessOpen, setReadinessOpen] = useState(false);

  const effectiveTimeline = useMemo(
    () =>
      (data?.timeline ?? []).filter((item) =>
        item.track === "academia" ? allowAcademia : allowIndustry
      ),
    [data?.timeline, allowAcademia, allowIndustry]
  );
  const effectivePendingDecisions = useMemo(
    () =>
      (data?.pendingDecisions ?? []).filter((item) =>
        item.track === "academia" ? allowAcademia : allowIndustry
      ),
    [data?.pendingDecisions, allowAcademia, allowIndustry]
  );
  const effectiveFunnel = data?.funnel;
  const effectiveDecisionForks = data?.decisionForks;

  const activeAlerts = useMemo(() => {
    const alerts = data?.alerts ?? [];
    return alerts.filter((alert) => {
      if (!(alert.track === "academia" ? allowAcademia : allowIndustry)) return false;
      if (alertsDismissed[alert.id]) return false;
      if (selectedTrack !== "all" && alert.track !== selectedTrack) return false;
      return true;
    });
  }, [data?.alerts, selectedTrack, alertsDismissed, allowAcademia, allowIndustry]);

  const effectiveStats = useMemo(() => {
    if (!data?.stats) return undefined;
    if (showBothTracks) return data.stats;
    const upcoming30d = effectiveTimeline.filter(
      (item) => item.daysLeft >= 0 && item.daysLeft <= 30 && !item.details?.no_imminent_deadline
    );
    const nextMilestone =
      effectiveTimeline.find(
        (item) => item.daysLeft >= -1 && !item.details?.no_imminent_deadline
      ) ?? null;
    const scopedAlertsCount = (data.alerts ?? []).filter((a) =>
      a.track === "academia" ? allowAcademia : allowIndustry
    ).length;

    return {
      ...data.stats,
      nextMilestone,
      upcoming30dCount: upcoming30d.length,
      pendingDecisionsCount: effectivePendingDecisions.length,
      alertsCount: scopedAlertsCount,
      totalTrackedAcademia: allowAcademia ? data.stats.totalTrackedAcademia : 0,
      totalTrackedIndustry: allowIndustry ? data.stats.totalTrackedIndustry : 0,
    };
  }, [
    data?.stats,
    data?.alerts,
    showBothTracks,
    effectiveTimeline,
    effectivePendingDecisions,
    allowAcademia,
    allowIndustry,
  ]);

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

  if (data === undefined || !effectiveStats || !effectiveFunnel || !effectiveDecisionForks) {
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
        allowedTracks={useCaseConfig.tracks}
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
          items={effectiveTimeline}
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
      {pendingDecisionsOpen && (
        <PendingDecisionsDialog
          open={pendingDecisionsOpen}
          onClose={() => setPendingDecisionsOpen(false)}
          items={effectivePendingDecisions}
        />
      )}

      {readinessOpen && (
        <SystemReadinessDialog
          open={readinessOpen}
          onClose={() => setReadinessOpen(false)}
          alertsCount={effectiveStats.alertsCount}
          onReviewBottlenecks={handleJumpToBottlenecks}
        />
      )}
    </div>
  );
}

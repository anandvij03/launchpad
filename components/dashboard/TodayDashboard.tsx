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
import { cn } from "@/lib/utils";

export function TodayDashboard() {
  const data = useQuery(api.systemMap.getSystemMapData);
  const [selectedTrack, setSelectedTrack] = useState<"all" | "academia" | "industry">("all");
  const [viewMode, setViewMode] = useState<"timeline" | "decision_map">("timeline");
  const [alertsDismissed, setAlertsDismissed] = useState<Record<string, boolean>>({});

  // Filter alerts by track and dismissed state
  const activeAlerts = useMemo(() => {
    if (!data?.alerts) return [];
    return data.alerts.filter((alert) => {
      if (alertsDismissed[alert.id]) return false;
      if (selectedTrack !== "all" && alert.track !== selectedTrack) return false;
      return true;
    });
  }, [data?.alerts, selectedTrack, alertsDismissed]);

  if (data === undefined) {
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
        stats={data.stats}
        selectedTrack={selectedTrack}
        onSelectTrack={setSelectedTrack}
        viewMode={viewMode}
        onSelectViewMode={setViewMode}
      />

      {/* ─── 2. READINESS & BOTTLENECK ALERTS BANNER ──────────────────────── */}
      {activeAlerts.length > 0 && (
        <div className="bg-rose-500/10 border border-rose-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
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
          funnel={data.funnel}
          decisionForks={data.decisionForks}
          selectedTrack={selectedTrack}
        />
      )}
    </div>
  );
}

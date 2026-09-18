"use client";

import React from "react";
import Link from "next/link";
import { 
  Clock, 
  Calendar, 
  Compass, 
  GitFork, 
  AlertTriangle, 
  GraduationCap, 
  Briefcase, 
  Layers, 
  ChevronRight,
  ExternalLink,
  Target
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatDate } from "@/lib/utils";

interface SystemMapHeaderProps {
  stats: {
    nextMilestone: any;
    upcoming30dCount: number;
    pendingDecisionsCount: number;
    alertsCount: number;
    totalTrackedAcademia: number;
    totalTrackedIndustry: number;
  };
  selectedTrack: "all" | "academia" | "industry";
  onSelectTrack: (track: "all" | "academia" | "industry") => void;
  viewMode: "timeline" | "decision_map";
  onSelectViewMode: (mode: "timeline" | "decision_map") => void;
}

export function SystemMapHeader({
  stats,
  selectedTrack,
  onSelectTrack,
  viewMode,
  onSelectViewMode,
}: SystemMapHeaderProps) {
  const next = stats.nextMilestone;

  return (
    <div className="space-y-5">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Next Major Milestone */}
        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between relative overflow-hidden group hover:border-academia/50 transition-colors">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
            <span className="flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5 text-academia" /> Next Major Milestone
            </span>
            {next && (
              <span className={cn(
                "text-[10px] font-bold px-1.5 py-0.5 rounded-full uppercase",
                next.daysLeft <= 3 
                  ? "bg-rose-500/10 text-rose-500 border border-rose-500/20" 
                  : "bg-blue-500/10 text-blue-500 border border-blue-500/20"
              )}>
                {next.daysLeft === 0 ? "Today" : next.daysLeft === 1 ? "Tomorrow" : `In ${next.daysLeft}d`}
              </span>
            )}
          </div>

          {next ? (
            <div>
              <Link href={next.linkUrl} className="block group-hover:text-academia transition-colors">
                <h3 className="font-bold text-base line-clamp-1 text-foreground">
                  {next.title}
                </h3>
                <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                  {next.subtitle}
                </p>
              </Link>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-2.5 pt-2 border-t border-border/40">
                <span>{formatDate(next.date)}</span>
                <Link href={next.linkUrl} className="text-academia hover:underline flex items-center gap-0.5 font-medium">
                  Open <ChevronRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="py-2 text-xs text-muted-foreground italic">
              No upcoming milestones logged yet.
            </div>
          )}
        </div>

        {/* Card 2: Upcoming in 30 Days */}
        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              <Calendar className="w-3.5 h-3.5 text-blue-500" /> Active 30-Day Horizon
            </span>
            <span className="text-[10px] bg-secondary px-1.5 py-0.5 rounded text-muted-foreground">
              Cross-Track
            </span>
          </div>
          <div className="my-1">
            <div className="text-3xl font-bold text-foreground">
              {stats.upcoming30dCount}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Deadlines & tests due this month
            </p>
          </div>
          <div className="text-[11px] text-muted-foreground pt-2 border-t border-border/40 flex justify-between">
            <span>Academia: {stats.totalTrackedAcademia} programs</span>
            <span>Industry: {stats.totalTrackedIndustry} roles</span>
          </div>
        </div>

        {/* Card 3: Active Decisions Pending */}
        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              <GitFork className="w-3.5 h-3.5 text-amber-500" /> Decisions Pending
            </span>
            <span className="text-[10px] bg-amber-500/10 text-amber-500 font-medium px-1.5 py-0.5 rounded border border-amber-500/20">
              In Review
            </span>
          </div>
          <div className="my-1">
            <div className="text-3xl font-bold text-foreground">
              {stats.pendingDecisionsCount}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Applications submitted & interviews active
            </p>
          </div>
          <div className="text-[11px] text-muted-foreground pt-2 border-t border-border/40">
            Awaiting admission or hiring responses
          </div>
        </div>

        {/* Card 4: Action Alerts & Bottlenecks */}
        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className={cn("w-3.5 h-3.5", stats.alertsCount > 0 ? "text-rose-500" : "text-emerald-500")} /> 
              Readiness & Bottlenecks
            </span>
            {stats.alertsCount > 0 ? (
              <span className="text-[10px] bg-rose-500/10 text-rose-500 font-bold px-1.5 py-0.5 rounded-full border border-rose-500/20">
                {stats.alertsCount} Action{stats.alertsCount > 1 ? 's' : ''}
              </span>
            ) : (
              <span className="text-[10px] bg-emerald-500/10 text-emerald-500 font-medium px-1.5 py-0.5 rounded border border-emerald-500/20">
                All Clear
              </span>
            )}
          </div>
          <div className="my-1">
            <div className={cn("text-3xl font-bold", stats.alertsCount > 0 ? "text-rose-500" : "text-emerald-500")}>
              {stats.alertsCount}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {stats.alertsCount > 0 
                ? "Immediate attention items required" 
                : "No pending bottlenecks detected"}
            </p>
          </div>
          <div className="text-[11px] text-muted-foreground pt-2 border-t border-border/40">
            Exam preps, LORs & urgent deadlines
          </div>
        </div>
      </div>

      {/* Control Bar: View Switcher & Track Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        {/* Track Filter Tabs */}
        <div className="flex items-center gap-1.5 bg-secondary/40 p-1 rounded-lg border border-border/50 text-xs w-fit">
          <button
            onClick={() => onSelectTrack("all")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5",
              selectedTrack === "all" 
                ? "bg-card text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Layers className="w-3.5 h-3.5" /> All Tracks
          </button>
          <button
            onClick={() => onSelectTrack("academia")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5",
              selectedTrack === "academia" 
                ? "bg-academia text-white shadow-sm font-semibold" 
                : "text-muted-foreground hover:text-academia"
            )}
          >
            <GraduationCap className="w-3.5 h-3.5" /> Academia Track
          </button>
          <button
            onClick={() => onSelectTrack("industry")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5",
              selectedTrack === "industry" 
                ? "bg-industry text-white shadow-sm font-semibold" 
                : "text-muted-foreground hover:text-industry"
            )}
          >
            <Briefcase className="w-3.5 h-3.5" /> Industry Track
          </button>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1 bg-secondary/50 p-1 rounded-lg border border-border/60 text-xs self-start sm:self-auto">
          <button
            onClick={() => onSelectViewMode("timeline")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5",
              viewMode === "timeline" 
                ? "bg-background text-foreground shadow-sm font-semibold" 
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Compass className="w-3.5 h-3.5 text-academia" /> Upcoming System Map
          </button>
          <button
            onClick={() => onSelectViewMode("decision_map")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-all flex items-center gap-1.5",
              viewMode === "decision_map" 
                ? "bg-background text-foreground shadow-sm font-semibold" 
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <GitFork className="w-3.5 h-3.5 text-blue-500" /> Decision Map & Funnels
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Calendar, Briefcase, GraduationCap, AlertCircle, Clock } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";

export function TodayDashboard() {
  const events = useQuery(api.deadline_events.list);

  if (events === undefined) {
    return <div className="text-sm text-muted-foreground p-4">Loading today's agenda...</div>;
  }

  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center border border-border/50 bg-secondary/10 rounded-md">
        <Clock className="h-8 w-8 text-muted-foreground mb-3 opacity-50" />
        <h3 className="text-sm font-medium text-foreground">You're all caught up!</h3>
        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
          There are no upcoming deadlines or urgent actions required right now.
        </p>
      </div>
    );
  }

  // Helper to color-code urgency
  const getUrgencyColor = (score: number = 0) => {
    if (score >= 80) return "bg-destructive text-destructive-foreground";
    if (score >= 50) return "bg-orange-500/20 text-orange-500";
    return "bg-secondary text-muted-foreground";
  };

  return (
    <div className="flex flex-col gap-3">
      {events.map((event) => {
        const score = event.urgency_score || 0;
        const Icon = event.track === "industry" ? Briefcase : GraduationCap;
        const trackColor = event.track === "industry" ? "text-industry" : "text-academia";

        return (
          <div
            key={event._id}
            className="flex items-center justify-between p-4 bg-card border border-border/50 rounded-md hover:bg-secondary/20 transition-colors group cursor-pointer"
          >
            <div className="flex items-start gap-4">
              <div className="mt-0.5">
                <Icon className={cn("h-5 w-5", trackColor)} />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-medium text-foreground">{event.label}</h4>
                  <span className={cn("text-[10px] font-bold tracking-wider px-1.5 py-0.5 rounded-sm uppercase", getUrgencyColor(score))}>
                    Urgency: {score.toFixed(0)}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDate(event.date)}
                  </span>
                  <span className="capitalize border-l border-border/50 pl-3">
                    {event.linked_entity_type.replace(/_/g, " ")}
                  </span>
                </div>
              </div>
            </div>
            
            <div className="opacity-0 group-hover:opacity-100 transition-opacity">
              <AlertCircle className="h-4 w-4 text-muted-foreground" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

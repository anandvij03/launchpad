"use client";

import React, { useState } from "react";
import Link from "next/link";
import { 
  GitFork, 
  GraduationCap, 
  Briefcase, 
  ExternalLink, 
  ChevronRight, 
  Clock, 
  Calendar,
  CheckCircle2, 
  AlertCircle,
  Building2,
  Award
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn, formatDate, toSafeExternalUrl } from "@/lib/utils";
import { useNow } from "@/lib/hooks";
import { PendingDecisionItem } from "@/convex/systemMap";

interface PendingDecisionsDialogProps {
  open: boolean;
  onClose: () => void;
  items: PendingDecisionItem[];
}

export function PendingDecisionsDialog({
  open,
  onClose,
  items,
}: PendingDecisionsDialogProps) {
  const [filterType, setFilterType] = useState<"all" | "programs" | "scholarships" | "industry">("all");
  const now = useNow();

  const filteredItems = items.filter((item) => {
    if (filterType === "all") return true;
    if (filterType === "programs") return item.type === "program";
    if (filterType === "scholarships") return item.type === "scholarship";
    if (filterType === "industry") return item.type === "job" || item.track === "industry";
    return true;
  });

  const programsCount = items.filter((i) => i.type === "program").length;
  const scholarshipsCount = items.filter((i) => i.type === "scholarship").length;
  const industryCount = items.filter((i) => i.type === "job" || i.track === "industry").length;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Pending Decisions & In-Review Applications"
      description="Active academic programs, funding requests, and job opportunities awaiting committee admission or hiring decisions."
      className="max-w-2xl"
    >
      <div className="space-y-4 pt-1">
        {/* Track / Type Filter Tabs */}
        <div className="flex items-center gap-1.5 bg-secondary/50 p-1 rounded-lg border border-border/50 text-xs w-fit flex-wrap">
          <button
            onClick={() => setFilterType("all")}
            className={cn(
              "px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1.5",
              filterType === "all"
                ? "bg-card text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            All Decisions
            <span className="text-[10px] bg-secondary px-1.5 py-0.2 rounded-full font-bold">
              {items.length}
            </span>
          </button>
          <button
            onClick={() => setFilterType("programs")}
            className={cn(
              "px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1.5",
              filterType === "programs"
                ? "bg-card text-academia shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            Programs
            <span className="text-[10px] bg-secondary px-1.5 py-0.2 rounded-full font-bold">
              {programsCount}
            </span>
          </button>
          <button
            onClick={() => setFilterType("scholarships")}
            className={cn(
              "px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1.5",
              filterType === "scholarships"
                ? "bg-card text-emerald-500 shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Award className="w-3.5 h-3.5 text-emerald-500" />
            Scholarships
            <span className="text-[10px] bg-emerald-500/15 text-emerald-500 px-1.5 py-0.2 rounded-full font-bold">
              {scholarshipsCount}
            </span>
          </button>
          <button
            onClick={() => setFilterType("industry")}
            className={cn(
              "px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1.5",
              filterType === "industry"
                ? "bg-card text-industry shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Briefcase className="w-3.5 h-3.5" />
            Industry
            <span className="text-[10px] bg-secondary px-1.5 py-0.2 rounded-full font-bold">
              {industryCount}
            </span>
          </button>
        </div>

        {/* Decisions List */}
        {filteredItems.length === 0 ? (
          <div className="py-12 text-center rounded-xl border border-dashed border-border/70 p-6 bg-secondary/10">
            <GitFork className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-foreground">No Pending Decisions in this View</h4>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Once you mark academic programs, scholarships, or industry roles as submitted, they will appear here awaiting admission or hiring results.
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
            {filteredItems.map((item) => {
              const daysLeft = item.decisionDate
                ? Math.ceil((item.decisionDate - now) / (1000 * 60 * 60 * 24))
                : null;

              return (
                <div
                  key={item.id}
                  className="bg-card border border-border/70 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-amber-500/40 hover:shadow-xs transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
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
                        <span className="text-[11px] font-semibold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                          {item.statusDisplay}
                        </span>
                        {item.type === "scholarship" && (
                          <>
                            <span className="text-[10px] font-medium text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                              <Award className="w-3 h-3" /> Scholarship
                            </span>
                            {item.amount && (
                              <span className="text-[10px] font-bold text-emerald-500 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                                {item.amount}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      <h4 className="font-bold text-sm text-foreground">
                        {item.title}
                      </h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>

                    {/* Decision countdown or applied badge */}
                    {daysLeft !== null && (
                      <div className="sm:text-right shrink-0">
                        <span className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1",
                          daysLeft <= 7 
                            ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                            : "bg-blue-500/10 text-blue-500 border-blue-500/20"
                        )}>
                          <Clock className="w-3 h-3" />
                          {daysLeft < 0 ? "Result Overdue" : daysLeft === 0 ? "Decision Due Today" : `Decision in ${daysLeft}d`}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Date details & Links */}
                  <div className="pt-2.5 border-t border-border/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-3 text-muted-foreground flex-wrap text-[11px]">
                      {item.appliedAt && (
                        <span>Applied: <strong className="text-foreground">{formatDate(item.appliedAt)}</strong></span>
                      )}
                      {item.decisionDate && (
                        <span>Expected Result: <strong className="text-foreground">{formatDate(item.decisionDate)}</strong></span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 justify-end">
                      {toSafeExternalUrl(item.portalUrl) && (
                        <a
                          href={toSafeExternalUrl(item.portalUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-medium text-muted-foreground hover:text-foreground flex items-center gap-1 bg-secondary/60 hover:bg-secondary px-2.5 py-1 rounded-md transition-colors"
                        >
                          Check Portal <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <Link
                        href={item.linkUrl}
                        onClick={onClose}
                        className="text-[11px] font-semibold text-amber-500 hover:text-amber-400 flex items-center gap-1 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1 rounded-md transition-colors"
                      >
                        View Details <ChevronRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal Footer Controls */}
        <div className="pt-3 border-t border-border/50 flex items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">
            <span>
              <strong>{filteredItems.length}</strong> active application{filteredItems.length === 1 ? "" : "s"} under review
            </span>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <Link href="/status" onClick={onClose}>
                <Button variant="outline" size="sm" className="text-xs h-8">
                  Open Full Status Page <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            )}
            <Button variant="ghost" size="sm" onClick={onClose} className="text-xs">
              Close
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

"use client";

import React, { useState, useMemo } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { 
  Building, 
  Sparkles, 
  Award, 
  ArrowRight, 
  TrendingUp, 
  Target, 
  Briefcase, 
  XCircle, 
  Clock, 
  CheckCircle2, 
  Info,
  Calendar
} from "lucide-react";
import { cn } from "@/lib/utils";

interface FlowNode {
  id: string;
  label: string;
  count: number;
  color: string;
  textColor: string;
  borderColor: string;
  items: any[];
}

export function IndustrySeasonSankey() {
  const apps = useWorkspaceQuery(api.applications.listWithDetails);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Derive Sankey stages and flows from live applications
  const seasonStats = useMemo(() => {
    if (!apps || apps.length === 0) {
      return {
        total: 0,
        preparing: 0,
        submitted: 0,
        oa: 0,
        interviews: 0,
        offers: 0,
        rejected: 0,
        ghosted: 0,
        withdrawn: 0,
        rates: {
          submittedPct: 0,
          oaPct: 0,
          interviewPct: 0,
          offerPct: 0,
        },
        nodes: {},
      };
    }

    const total = apps.length;
    
    // Stage 1: Preparing
    const preparingApps = apps.filter((a) => 
      ["preparing_materials", "identified", "researching"].includes(a.status)
    );
    const preparing = preparingApps.length;

    // Stage 2: Submitted / In Play
    const submittedApps = apps.filter((a) => 
      !["preparing_materials", "identified", "researching"].includes(a.status)
    );
    const submitted = submittedApps.length;

    // Stage 3: Reached OA or Screening
    const oaApps = apps.filter((a) => 
      Boolean(a.oa_date) || 
      ["oa_or_initial_chat", "interview_or_proposal", "interview_scheduled", "interview_complete", "offer", "offer_or_accepted"].includes(a.status)
    );
    const oa = oaApps.length;
    const directDropApps = submittedApps.filter((a) => !oaApps.includes(a));

    // Stage 4: Reached Interview
    const interviewApps = apps.filter((a) => 
      (a.interview_dates && a.interview_dates.length > 0) ||
      ["interview_or_proposal", "interview_scheduled", "interview_complete", "offer", "offer_or_accepted"].includes(a.status)
    );
    const interviews = interviewApps.length;
    const droppedPostOaApps = oaApps.filter((a) => !interviewApps.includes(a) && ["rejected", "ghosted", "withdrawn", "declined", "refused", "not_proceeded"].includes(a.status));

    // Stage 5: Branched Outcomes
    const offerApps = apps.filter((a) => 
      ["offer", "offer_or_accepted"].includes(a.status) || a.outcome === "offer_or_accepted"
    );
    const offers = offerApps.length;

    const rejectedApps = apps.filter((a) => a.status === "rejected" || a.outcome === "rejected");
    const rejected = rejectedApps.length;

    const ghostedApps = apps.filter((a) => a.status === "ghosted" || a.outcome === "ghosted");
    const ghosted = ghostedApps.length;

    const withdrawnApps = apps.filter((a) => 
      ["withdrawn", "declined", "refused", "not_proceeded"].includes(a.status) || 
      ["withdrawn", "declined", "refused", "not_proceeded"].includes(a.outcome as any)
    );
    const withdrawn = withdrawnApps.length;

    // Conversion Rates
    const submittedPct = total > 0 ? Math.round((submitted / total) * 100) : 0;
    const oaPct = submitted > 0 ? Math.round((oa / submitted) * 100) : 0;
    const interviewPct = oa > 0 ? Math.round((interviews / oa) * 100) : (submitted > 0 ? Math.round((interviews / submitted) * 100) : 0);
    const offerPct = interviews > 0 ? Math.round((offers / interviews) * 100) : (submitted > 0 ? Math.round((offers / submitted) * 100) : 0);

    const nodes: Record<string, FlowNode> = {
      sourced: {
        id: "sourced",
        label: "Sourced Opportunities",
        count: total,
        color: "from-blue-500/20 to-blue-600/20",
        textColor: "text-blue-500 dark:text-blue-400",
        borderColor: "border-blue-500/30",
        items: apps,
      },
      preparing: {
        id: "preparing",
        label: "Preparing Materials",
        count: preparing,
        color: "from-amber-500/15 to-amber-600/15",
        textColor: "text-amber-500 dark:text-amber-400",
        borderColor: "border-amber-500/30",
        items: preparingApps,
      },
      submitted: {
        id: "submitted",
        label: "Applications Submitted",
        count: submitted,
        color: "from-indigo-500/20 to-indigo-600/20",
        textColor: "text-indigo-500 dark:text-indigo-400",
        borderColor: "border-indigo-500/30",
        items: submittedApps,
      },
      oa: {
        id: "oa",
        label: "OAs & Initial Chats",
        count: oa,
        color: "from-cyan-500/20 to-cyan-600/20",
        textColor: "text-cyan-500 dark:text-cyan-400",
        borderColor: "border-cyan-500/30",
        items: oaApps,
      },
      interviews: {
        id: "interviews",
        label: "Interviews & Technicals",
        count: interviews,
        color: "from-purple-500/20 to-purple-600/20",
        textColor: "text-purple-500 dark:text-purple-400",
        borderColor: "border-purple-500/30",
        items: interviewApps,
      },
      offers: {
        id: "offers",
        label: "Offers Extended & Accepted",
        count: offers,
        color: "from-emerald-500/25 to-emerald-600/25",
        textColor: "text-emerald-500 dark:text-emerald-400",
        borderColor: "border-emerald-500/40",
        items: offerApps,
      },
      rejected: {
        id: "rejected",
        label: "Not Selected / Rejected",
        count: rejected,
        color: "from-rose-500/20 to-rose-600/20",
        textColor: "text-rose-500 dark:text-rose-400",
        borderColor: "border-rose-500/30",
        items: rejectedApps,
      },
      ghosted: {
        id: "ghosted",
        label: "Ghosted / No Reply",
        count: ghosted,
        color: "from-zinc-500/15 to-zinc-600/15",
        textColor: "text-muted-foreground",
        borderColor: "border-border/60",
        items: ghostedApps,
      },
      withdrawn: {
        id: "withdrawn",
        label: "Declined / Not Proceeded / Withdrawn",
        count: withdrawn,
        color: "from-amber-500/15 to-zinc-500/15",
        textColor: "text-muted-foreground",
        borderColor: "border-border/60",
        items: withdrawnApps,
      },
    };

    return {
      total,
      preparing,
      submitted,
      oa,
      interviews,
      offers,
      rejected,
      ghosted,
      withdrawn,
      rates: {
        submittedPct,
        oaPct,
        interviewPct,
        offerPct,
      },
      nodes,
    };
  }, [apps]);

  if (!apps) {
    return (
      <div className="h-72 flex items-center justify-center text-sm text-muted-foreground">
        Loading Season Analytics...
      </div>
    );
  }

  const selectedNode = selectedNodeId && seasonStats.nodes[selectedNodeId] 
    ? seasonStats.nodes[selectedNodeId] 
    : null;

  return (
    <div className="space-y-6">
      {/* ─── 1. KEY SEASON CONVERSION METRICS ───────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-card border border-border/70 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Ingested</span>
            <Target className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="my-1.5">
            <div className="text-2xl font-bold text-foreground">{seasonStats.total}</div>
            <p className="text-[11px] text-muted-foreground">Total opportunities</p>
          </div>
          <span className="text-[10px] text-blue-500 font-semibold bg-blue-500/10 px-1.5 py-0.5 rounded w-fit">
            Season Pool
          </span>
        </div>

        <div className="bg-card border border-border/70 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Applied & Sent</span>
            <Briefcase className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="my-1.5">
            <div className="text-2xl font-bold text-indigo-500">{seasonStats.submitted}</div>
            <p className="text-[11px] text-muted-foreground">{seasonStats.rates.submittedPct}% of total leads</p>
          </div>
          <span className="text-[10px] text-indigo-500 font-semibold bg-indigo-500/10 px-1.5 py-0.5 rounded w-fit">
            Active in Play
          </span>
        </div>

        <div className="bg-card border border-border/70 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Assessment Rate</span>
            <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
          </div>
          <div className="my-1.5">
            <div className="text-2xl font-bold text-cyan-500">{seasonStats.rates.oaPct}%</div>
            <p className="text-[11px] text-muted-foreground">{seasonStats.oa} received OAs</p>
          </div>
          <span className="text-[10px] text-cyan-500 font-semibold bg-cyan-500/10 px-1.5 py-0.5 rounded w-fit">
            OA / Screening
          </span>
        </div>

        <div className="bg-card border border-border/70 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Interview Rate</span>
            <TrendingUp className="w-3.5 h-3.5 text-purple-500" />
          </div>
          <div className="my-1.5">
            <div className="text-2xl font-bold text-purple-500">{seasonStats.rates.interviewPct}%</div>
            <p className="text-[11px] text-muted-foreground">{seasonStats.interviews} interviews held</p>
          </div>
          <span className="text-[10px] text-purple-500 font-semibold bg-purple-500/10 px-1.5 py-0.5 rounded w-fit">
            Passed Screening
          </span>
        </div>

        <div className="bg-card border border-border/70 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Offer Yield</span>
            <Award className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="my-1.5">
            <div className="text-2xl font-bold text-emerald-500">{seasonStats.rates.offerPct}%</div>
            <p className="text-[11px] text-muted-foreground">From interview round</p>
          </div>
          <span className="text-[10px] text-emerald-500 font-semibold bg-emerald-500/10 px-1.5 py-0.5 rounded w-fit">
            Conversion
          </span>
        </div>

        <div className="bg-card border border-emerald-500/30 bg-emerald-500/5 rounded-xl p-3.5 flex flex-col justify-between shadow-2xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Offers Secured</span>
            <Award className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="my-1.5">
            <div className="text-3xl font-extrabold text-emerald-500">{seasonStats.offers}</div>
            <p className="text-[11px] text-muted-foreground">Final job offers</p>
          </div>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-500/20 px-1.5 py-0.5 rounded w-fit">
            🎉 Decision Ready
          </span>
        </div>
      </div>

      {/* ─── 2. SANKEY RECRUITMENT FLOW DIAGRAM ─────────────────────────────── */}
      <div className="bg-card border border-border/70 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/50">
          <div>
            <h3 className="font-bold text-base text-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              Recruitment Season Sankey Flow Diagram
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Click on any stage node to inspect all associated company applications & branched outcomes
            </p>
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-1.5 bg-secondary/60 px-2.5 py-1 rounded-md">
            <Info className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Branched outcomes are retained permanently for tracking</span>
          </div>
        </div>

        {seasonStats.total === 0 ? (
          <div className="py-16 text-center rounded-xl border border-dashed border-border/70 p-6 bg-secondary/10">
            <Briefcase className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-foreground">No Season Opportunities Ingested Yet</h4>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Add internship leads from job postings, career portals, or recruiter cold emails to visualize your recruitment season Sankey flow.
            </p>
          </div>
        ) : (
          <div className="space-y-6 pt-2">
            {/* Visual Sankey Flow Grid */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 relative">
              {/* STAGE 1: INGESTION */}
              <div className="flex flex-col gap-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span>1. Ingestion</span>
                  <span className="text-xs font-semibold text-foreground">{seasonStats.total}</span>
                </div>

                <div 
                  onClick={() => setSelectedNodeId(selectedNodeId === "sourced" ? null : "sourced")}
                  className={cn(
                    "bg-gradient-to-br from-blue-500/10 via-card to-background border rounded-xl p-3.5 cursor-pointer transition-all hover:scale-[1.02]",
                    selectedNodeId === "sourced" ? "ring-2 ring-blue-500 border-blue-500" : "border-blue-500/30 hover:border-blue-500/60"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">All Sourced Leads</span>
                    <span className="text-sm font-extrabold text-blue-500">{seasonStats.total}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Total leads discovered</p>
                  <div className="mt-2.5 pt-2 border-t border-border/40 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>Target Pool</span>
                    <ArrowRight className="w-3 h-3 text-blue-500" />
                  </div>
                </div>
              </div>

              {/* STAGE 2: APPLICATION STATUS */}
              <div className="flex flex-col gap-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span>2. Submission</span>
                  <span className="text-xs font-semibold text-foreground">{seasonStats.submitted} sent</span>
                </div>

                <div 
                  onClick={() => setSelectedNodeId(selectedNodeId === "submitted" ? null : "submitted")}
                  className={cn(
                    "bg-gradient-to-br from-indigo-500/10 via-card to-background border rounded-xl p-3 cursor-pointer transition-all hover:scale-[1.02]",
                    selectedNodeId === "submitted" ? "ring-2 ring-indigo-500 border-indigo-500" : "border-indigo-500/30 hover:border-indigo-500/60"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">Applications Sent</span>
                    <span className="text-sm font-extrabold text-indigo-500">{seasonStats.submitted}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Resumes & forms submitted</p>
                </div>

                <div 
                  onClick={() => setSelectedNodeId(selectedNodeId === "preparing" ? null : "preparing")}
                  className={cn(
                    "bg-card/90 border rounded-xl p-2.5 cursor-pointer transition-all hover:scale-[1.02]",
                    selectedNodeId === "preparing" ? "ring-2 ring-amber-500 border-amber-500" : "border-border/70 hover:border-amber-500/40"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">Preparing Materials</span>
                    <span className="text-xs font-bold text-amber-500">{seasonStats.preparing}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">In draft preparation</p>
                </div>
              </div>

              {/* STAGE 3: OA / INITIAL SCREENING */}
              <div className="flex flex-col gap-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span>3. Assessments</span>
                  <span className="text-xs font-semibold text-foreground">{seasonStats.oa} OAs</span>
                </div>

                <div 
                  onClick={() => setSelectedNodeId(selectedNodeId === "oa" ? null : "oa")}
                  className={cn(
                    "bg-gradient-to-br from-cyan-500/10 via-card to-background border rounded-xl p-3.5 cursor-pointer transition-all hover:scale-[1.02]",
                    selectedNodeId === "oa" ? "ring-2 ring-cyan-500 border-cyan-500" : "border-cyan-500/30 hover:border-cyan-500/60"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">OAs & Screenings</span>
                    <span className="text-sm font-extrabold text-cyan-500">{seasonStats.oa}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Coding tests & HR chats</p>
                  <div className="mt-2.5 pt-2 border-t border-border/40 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{seasonStats.rates.oaPct}% OA Yield</span>
                    <ArrowRight className="w-3 h-3 text-cyan-500" />
                  </div>
                </div>
              </div>

              {/* STAGE 4: INTERVIEWS */}
              <div className="flex flex-col gap-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span>4. Interviews</span>
                  <span className="text-xs font-semibold text-foreground">{seasonStats.interviews}</span>
                </div>

                <div 
                  onClick={() => setSelectedNodeId(selectedNodeId === "interviews" ? null : "interviews")}
                  className={cn(
                    "bg-gradient-to-br from-purple-500/10 via-card to-background border rounded-xl p-3.5 cursor-pointer transition-all hover:scale-[1.02]",
                    selectedNodeId === "interviews" ? "ring-2 ring-purple-500 border-purple-500" : "border-purple-500/30 hover:border-purple-500/60"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">Technical & HM Rounds</span>
                    <span className="text-sm font-extrabold text-purple-500">{seasonStats.interviews}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Live video & onsite rounds</p>
                  <div className="mt-2.5 pt-2 border-t border-border/40 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{seasonStats.rates.interviewPct}% Conversion</span>
                    <ArrowRight className="w-3 h-3 text-purple-500" />
                  </div>
                </div>
              </div>

              {/* STAGE 5: BRANCHED OUTCOMES */}
              <div className="flex flex-col gap-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span>5. Outcomes</span>
                  <span className="text-xs font-semibold text-emerald-500">{seasonStats.offers} Offers</span>
                </div>

                {/* Branch 5A: Successful Offers */}
                <div 
                  onClick={() => setSelectedNodeId(selectedNodeId === "offers" ? null : "offers")}
                  className={cn(
                    "bg-gradient-to-br from-emerald-500/15 via-card to-background border rounded-xl p-3 cursor-pointer transition-all hover:scale-[1.02]",
                    selectedNodeId === "offers" ? "ring-2 ring-emerald-500 border-emerald-500" : "border-emerald-500/40 hover:border-emerald-500/70"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-emerald-500" /> Offers Extended
                    </span>
                    <span className="text-sm font-extrabold text-emerald-500">{seasonStats.offers}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Successful offers / signed</p>
                </div>

                {/* Branch 5B: Rejected */}
                <div 
                  onClick={() => setSelectedNodeId(selectedNodeId === "rejected" ? null : "rejected")}
                  className={cn(
                    "bg-card/90 border rounded-xl p-2.5 cursor-pointer transition-all hover:scale-[1.02]",
                    selectedNodeId === "rejected" ? "ring-2 ring-rose-500 border-rose-500" : "border-border/70 hover:border-rose-500/40"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                      <XCircle className="w-3 h-3 text-rose-500" /> Rejected
                    </span>
                    <span className="text-xs font-bold text-rose-500">{seasonStats.rejected}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Post-interview or screen</p>
                </div>

                {/* Branch 5C: Ghosted */}
                <div 
                  onClick={() => setSelectedNodeId(selectedNodeId === "ghosted" ? null : "ghosted")}
                  className={cn(
                    "bg-card/90 border rounded-xl p-2 cursor-pointer transition-all hover:scale-[1.02]",
                    selectedNodeId === "ghosted" ? "ring-2 ring-zinc-500 border-zinc-500" : "border-border/60 hover:border-zinc-500/40"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3 text-muted-foreground" /> No Reply / Ghosted
                    </span>
                    <span className="text-xs font-bold text-muted-foreground">{seasonStats.ghosted}</span>
                  </div>
                </div>

                {/* Branch 5D: Withdrawn */}
                {seasonStats.withdrawn > 0 && (
                  <div 
                    onClick={() => setSelectedNodeId(selectedNodeId === "withdrawn" ? null : "withdrawn")}
                    className={cn(
                      "bg-card/90 border rounded-xl p-2 cursor-pointer transition-all hover:scale-[1.02]",
                      selectedNodeId === "withdrawn" ? "ring-2 ring-zinc-500 border-zinc-500" : "border-border/60 hover:border-zinc-500/40"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-muted-foreground">Declined / Not Proceeded / W/D</span>
                      <span className="text-xs font-bold text-muted-foreground">{seasonStats.withdrawn}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ─── 3. INTERACTIVE NODE INSPECTOR (Details of selected stage) ─────── */}
            {selectedNode && (
              <div className="mt-4 pt-4 border-t border-border/50 animate-in fade-in duration-200">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <h4 className={cn("text-sm font-bold", selectedNode.textColor)}>
                      {selectedNode.label}
                    </h4>
                    <span className="text-xs bg-secondary px-2 py-0.5 rounded-full font-bold text-foreground">
                      {selectedNode.items.length} Opportunit{selectedNode.items.length === 1 ? 'y' : 'ies'}
                    </span>
                  </div>
                  <button 
                    onClick={() => setSelectedNodeId(null)}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Close Filter ✕
                  </button>
                </div>

                {selectedNode.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic py-3">
                    No applications currently in this stage.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                    {selectedNode.items.map((app) => (
                      <div
                        key={app._id}
                        className="bg-secondary/30 border border-border/70 rounded-lg p-2.5 flex flex-col justify-between hover:border-primary/40 transition-colors"
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-bold text-foreground truncate max-w-[160px]">
                              {app.organization?.name || "Company"}
                            </span>
                            <span className="text-[10px] font-semibold text-muted-foreground uppercase px-1.5 py-0.2 rounded bg-secondary">
                              {app.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-1">
                            {app.opportunity?.title || "Role"}
                          </p>
                        </div>
                        {app.oa_date && (
                          <div className="mt-2 text-[10px] text-amber-500 font-medium">
                            OA: {new Date(app.oa_date).toLocaleDateString()}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

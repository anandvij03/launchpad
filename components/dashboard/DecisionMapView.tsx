"use client";

import React from "react";
import Link from "next/link";
import { 
  GitFork, 
  GraduationCap, 
  Briefcase, 
  ChevronRight, 
  CheckCircle2, 
  Clock, 
  ArrowRight, 
  Award, 
  Layers, 
  ExternalLink,
  Target,
  Sparkles,
  ClipboardList,
  FileCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatDate, toSafeExternalUrl } from "@/lib/utils";
import { PendingDecisionItem } from "@/convex/systemMap";

interface DecisionMapViewProps {
  funnel: {
    academia: {
      total: number;
      byTier: { reach: number; match: number; safety: number };
      byStatus: {
        shortlisted: number;
        prepAndChecklist: number;
        submitted: number;
        decisionReceived: number;
      };
    };
    scholarships?: {
      total: number;
      byStatus: {
        exploring: number;
        applied: number;
        awarded: number;
        rejected: number;
      };
    };
    industry: {
      total: number;
      byStatus: {
        draft: number;
        active: number;
        interviews: number;
        offers: number;
      };
    };
  };
  decisionForks: {
    hasForks: boolean;
    admittedProgramsCount: number;
    offersCount: number;
    awardedScholarshipsCount?: number;
    items: Array<{
      id: string;
      type: string;
      title: string;
      subtitle: string;
      linkUrl: string;
    }>;
  };
  pendingDecisions?: PendingDecisionItem[];
  selectedTrack: "all" | "academia" | "industry";
}

export function DecisionMapView({
  funnel,
  decisionForks,
  pendingDecisions = [],
  selectedTrack,
}: DecisionMapViewProps) {
  const showAcademia = selectedTrack === "all" || selectedTrack === "academia";
  const showIndustry = selectedTrack === "all" || selectedTrack === "industry";

  const { academia, industry, scholarships } = funnel;

  const filteredPendingDecisions = pendingDecisions.filter(
    (item) => selectedTrack === "all" || item.track === selectedTrack || (selectedTrack === "academia" && item.type === "scholarship")
  );

  return (
    <div id="decision-map" className="space-y-8 scroll-mt-20">
      {/* ─── SECTION 1: ACTIVE DECISION FORKS (if any exist) ─────────────────── */}
      <div className={cn(
        "rounded-2xl border p-5 sm:p-6 transition-all",
        decisionForks.hasForks 
          ? "bg-gradient-to-br from-amber-500/10 via-card to-background border-amber-500/40 shadow-sm" 
          : "bg-card border-border/60"
      )}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
          <div className="flex items-center gap-2.5">
            <div className={cn(
              "p-2 rounded-xl",
              decisionForks.hasForks 
                ? "bg-amber-500/20 text-amber-500 border border-amber-500/30" 
                : "bg-secondary text-muted-foreground border border-border"
            )}>
              <GitFork className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-foreground">
                  Active Decision Forks & Offers
                </h3>
                {decisionForks.hasForks && (
                  <span className="bg-amber-500/15 text-amber-500 border border-amber-500/30 text-[11px] font-bold px-2 py-0.5 rounded-full">
                    {decisionForks.items.length} Decision Point{decisionForks.items.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Programs with admissions granted and companies extending offers awaiting your acceptance decision
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs flex-wrap">
            <span className="text-muted-foreground">
              Admits: <strong className="text-foreground">{decisionForks.admittedProgramsCount}</strong>
            </span>
            <span className="text-border">|</span>
            <span className="text-muted-foreground">
              Offers: <strong className="text-foreground">{decisionForks.offersCount}</strong>
            </span>
            {(decisionForks.awardedScholarshipsCount ?? 0) > 0 && (
              <>
                <span className="text-border">|</span>
                <span className="text-muted-foreground">
                  Scholarships: <strong className="text-emerald-500">{decisionForks.awardedScholarshipsCount}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        {decisionForks.hasForks ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 mt-5">
            {decisionForks.items.map((item) => (
              <div
                key={item.id}
                className="bg-card/90 border border-amber-500/30 hover:border-amber-500/60 rounded-xl p-4 flex flex-col justify-between shadow-xs transition-all group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border",
                        item.type === "academia_admit"
                          ? "bg-academia/10 text-academia border-academia/20"
                          : item.type === "scholarship_award"
                          ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                          : "bg-industry/10 text-industry border-industry/20"
                      )}
                    >
                      {item.type === "academia_admit" 
                        ? "Academia Admit" 
                        : item.type === "scholarship_award"
                        ? "Scholarship Award"
                        : "Job Offer"}
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                      Decision Ready
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-foreground group-hover:text-amber-500 transition-colors line-clamp-1">
                    {item.title}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                    {item.subtitle}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-border/40 flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">Action required</span>
                  <Link
                    href={item.linkUrl}
                    className="text-xs font-semibold text-amber-500 hover:text-amber-400 flex items-center gap-0.5"
                  >
                    Evaluate <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-6 text-center flex flex-col items-center justify-center">
            <Sparkles className="w-8 h-8 text-muted-foreground/40 mb-2" />
            <p className="text-xs text-muted-foreground max-w-md">
              No final offers or released admissions awaiting acceptance right now. As admissions committees release results, they will appear here for side-by-side comparison.
            </p>
          </div>
        )}
      </div>

      {/* ─── SECTION 2: APPLICATIONS AWAITING DECISION (IN REVIEW) ─────────────── */}
      {filteredPendingDecisions.length > 0 && (
        <div className="bg-card border border-border/70 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/50">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-base text-foreground">
                    Applications Awaiting Decision & In Review
                  </h3>
                  <span className="bg-amber-500/15 text-amber-500 border border-amber-500/30 text-[11px] font-bold px-2 py-0.5 rounded-full">
                    {filteredPendingDecisions.length} Active
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Submitted applications undergoing committee evaluation, admissions review, or interview processes
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
            {filteredPendingDecisions.map((item) => (
              <div
                key={item.id}
                className="bg-secondary/20 border border-border/70 hover:border-amber-500/50 rounded-xl p-4 flex flex-col justify-between shadow-xs transition-all group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border",
                        item.track === "academia"
                          ? "bg-academia/10 text-academia border-academia/20"
                          : "bg-industry/10 text-industry border-industry/20"
                      )}
                    >
                      {item.track}
                    </span>
                    <span className="text-[10px] font-semibold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded">
                      {item.statusDisplay}
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-foreground group-hover:text-amber-500 transition-colors line-clamp-1">
                    {item.title}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                    {item.subtitle}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-border/40 space-y-2">
                  <div className="text-[11px] text-muted-foreground flex justify-between">
                    {item.appliedAt ? (
                      <span>Applied: {formatDate(item.appliedAt)}</span>
                    ) : (
                      <span>Status: In Review</span>
                    )}
                    {item.decisionDate && (
                      <span className="font-medium text-foreground">
                        Result: {formatDate(item.decisionDate)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    {toSafeExternalUrl(item.portalUrl) ? (
                      <a
                        href={toSafeExternalUrl(item.portalUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground flex items-center gap-1 bg-secondary/50 hover:bg-secondary px-2 py-0.5 rounded transition-colors"
                      >
                        Portal <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : <div />}
                    <Link
                      href={item.linkUrl}
                      className="text-xs font-semibold text-amber-500 hover:text-amber-400 flex items-center gap-0.5"
                    >
                      View Details <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── SECTION 2: ACADEMIA PIPELINE FUNNEL ─────────────────────────────── */}
      {showAcademia && (
        <div className="bg-card border border-border/60 rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-academia/10 text-academia border border-academia/20">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-base text-foreground">
                    Academia Application Stage Funnel
                  </h3>
                  <span className="bg-academia/10 text-academia text-[11px] font-bold px-2 py-0.5 rounded-full border border-academia/20">
                    {academia.total} Tracked Programs
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Visual stage distribution from initial shortlisting to admissions decisions
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Link href="/academia/shortlist">
                <Button variant="outline" size="sm" className="h-8 text-xs">
                  Shortlist
                </Button>
              </Link>
              <Link href="/academia/tests">
                <Button variant="outline" size="sm" className="h-8 text-xs">
                  Tests & Exams
                </Button>
              </Link>
              <Link href="/academia">
                <Button variant="outline" size="sm" className="h-8 text-xs">
                  Full Pipeline <ChevronRight className="w-3 h-3 ml-1" />
                </Button>
              </Link>
            </div>
          </div>

          {/* Tier Distribution Bar (Reach / Match / Safety) */}
          <div className="space-y-2 bg-secondary/20 p-4 rounded-xl border border-border/40">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-academia" /> Portfolio Tier Balance
              </span>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="text-rose-500 font-medium">Reach: {academia.byTier.reach}</span>
                <span className="text-amber-500 font-medium">Match: {academia.byTier.match}</span>
                <span className="text-emerald-500 font-medium">Safety: {academia.byTier.safety}</span>
              </div>
            </div>

            {/* Proportion Bar */}
            {academia.total > 0 ? (
              <div className="w-full h-3 bg-secondary rounded-full overflow-hidden flex gap-0.5">
                <div 
                  style={{ width: `${(academia.byTier.reach / academia.total) * 100}%` }}
                  className="bg-rose-500 h-full transition-all" 
                  title={`Reach: ${academia.byTier.reach}`} 
                />
                <div 
                  style={{ width: `${(academia.byTier.match / academia.total) * 100}%` }}
                  className="bg-amber-500 h-full transition-all" 
                  title={`Match: ${academia.byTier.match}`} 
                />
                <div 
                  style={{ width: `${(academia.byTier.safety / academia.total) * 100}%` }}
                  className="bg-emerald-500 h-full transition-all" 
                  title={`Safety: ${academia.byTier.safety}`} 
                />
              </div>
            ) : (
              <div className="w-full h-2 bg-secondary rounded-full" />
            )}
          </div>

          {/* Funnel Flow Stages */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Stage 1: Shortlisted */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 1: Exploration</span>
                  <ClipboardList className="w-3.5 h-3.5" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Shortlist & Discovery</h4>
                <div className="text-3xl font-extrabold text-foreground my-2">
                  {academia.byStatus.shortlisted}
                </div>
                <p className="text-xs text-muted-foreground">
                  Programs being evaluated for fit and eligibility
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Next: Prep requirements</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>

            {/* Stage 2: Prep & Checklist */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 2: Preparation</span>
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Tests, SOPs & LORs</h4>
                <div className="text-3xl font-extrabold text-amber-500 my-2">
                  {academia.byStatus.prepAndChecklist}
                </div>
                <p className="text-xs text-muted-foreground">
                  Active requirement gathering, drafting & recommender tracking
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Next: Submit portal</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>

            {/* Stage 3: Submitted */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 3: Awaiting Decision</span>
                  <FileCheck className="w-3.5 h-3.5 text-blue-500" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Submitted & In Review</h4>
                <div className="text-3xl font-extrabold text-blue-500 my-2">
                  {academia.byStatus.submitted}
                </div>
                <p className="text-xs text-muted-foreground">
                  Applications formally submitted and under committee review
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Next: Admissions release</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>

            {/* Stage 4: Decision Received */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 4: Outcome</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Decisions Released</h4>
                <div className="text-3xl font-extrabold text-emerald-500 my-2">
                  {academia.byStatus.decisionReceived}
                </div>
                <p className="text-xs text-muted-foreground">
                  Final admission decisions declared by universities
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Final Decision Fork</span>
                <Award className="w-3 h-3 text-emerald-500" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── SECTION 3: SCHOLARSHIPS & FINANCIAL AID FUNNEL ──────────────────── */}
      {showAcademia && scholarships && (
        <div className="bg-card border border-border/60 rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-base text-foreground">
                    Scholarships & Financial Aid Funnel
                  </h3>
                  <span className="bg-emerald-500/10 text-emerald-500 text-[11px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/20">
                    {scholarships.total} Tracked Scholarships
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Visual stage progression from grant discovery and eligibility to secured funding
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link href="/academia/scholarships">
                <Button variant="outline" size="sm" className="h-8 text-xs">
                  Manage Scholarships <ChevronRight className="w-3 h-3 ml-1" />
                </Button>
              </Link>
            </div>
          </div>

          {/* Scholarships Funnel Flow Stages */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Stage 1: Exploring */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 1: Exploration</span>
                  <ClipboardList className="w-3.5 h-3.5" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Shortlist & Eligible</h4>
                <div className="text-3xl font-extrabold text-foreground my-2">
                  {scholarships.byStatus.exploring}
                </div>
                <p className="text-xs text-muted-foreground">
                  Scholarships identified with criteria and requirements verified
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Next: Submit proposal</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>

            {/* Stage 2: Applied & In Review */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 2: Under Review</span>
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Applied & Awaiting</h4>
                <div className="text-3xl font-extrabold text-amber-500 my-2">
                  {scholarships.byStatus.applied}
                </div>
                <p className="text-xs text-muted-foreground">
                  Applications submitted and undergoing sponsor committee review
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Next: Grant declaration</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>

            {/* Stage 3: Awarded / Secured */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 3: Secured</span>
                  <Award className="w-3.5 h-3.5 text-emerald-500" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Awarded & Active</h4>
                <div className="text-3xl font-extrabold text-emerald-500 my-2">
                  {scholarships.byStatus.awarded}
                </div>
                <p className="text-xs text-muted-foreground">
                  Tuition waivers, stipends, and grants officially confirmed
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Decision Fork Active</span>
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
              </div>
            </div>

            {/* Stage 4: Closed / Not Awarded */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 4: Closed</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Cycle Completed</h4>
                <div className="text-3xl font-extrabold text-muted-foreground my-2">
                  {scholarships.byStatus.rejected}
                </div>
                <p className="text-xs text-muted-foreground">
                  Funding rounds concluded or not awarded for this term
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Archived</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── SECTION 4: INDUSTRY PIPELINE FUNNEL ─────────────────────────────── */}
      {showIndustry && (
        <div className="bg-card border border-border/60 rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-industry/10 text-industry border border-industry/20">
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-base text-foreground">
                    Industry & 8th Sem Stage Funnel
                  </h3>
                  <span className="bg-industry/10 text-industry text-[11px] font-bold px-2 py-0.5 rounded-full border border-industry/20">
                    {industry.total} Tracked Opportunities
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Visual recruitment funnel from discovery to job offers
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link href="/8thsemapplications/shortlist">
                <Button variant="outline" size="sm" className="h-8 text-xs">
                  Shortlist
                </Button>
              </Link>
              <Link href="/8thsemapplications">
                <Button variant="outline" size="sm" className="h-8 text-xs">
                  8th Sem Pipeline <ChevronRight className="w-3 h-3 ml-1" />
                </Button>
              </Link>
            </div>
          </div>

          {/* Industry Funnel Flow Stages */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Stage 1: Radar / Draft */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 1: Lead Radar</span>
                  <Target className="w-3.5 h-3.5" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Draft Opportunities</h4>
                <div className="text-3xl font-extrabold text-foreground my-2">
                  {industry.byStatus.draft}
                </div>
                <p className="text-xs text-muted-foreground">
                  Saved job postings and company leads being researched
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Next: Activate application</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>

            {/* Stage 2: Active / Applied */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 2: In-Play</span>
                  <Clock className="w-3.5 h-3.5 text-blue-500" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Active Roles</h4>
                <div className="text-3xl font-extrabold text-blue-500 my-2">
                  {industry.byStatus.active}
                </div>
                <p className="text-xs text-muted-foreground">
                  Active job openings with resumes tailored & submitted
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Next: OA & Interviews</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>

            {/* Stage 3: Interviews & OAs */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 3: Screening</span>
                  <Layers className="w-3.5 h-3.5 text-indigo-500" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Interviews & OAs</h4>
                <div className="text-3xl font-extrabold text-indigo-500 my-2">
                  {industry.byStatus.interviews}
                </div>
                <p className="text-xs text-muted-foreground">
                  Technical assessments, behavioral rounds & team discussions
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Next: Offer negotiation</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </div>
            </div>

            {/* Stage 4: Offers */}
            <div className="bg-secondary/30 border border-border/60 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-medium">Stage 4: Offer Stage</span>
                  <Award className="w-3.5 h-3.5 text-emerald-500" />
                </div>
                <h4 className="font-bold text-sm text-foreground">Offers Extended</h4>
                <div className="text-3xl font-extrabold text-emerald-500 my-2">
                  {industry.byStatus.offers}
                </div>
                <p className="text-xs text-muted-foreground">
                  Formal offers or accepted positions
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Final Decision Fork</span>
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

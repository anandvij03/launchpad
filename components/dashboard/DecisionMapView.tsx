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
import { cn } from "@/lib/utils";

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
    items: Array<{
      id: string;
      type: string;
      title: string;
      subtitle: string;
      linkUrl: string;
    }>;
  };
  selectedTrack: "all" | "academia" | "industry";
}

export function DecisionMapView({
  funnel,
  decisionForks,
  selectedTrack,
}: DecisionMapViewProps) {
  const showAcademia = selectedTrack === "all" || selectedTrack === "academia";
  const showIndustry = selectedTrack === "all" || selectedTrack === "industry";

  const { academia, industry } = funnel;

  return (
    <div className="space-y-8">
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

          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">
              Admits: <strong className="text-foreground">{decisionForks.admittedProgramsCount}</strong>
            </span>
            <span className="text-border">|</span>
            <span className="text-muted-foreground">
              Offers: <strong className="text-foreground">{decisionForks.offersCount}</strong>
            </span>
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
                          : "bg-industry/10 text-industry border-industry/20"
                      )}
                    >
                      {item.type === "academia_admit" ? "Academia Admit" : "Job Offer"}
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
          <div className="py-8 text-center flex flex-col items-center justify-center">
            <Sparkles className="w-8 h-8 text-muted-foreground/40 mb-2" />
            <p className="text-xs text-muted-foreground max-w-md">
              No final decisions or offers awaiting acceptance right now. As your applications progress through review and admissions are released, they will be surfaced here for comparison.
            </p>
          </div>
        )}
      </div>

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

      {/* ─── SECTION 3: INDUSTRY PIPELINE FUNNEL ─────────────────────────────── */}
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

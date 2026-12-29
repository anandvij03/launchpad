"use client";

import Link from "next/link";
import {
  Activity,
  GraduationCap,
  Briefcase,
  ClipboardCheck,
  Users,
  LayoutGrid,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TodayDashboard } from "@/components/dashboard/TodayDashboard";
import { CohortOverviewDashboard } from "@/components/cohort/CohortOverviewDashboard";
import { useSubmittedCounts } from "@/lib/useSubmittedCounts";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { getPersonDisplayLabel } from "@/lib/useCaseConfig";

export default function Home() {
  const { useCaseConfig, viewScope, setViewScope, activeWorkspace } =
    useWorkspace();
  const {
    hasSubmitted,
    hasAcademiaSubmitted,
    hasIndustrySubmitted,
    totalCount,
    academiaCount,
    scholarshipCount,
    industryCount,
  } = useSubmittedCounts();

  const allowAcademia = useCaseConfig.tracks.academia;
  const allowIndustry = useCaseConfig.tracks.industry;
  const isCohortMode = useCaseConfig.isMultiClient && viewScope === "cohort";

  const scopedHasSubmitted =
    allowAcademia && allowIndustry
      ? hasSubmitted
      : allowAcademia
      ? hasAcademiaSubmitted
      : hasIndustrySubmitted;
  const scopedSubmittedCount =
    allowAcademia && allowIndustry
      ? totalCount
      : allowAcademia
      ? academiaCount + scholarshipCount
      : industryCount;

  const badgeText = isCohortMode
    ? `${useCaseConfig.terms.clientPlural} Overview`
    : allowAcademia && allowIndustry
    ? "System Map"
    : allowAcademia
    ? "Academia Map"
    : "Industry Map";

  const subtitleText = isCohortMode
    ? useCaseConfig.description
    : allowAcademia && allowIndustry
    ? "Mission control for admissions, standardized tests, deadlines, and industry recruitment"
    : allowAcademia
    ? "Mission control for admissions, standardized tests, LORs, and deadlines"
    : "Mission control for job applications, assessments, interviews, and follow-ups";

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
      {/* Top Main Navigation Header */}
      <header className="flex-none border-b border-border/50 bg-card px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
            <span className="bg-academia/10 text-academia border border-academia/20 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
              {badgeText}
            </span>
            {useCaseConfig.isMultiClient && !isCohortMode && activeWorkspace && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-secondary border border-border/60 text-foreground">
                {getPersonDisplayLabel(activeWorkspace)}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{subtitleText}</p>
        </div>

        {/* Quick Route Shortcuts */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {useCaseConfig.isMultiClient && !isCohortMode && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewScope("cohort")}
              className="h-8 text-xs flex items-center gap-1.5 shrink-0"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-primary" /> All{" "}
              {useCaseConfig.terms.clientPlural}
            </Button>
          )}
          {!isCohortMode && scopedHasSubmitted && (
            <Link href="/status">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex items-center gap-1.5 shrink-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 font-semibold"
              >
                <Activity className="w-3.5 h-3.5" /> Status ({scopedSubmittedCount})
              </Button>
            </Link>
          )}
          {!isCohortMode && allowAcademia && (
            <Link href="/academia">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex items-center gap-1.5 shrink-0"
              >
                <GraduationCap className="w-3.5 h-3.5 text-academia" /> Academia
                Track
              </Button>
            </Link>
          )}
          {!isCohortMode && allowIndustry && (
            <Link href="/industry">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex items-center gap-1.5 shrink-0"
              >
                <Briefcase className="w-3.5 h-3.5 text-industry" /> Industry
                Track
              </Button>
            </Link>
          )}
          {!isCohortMode && allowAcademia && (
            <Link href="/academia/tests">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex items-center gap-1.5 shrink-0"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-amber-500" /> Tests
                &amp; Exams
              </Button>
            </Link>
          )}
          {!isCohortMode && (
            <Link href="/contacts">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex items-center gap-1.5 shrink-0"
              >
                <Users className="w-3.5 h-3.5 text-cyan-500" /> Contacts
              </Button>
            </Link>
          )}
        </div>
      </header>

      {/* Main View */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
        {isCohortMode ? <CohortOverviewDashboard /> : <TodayDashboard />}
      </main>
    </div>
  );
}

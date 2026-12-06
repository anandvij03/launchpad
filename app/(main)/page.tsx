"use client";

import Link from "next/link";
import { Activity, GraduationCap, Briefcase, ClipboardCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TodayDashboard } from "@/components/dashboard/TodayDashboard";
import { useSubmittedCounts } from "@/lib/useSubmittedCounts";

export default function Home() {
  const { hasSubmitted, totalCount } = useSubmittedCounts();

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      {/* Top Main Navigation Header */}
      <header className="flex-none border-b border-border/50 bg-card px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
            <span className="bg-academia/10 text-academia border border-academia/20 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
              System Map
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Mission control for admissions, standardized tests, deadlines, and industry recruitment
          </p>
        </div>

        {/* Quick Route Shortcuts */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {hasSubmitted && (
            <Link href="/status">
              <Button variant="outline" size="sm" className="h-8 text-xs flex items-center gap-1.5 shrink-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 font-semibold">
                <Activity className="w-3.5 h-3.5" /> Status ({totalCount})
              </Button>
            </Link>
          )}
          <Link href="/academia">
            <Button variant="outline" size="sm" className="h-8 text-xs flex items-center gap-1.5 shrink-0">
              <GraduationCap className="w-3.5 h-3.5 text-academia" /> Academia Track
            </Button>
          </Link>
          <Link href="/8thsemapplications">
            <Button variant="outline" size="sm" className="h-8 text-xs flex items-center gap-1.5 shrink-0">
              <Briefcase className="w-3.5 h-3.5 text-industry" /> 8th Sem Track
            </Button>
          </Link>
          <Link href="/academia/tests">
            <Button variant="outline" size="sm" className="h-8 text-xs flex items-center gap-1.5 shrink-0">
              <ClipboardCheck className="w-3.5 h-3.5 text-amber-500" /> Tests & Exams
            </Button>
          </Link>
          <Link href="/contacts">
            <Button variant="outline" size="sm" className="h-8 text-xs flex items-center gap-1.5 shrink-0">
              <Users className="w-3.5 h-3.5 text-cyan-500" /> Contacts
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Interactive System Map */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
        <TodayDashboard />
      </main>
    </div>
  );
}

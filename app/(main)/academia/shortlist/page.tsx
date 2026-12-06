"use client";

import { ProgramList } from "@/components/academia/ProgramList";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { AddProgramDialog } from "@/components/academia/AddProgramDialog";
import { RequirementsOverviewCard } from "@/components/academia/RequirementsOverviewCard";
import { AcademiaHeaderNav } from "@/components/academia/AcademiaHeaderNav";

import { api } from "@/convex/_generated/api";
import { useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";

export default function AcademiaPage() {
  const programs = useWorkspaceQuery(api.programs.listWithOrg);
  const uniqueColleges = programs ? new Set(programs.map(p => p.university)).size : 0;

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
          <p className="text-sm text-muted-foreground">Academia Track Shortlist</p>
        </div>
        <AcademiaHeaderNav
          primaryAction={
            <AddProgramDialog>
              <Button size="sm" className="h-9 bg-academia hover:bg-academia/90 text-white text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                Add Program
              </Button>
            </AddProgramDialog>
          }
        />
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-8">
        <RequirementsOverviewCard />
        
        <section>
          <div className="mb-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
              Program Shortlist
              {programs !== undefined && (
                <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full text-xs font-medium">
                  {programs.length} {programs.length === 1 ? 'Program' : 'Programs'} across {uniqueColleges} {uniqueColleges === 1 ? 'College' : 'Colleges'}
                </span>
              )}
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              MS and PhD programs under consideration. Edit tiers inline.
            </p>
          </div>
          <ProgramList />
        </section>
      </main>
    </div>
  );
}

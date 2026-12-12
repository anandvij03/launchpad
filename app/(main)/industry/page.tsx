"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Activity, ArrowLeft, Plus, ListFilter, Kanban, GitFork } from "lucide-react";
import { KanbanBoard } from "@/components/industry/KanbanBoard";
import { useSubmittedCounts } from "@/lib/useSubmittedCounts";
import { cn } from "@/lib/utils";

const IndustrySeasonSankey = dynamic(
  () => import("@/components/industry/IndustrySeasonSankey").then((m) => m.IndustrySeasonSankey),
  { ssr: false, loading: () => <div className="p-8 text-sm text-muted-foreground">Loading season flow...</div> }
);
const AddOpportunityDialog = dynamic(
  () => import("@/components/industry/AddOpportunityDialog").then((m) => m.AddOpportunityDialog),
  { ssr: false }
);

export default function IndustryPipelinePage() {
  const router = useRouter();
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"board" | "sankey">("board");
  const { hasIndustrySubmitted, industryCount } = useSubmittedCounts();

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => router.push('/')} 
            className="h-8 w-8 shrink-0"
            title="Back to System Map"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight">Industry Applications</h1>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-industry/15 text-industry border border-industry/30">
                Jobs &amp; Internships
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Funnel tracker with branched outcomes, interview scheduling, and season flow analytics
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap self-start sm:self-auto">
          {/* View Mode Toggle: Board vs Season Sankey Flow */}
          <div className="flex items-center bg-secondary/50 p-1 rounded-lg border border-border/50">
            <button
              onClick={() => setViewMode("board")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors",
                viewMode === "board"
                  ? "bg-background text-foreground shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Kanban className="h-3.5 w-3.5" />
              Pipeline Board
            </button>
            <button
              onClick={() => setViewMode("sankey")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors",
                viewMode === "sankey"
                  ? "bg-background text-foreground shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <GitFork className="h-3.5 w-3.5" />
              Season Sankey Flow
            </button>
          </div>

          {hasIndustrySubmitted && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/status?track=industry')}
              className="flex items-center gap-1.5 h-8 text-xs font-semibold border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
            >
              <Activity className="h-3.5 w-3.5" />
              Status ({industryCount})
            </Button>
          )}

          <Button 
            variant="outline" 
            size="sm"
            onClick={() => router.push('/industry/shortlist')}
            className="flex items-center gap-1.5 h-8 text-xs font-medium"
          >
            <ListFilter className="h-3.5 w-3.5" />
            Shortlist
          </Button>
          <Button 
            size="sm"
            onClick={() => setAddDialogOpen(true)} 
            className="bg-industry hover:bg-industry/90 text-industry-foreground flex items-center gap-1.5 h-8 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Opportunity
          </Button>
        </div>
      </header>

      {viewMode === "board" ? (
        <main className="flex-1 overflow-x-auto overflow-y-hidden p-4 md:p-6 bg-muted/20">
          <KanbanBoard />
        </main>
      ) : (
        <main className="flex-1 overflow-y-auto p-4 md:p-6 max-w-7xl mx-auto w-full">
          <IndustrySeasonSankey />
        </main>
      )}

      {addDialogOpen && (
        <AddOpportunityDialog
          open={addDialogOpen}
          onClose={() => setAddDialogOpen(false)}
        />
      )}
    </div>
  );
}

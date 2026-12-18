"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DraftQueue } from "@/components/industry/DraftQueue";
import { AddOpportunityDialog } from "@/components/industry/AddOpportunityDialog";
import { IndustryHeaderNav } from "@/components/industry/IndustryHeaderNav";
import { Button } from "@/components/ui/button";
import { Plus, ArrowLeft } from "lucide-react";

export default function IndustryShortlistPage() {
  const router = useRouter();
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => router.push('/industry')} 
            className="h-8 w-8 shrink-0"
            title="Back to Pipeline"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight">Opportunity Shortlist</h1>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-industry/15 text-industry border border-industry/30">
                Drafts
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Review saved &amp; discovered leads before moving them into your active pipeline
            </p>
          </div>
        </div>
        <IndustryHeaderNav
          primaryAction={
            <Button
              size="sm"
              onClick={() => setAddDialogOpen(true)}
              className="bg-industry hover:bg-industry/90 text-industry-foreground flex items-center gap-1.5 h-8 text-xs font-medium"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Opportunity
            </Button>
          }
        />
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-8">
        <section>
          <div className="mb-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
              Opportunity Shortlist (Drafts)
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              Review and accept drafts to move them into your active pipeline.
            </p>
          </div>
          <DraftQueue />
        </section>
      </main>

      <AddOpportunityDialog
        open={addDialogOpen}
        onClose={() => setAddDialogOpen(false)}
      />
    </div>
  );
}

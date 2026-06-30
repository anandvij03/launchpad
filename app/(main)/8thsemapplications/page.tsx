"use client";

import { useState } from "react";
import { DraftQueue } from "@/components/industry/DraftQueue";
import { AddOpportunityDialog } from "@/components/industry/AddOpportunityDialog";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

export default function IndustryPage() {
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
          <p className="text-sm text-muted-foreground">8th Sem Track Shortlist</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap self-start sm:self-auto">
          <Button variant="outline" onClick={() => window.location.href = '/8thsemapplications/pipeline'}>
            Pipeline Dashboard
          </Button>
          <Button onClick={() => setAddDialogOpen(true)} className="bg-industry hover:bg-industry/90 text-industry-foreground">
            <Plus className="h-4 w-4 mr-2" />
            Add Opportunity
          </Button>
        </div>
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

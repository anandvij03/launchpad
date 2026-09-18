"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Plus, ListFilter } from "lucide-react";
import { KanbanBoard } from "@/components/industry/KanbanBoard";
import { AddOpportunityDialog } from "@/components/industry/AddOpportunityDialog";

export default function IndustryPipelinePage() {
  const router = useRouter();
  const [addDialogOpen, setAddDialogOpen] = useState(false);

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
            <h1 className="text-lg font-bold tracking-tight">8th Sem Pipeline</h1>
            <p className="text-sm text-muted-foreground">Track your ongoing 8th semester projects and applications</p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap self-start sm:self-auto">
          <Button 
            variant="outline" 
            onClick={() => router.push('/8thsemapplications/shortlist')}
            className="flex items-center gap-1.5"
          >
            <ListFilter className="h-4 w-4" />
            Opportunity Shortlist
          </Button>
          <Button 
            onClick={() => setAddDialogOpen(true)} 
            className="bg-industry hover:bg-industry/90 text-industry-foreground flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Add Opportunity
          </Button>
        </div>
      </header>

      <main className="flex-1 overflow-x-auto overflow-y-hidden p-4 md:p-6">
        <KanbanBoard />
      </main>

      <AddOpportunityDialog
        open={addDialogOpen}
        onClose={() => setAddDialogOpen(false)}
      />
    </div>
  );
}

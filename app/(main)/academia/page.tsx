"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { AcademiaKanbanBoard } from "@/components/academia/AcademiaKanbanBoard";

export default function AcademiaPipelinePage() {
  const router = useRouter();
  const pipelineApps = useQuery(api.gradApplications.getPipeline);

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.push('/academia/shortlist')} className="h-8 w-8">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight">Academia Pipeline</h1>
            <p className="text-sm text-muted-foreground">Track your ongoing master's and PhD applications</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => router.push('/academia/tests')}>
            Tests & Exams
          </Button>
          <Button variant="outline" onClick={() => router.push('/academia/scholarships')}>
            Scholarships
          </Button>
          <Button variant="outline" onClick={() => router.push('/academia/recommenders')}>
            Recommenders
          </Button>
          <Button variant="outline" onClick={() => router.push('/academia/shortlist')}>
            Program Shortlist
          </Button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto overflow-x-hidden p-6">
        {pipelineApps === undefined ? (
          <div className="h-full flex items-center justify-center text-muted-foreground">Loading pipeline...</div>
        ) : pipelineApps.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
            <p>No active applications in the pipeline.</p>
            <Button variant="outline" className="mt-4" onClick={() => router.push('/academia/shortlist')}>
              Go to Shortlist
            </Button>
          </div>
        ) : (
          <AcademiaKanbanBoard applications={pipelineApps} />
        )}
      </main>
    </div>
  );
}

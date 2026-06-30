"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { KanbanBoard } from "@/components/industry/KanbanBoard";

export default function IndustryPipelinePage() {
  const router = useRouter();

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.push('/8thsemapplications')} className="h-8 w-8">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight">8th Sem Pipeline</h1>
            <p className="text-sm text-muted-foreground">Track your ongoing 8th semester projects and applications</p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-x-auto overflow-y-hidden p-6">
        <KanbanBoard />
      </main>
    </div>
  );
}

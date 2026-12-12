"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ChevronLeft, CheckCircle } from "lucide-react";
import { TestPrepWidget } from "@/components/academia/TestPrepWidget";
import { LORManagerCard } from "@/components/academia/LORManagerCard";
import { MasterDocumentsCard } from "@/components/academia/MasterDocumentsCard";

export default function RequirementsHubPage() {
  const router = useRouter();

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 min-w-0">
          <Button variant="ghost" size="sm" onClick={() => router.push("/academia")} className="text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0">
            <ChevronLeft className="h-4 w-4 mr-1" />
            Back to Shortlist
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-academia shrink-0" />
              Requirements Hub
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">Manage global application requirements across all programs</p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-8 max-w-6xl mx-auto w-full">
        {/* Test Prep */}
        <section>
          <TestPrepWidget />
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <LORManagerCard />
          <MasterDocumentsCard />
        </div>
      </main>
    </div>
  );
}

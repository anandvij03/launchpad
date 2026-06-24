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
      <header className="flex-none border-b border-border/50 bg-card px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => router.push("/academia")} className="text-muted-foreground hover:text-foreground">
            <ChevronLeft className="h-4 w-4 mr-1" />
            Back to Shortlist
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-academia" />
              Requirements Hub
            </h1>
            <p className="text-sm text-muted-foreground">Manage global application requirements across all programs</p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6 flex flex-col gap-8 max-w-6xl mx-auto w-full">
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

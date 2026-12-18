"use client";

import Link from "next/link";
import { Puzzle, Sparkles, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ExtensionSection() {
  return (
    <section className="bg-card border border-border/50 rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Puzzle className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Launchpad Chrome Extension</h2>
            <p className="text-xs text-muted-foreground max-w-2xl">
              Clip opportunities, grad programs, and contacts straight from login-walled job boards
              or university pages into your active workspace. Includes an optional AI extraction &amp;
              fit-score toggle powered by the workspace AI settings above.
            </p>
          </div>
        </div>

        <Link href="/extension/connect" className="shrink-0">
          <Button variant="outline" size="sm" className="gap-1.5">
            Pair Extension
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/30 border border-border/50 rounded-lg px-3.5 py-2.5">
        <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
        <span>
          Open the Launchpad Side Panel in Chrome and click <strong className="text-foreground">Connect to Launchpad</strong>,
          or load the unpacked build from <code className="px-1 py-0.5 bg-muted rounded">extension/dist</code>.
        </span>
      </div>
    </section>
  );
}

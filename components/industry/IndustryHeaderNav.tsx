"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Compass, Kanban, ListFilter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useSubmittedCounts } from "@/lib/useSubmittedCounts";

export function IndustryHeaderNav({
  primaryAction,
  extraControls,
}: {
  primaryAction?: React.ReactNode;
  extraControls?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { hasIndustrySubmitted, industryCount } = useSubmittedCounts();

  const isOnPipeline = pathname === "/industry";
  const isOnShortlist = pathname === "/industry/shortlist";
  const isOnDiscover = pathname?.startsWith("/industry/discover");
  const isOnStatus = pathname === "/status";

  return (
    <div className="flex items-center gap-2.5 flex-wrap self-start sm:self-auto">
      {extraControls}

      <div className="flex items-center bg-secondary/50 p-1 rounded-lg border border-border/50">
        <Link
          href="/industry"
          className={cn(
            "flex items-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap",
            isOnPipeline
              ? "bg-background text-foreground shadow-sm font-semibold"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Kanban className="h-3.5 w-3.5" />
          <span>Pipeline</span>
        </Link>
        <Link
          href="/industry/shortlist"
          className={cn(
            "flex items-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap",
            isOnShortlist
              ? "bg-background text-foreground shadow-sm font-semibold"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <ListFilter className="h-3.5 w-3.5" />
          <span>Shortlist</span>
        </Link>
        <Link
          href="/industry/discover"
          className={cn(
            "flex items-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap",
            isOnDiscover
              ? "bg-background text-foreground shadow-sm font-semibold"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Compass className="h-3.5 w-3.5" />
          <span>Discover</span>
        </Link>
      </div>

      {hasIndustrySubmitted && !isOnStatus && (
        <Link href="/status?track=industry">
          <Button
            variant="outline"
            size="sm"
            className="h-9 sm:h-8 text-xs font-semibold border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Status ({industryCount})</span>
          </Button>
        </Link>
      )}

      {primaryAction}
    </div>
  );
}

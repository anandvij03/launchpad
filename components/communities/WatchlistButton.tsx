"use client";

import { Bookmark } from "lucide-react";
import { useWatchlist } from "@/lib/communities/useWatchlist";

export function WatchlistButton({
  communityKey,
  programSlug,
  compact = false,
}: {
  communityKey: string;
  programSlug: string;
  compact?: boolean;
}) {
  const { has, toggle, hydrated } = useWatchlist(communityKey);
  const saved = hydrated && has(programSlug);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(programSlug);
      }}
      aria-pressed={saved}
      aria-label={saved ? "Remove from watchlist" : "Save to watchlist"}
      title={saved ? "Saved in your local watchlist" : "Pin to your watchlist"}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border text-xs font-medium transition-colors ${
        compact ? "h-7 w-7 p-0" : "h-8 px-3"
      } ${
        saved
          ? "border-amber-400/50 bg-amber-400/15 text-amber-300 hover:bg-amber-400/20"
          : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground hover:border-border/80"
      }`}
    >
      <Bookmark className={`h-3.5 w-3.5 ${saved ? "fill-amber-300" : ""}`} />
      {!compact && <span>{saved ? "Watching" : "Watch"}</span>}
    </button>
  );
}

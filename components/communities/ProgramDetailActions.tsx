"use client";

import Link from "next/link";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { ShareTrackerButton } from "./ShareTrackerButton";
import { WatchlistButton } from "./WatchlistButton";

export function ProgramDetailActions({
  communitySlug,
  programSlug,
  currentPath,
}: {
  communitySlug: string;
  programSlug: string;
  currentPath: string;
}) {
  const { user, loading } = useAuth();
  const isSignedIn = !loading && Boolean(user);

  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
      <WatchlistButton communityKey={communitySlug} programSlug={programSlug} />
      <ShareTrackerButton path={currentPath} />
      {isSignedIn ? (
        <Link
          href="/academia"
          className="rounded-md border border-border bg-secondary/60 px-3 py-1.5 font-medium text-foreground hover:bg-secondary"
        >
          Open workspace
        </Link>
      ) : (
        <Link
          href={`/sign-in?redirect_url=${encodeURIComponent(currentPath)}`}
          className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:opacity-90"
        >
          Sign in to report
        </Link>
      )}
    </div>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { listCommunities } from "@/lib/communities/catalog";
import { CommunitiesDirectoryClient } from "@/components/communities/CommunitiesDirectoryClient";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Community | Launchpad",
  description:
    "Browse graduate and undergraduate interview boards by level and field.",
};

export default function CommunitiesDirectoryPage() {
  const entries = listCommunities();

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Community</h1>
        <p className="text-sm text-muted-foreground">
          Browse graduate and undergraduate interview boards by level and field.
        </p>
      </div>

      <Suspense
        fallback={<div className="text-xs text-muted-foreground">Loading...</div>}
      >
        <CommunitiesDirectoryClient entries={entries} />
      </Suspense>
    </div>
  );
}

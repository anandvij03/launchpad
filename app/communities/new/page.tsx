import { Suspense } from "react";
import type { Metadata } from "next";
import { listCanonicalCommunities } from "@/lib/communities/catalog";
import { NewCommunityBuilder } from "@/components/communities/NewCommunityBuilder";

export const metadata: Metadata = {
  title: "New Board | Launchpad",
  description:
    "Start a graduate or undergraduate interview board for a field and cycle.",
};

export default function NewCommunityPage() {
  const existing = listCanonicalCommunities();

  return (
    <Suspense
      fallback={<div className="text-xs text-muted-foreground">Loading...</div>}
    >
      <NewCommunityBuilder existing={existing} />
    </Suspense>
  );
}

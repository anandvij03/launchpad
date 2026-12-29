import { Suspense } from "react";
import type { Metadata } from "next";
import { getCommunityBundle } from "@/lib/communities/catalog";
import { toDiscoveryItem } from "@/lib/communities/types";
import { DiscoveryHub } from "@/components/communities/DiscoveryHub";
import { LiveBoardView } from "@/components/communities/LiveBoardView";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; cycle: string }>;
}): Promise<Metadata> {
  const { slug, cycle } = await params;
  const bundle = getCommunityBundle(slug, cycle);
  if (!bundle) {
    return { title: `${slug} (${cycle}) | Launchpad Community` };
  }
  return {
    title: `${bundle.community.name} (${bundle.cycle.label}) | Launchpad`,
    description: bundle.community.description,
  };
}

export default async function CommunityCyclePage({
  params,
}: {
  params: Promise<{ slug: string; cycle: string }>;
}) {
  const { slug, cycle } = await params;
  const bundle = getCommunityBundle(slug, cycle);
  if (!bundle) {
    return (
      <Suspense fallback={<div className="text-xs text-muted-foreground">Loading board...</div>}>
        <LiveBoardView slug={slug} cycle={cycle} />
      </Suspense>
    );
  }

  const discoveryPrograms = bundle.programs.map(toDiscoveryItem);

  return (
    <Suspense fallback={<div className="text-xs text-muted-foreground">Loading directory...</div>}>
      <DiscoveryHub
        community={bundle.community}
        cycle={bundle.cycle}
        institutions={bundle.institutions}
        programs={discoveryPrograms}
        recentReports={bundle.recentReports}
        programUpdates={bundle.programUpdates}
        applicantStats={bundle.applicantStats}
        polls={bundle.polls}
      />
    </Suspense>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { ModerationQueueClient } from "@/components/communities/ModerationQueueClient";

export const metadata: Metadata = {
  title: "Moderation | Launchpad",
};

export default async function CommunityModerationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense fallback={<div className="text-xs text-muted-foreground">Loading...</div>}>
      <ModerationQueueClient slug={slug} />
    </Suspense>
  );
}

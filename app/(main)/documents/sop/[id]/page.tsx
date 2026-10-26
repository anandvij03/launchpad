"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { Id } from "@/convex/_generated/dataModel";
import { SopStudio } from "@/components/academia/sop/SopStudio";
import { Loader2 } from "lucide-react";

function MasterSopStudioWrapper() {
  const params = useParams();
  const draftId = params.id as Id<"essay_drafts">;

  return <SopStudio initialDraftId={draftId} />;
}

export default function MasterSopStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen w-full flex items-center justify-center bg-background text-muted-foreground text-sm">
          <Loader2 className="h-5 w-5 animate-spin mr-2 text-academia" />
          Loading Master SOP Studio...
        </div>
      }
    >
      <MasterSopStudioWrapper />
    </Suspense>
  );
}

"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Id } from "@/convex/_generated/dataModel";
import { SopStudio } from "@/components/academia/sop/SopStudio";
import { Loader2 } from "lucide-react";

function SopStudioWrapper() {
  const params = useParams();
  const searchParams = useSearchParams();
  const programId = params.id as Id<"programs">;
  const draftParam = searchParams.get("draft") as Id<"essay_drafts"> | null;

  return (
    <SopStudio
      programId={programId}
      initialDraftId={draftParam || undefined}
    />
  );
}

export default function ProgramSopStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen w-full flex items-center justify-center bg-background text-muted-foreground text-sm">
          <Loader2 className="h-5 w-5 animate-spin mr-2 text-academia" />
          Loading SOP Studio...
        </div>
      }
    >
      <SopStudioWrapper />
    </Suspense>
  );
}

"use client";

import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { CvManager } from "@/components/documents/CvManager";
import { DocumentManager } from "@/components/documents/DocumentManager";
import { MasterSopManager } from "@/components/documents/MasterSopManager";
import { FileText } from "lucide-react";

export default function DocumentsPage() {
  const { useCaseConfig } = useWorkspace();
  const showAcademiaDocs = useCaseConfig.tracks.academia;
  const showIndustryDocs = useCaseConfig.tracks.industry;

  return (
    <div className="flex-1 overflow-auto bg-background/95">
      <header className="flex h-14 items-center gap-4 border-b border-border/50 bg-card px-6 lg:h-[60px]">
        <div className="flex items-center gap-2 font-semibold">
          <FileText className="h-5 w-5 text-primary" />
          <span>Documents</span>
        </div>
      </header>

      <main className="p-6 max-w-6xl space-y-10">
        <div>
          <CvManager />
        </div>

        {showAcademiaDocs && (
          <div className="pt-6 border-t border-border/50">
            <MasterSopManager />
          </div>
        )}

        <div className="pt-6 border-t border-border/50">
          <div className="mb-4">
            <h2 className="text-base font-semibold tracking-tight">Other Files &amp; Links</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {showAcademiaDocs && showIndustryDocs
                ? "Cover letters, transcripts, test scores, and links."
                : showAcademiaDocs
                ? "Transcripts, test score reports, writing samples, and links."
                : "Cover letters, portfolios, references, and links."}
            </p>
          </div>

          <DocumentManager targetType="master_template" />
        </div>
      </main>
    </div>
  );
}

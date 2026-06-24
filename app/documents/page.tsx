import { DocumentManager } from "@/components/documents/DocumentManager";
import { FileText } from "lucide-react";

export default function DocumentsPage() {
  return (
    <div className="flex-1 overflow-auto bg-background/95">
      <header className="flex h-14 items-center gap-4 border-b border-border/50 bg-card px-6 lg:h-[60px]">
        <div className="flex items-center gap-2 font-semibold">
          <FileText className="h-5 w-5 text-primary" />
          <span>Master Templates</span>
        </div>
      </header>
      
      <main className="p-6 max-w-4xl">
        <div className="mb-6">
          <h2 className="text-lg font-semibold tracking-tight">Master Documents</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Upload your base CVs and Master SOPs here. You can clone these templates when applying to specific opportunities or programs to track version differences.
          </p>
        </div>

        <DocumentManager targetType="master_template" />
      </main>
    </div>
  );
}

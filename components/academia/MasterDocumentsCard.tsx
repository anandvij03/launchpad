"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Plus, Trash2, ExternalLink } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatUserErrorMessage, toSafeExternalUrl } from "@/lib/utils";

type MasterDocType = "transcript" | "test_score_report";

function isMasterDocType(val: string): val is MasterDocType {
  return val === "transcript" || val === "test_score_report";
}

export function MasterDocumentsCard() {
  const docs = useWorkspaceQuery(api.documents.listByTarget, { target_type: "master_template" });
  const saveDocument = useWorkspaceMutation(api.documents.saveDocument);
  const deleteDocument = useWorkspaceMutation(api.documents.deleteDocument);

  const [newDocType, setNewDocType] = useState<MasterDocType>("transcript");
  const [newDocUrl, setNewDocUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<"documents"> | null>(null);
  const [deletingId, setDeletingId] = useState<Id<"documents"> | null>(null);

  if (docs === undefined) {
    return <div className="animate-pulse h-[300px] bg-secondary/10 rounded-xl" />;
  }

  // Filter only transcripts and test score reports since this is the global requirements hub
  const filteredDocs = docs.filter(
    (d) => d.type === "transcript" || d.type === "test_score_report"
  );

  const handleAdd = async () => {
    setError(null);
    const trimmed = newDocUrl.trim();
    if (!trimmed) {
      setError("Enter a valid document URL.");
      return;
    }
    const safeUrl = toSafeExternalUrl(trimmed);
    if (!safeUrl) {
      setError("URL must start with http:// or https://.");
      return;
    }
    setIsAdding(true);
    try {
      await saveDocument({
        type: newDocType,
        target_type: "master_template",
        external_url: safeUrl,
      });
      setNewDocUrl("");
    } catch (err) {
      setError(formatUserErrorMessage(err));
    } finally {
      setIsAdding(false);
    }
  };

  const handleDelete = async (id: Id<"documents">) => {
    setError(null);
    setDeletingId(id);
    try {
      await deleteDocument({ id });
      setConfirmDeleteId(null);
    } catch (err) {
      setError(formatUserErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Card className="bg-card border-border/50 shadow-sm flex flex-col h-full">
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="text-lg flex items-center gap-2">
          <FileText className="h-5 w-5 text-academia" />
          Master Documents
        </CardTitle>
        <CardDescription>Manage your global transcripts and test scores</CardDescription>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        {filteredDocs.length === 0 ? (
          <p className="text-sm text-muted-foreground italic text-center py-4">No master documents uploaded yet.</p>
        ) : (
          <div className="space-y-3">
            {filteredDocs.map((doc) => {
              const safeHref = toSafeExternalUrl(doc.file_url);
              const isConfirming = confirmDeleteId === doc._id;
              const isDeleting = deletingId === doc._id;
              return (
                <div key={doc._id} className="p-3 bg-secondary/10 border border-border/50 rounded-md flex justify-between items-center gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-sm capitalize truncate">
                      {doc.title || doc.type.replace(/_/g, " ")}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">v{doc.version}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {safeHref && (
                      <a href={safeHref} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground p-1">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                    {isConfirming ? (
                      <>
                        <Button
                          variant="destructive"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          disabled={isDeleting}
                          onClick={() => handleDelete(doc._id)}
                        >
                          {isDeleting ? "..." : "Remove"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                        onClick={() => setConfirmDeleteId(doc._id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-auto pt-4 border-t border-border/50">
          <p className="text-xs font-medium mb-2 text-muted-foreground">Add New Master Document</p>
          <div className="flex flex-col gap-2">
            <Select
              value={newDocType}
              onValueChange={(val: string) => {
                if (isMasterDocType(val)) setNewDocType(val);
              }}
            >
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder="Document Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="transcript">Transcript</SelectItem>
                <SelectItem value="test_score_report">Test Score Report</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              <Input
                placeholder="Google Drive or External URL"
                value={newDocUrl}
                onChange={(e) => setNewDocUrl(e.target.value)}
                disabled={isAdding}
                className="h-8 text-sm flex-1"
              />
              <Button
                size="sm"
                className="h-8 bg-academia hover:bg-academia/90 text-white"
                disabled={isAdding}
                onClick={handleAdd}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

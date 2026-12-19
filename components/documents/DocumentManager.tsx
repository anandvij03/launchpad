"use client";

import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileText, Link as LinkIcon, Upload, Trash2 } from "lucide-react";
import { toSafeExternalUrl } from "@/lib/utils";
import { useFeedback } from "@/components/ui/feedback";

export function DocumentManager({ targetType, targetId }: { targetType: "opportunity" | "program" | "master_template", targetId?: string }) {
  const { toast } = useFeedback();
  const documents = useWorkspaceQuery(api.documents.listByTarget, { target_type: targetType, target_id: targetId });
  const generateUploadUrl = useWorkspaceMutation(api.documents.generateUploadUrl);
  const saveDocument = useWorkspaceMutation(api.documents.saveDocument);
  const deleteDocument = useWorkspaceMutation(api.documents.deleteDocument);

  const [uploadMode, setUploadMode] = useState<"file" | "link">("file");
  const [docType, setDocType] = useState<any>("cv");
  const [file, setFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const handleUpload = async () => {
    if (uploadMode === "file" && !file) return;
    if (uploadMode === "link" && !linkUrl) return;

    setIsUploading(true);
    try {
      let storageId = undefined;

      if (uploadMode === "file" && file) {
        // 1. Get a short-lived upload URL
        const postUrl = await generateUploadUrl();
        // 2. POST the file to the URL
        const result = await fetch(postUrl, {
          method: "POST",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });
        if (!result.ok) {
          throw new Error("Failed to upload file.");
        }
        const { storageId: returnedStorageId } = await result.json();
        storageId = returnedStorageId;
      }

      // 3. Save the newly allocated storage id to the database
      await saveDocument({
        type: docType,
        target_type: targetType,
        target_id: targetId,
        storage_id: storageId,
        external_url: uploadMode === "link" ? linkUrl : undefined,
        title: file ? file.name.replace(/\.[^.]+$/, "") : undefined,
        file_name: file?.name,
        mime_type: file?.type || undefined,
      });

      setFile(null);
      setLinkUrl("");
    } catch (e) {
      console.error("Failed to upload document", e);
      toast.error("Upload failed. Please check the file and try again.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload Form */}
      <div className="p-4 rounded-lg border border-border bg-card/50 flex flex-col gap-3">
        <h3 className="text-sm font-medium">Add New Document</h3>
        <div className="flex gap-2">
          <Select value={docType} onValueChange={setDocType}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Document Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cv">CV</SelectItem>
              <SelectItem value="cover_letter">Cover Letter</SelectItem>
              <SelectItem value="sop">SOP</SelectItem>
              <SelectItem value="transcript">Transcript</SelectItem>
              <SelectItem value="test_score_report">Test Score</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex bg-secondary/50 rounded-md p-1">
            <button
              className={`px-3 py-1 text-xs font-medium rounded ${uploadMode === 'file' ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
              onClick={() => setUploadMode("file")}
            >
              Upload File
            </button>
            <button
              className={`px-3 py-1 text-xs font-medium rounded ${uploadMode === 'link' ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
              onClick={() => setUploadMode("link")}
            >
              External Link
            </button>
          </div>
        </div>

        <div className="flex gap-2 items-center">
          {uploadMode === "file" ? (
            <Input 
              type="file" 
              className="flex-1 cursor-pointer" 
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          ) : (
            <Input 
              type="url" 
              placeholder="https://docs.google.com/..." 
              value={linkUrl} 
              onChange={(e) => setLinkUrl(e.target.value)} 
              className="flex-1"
            />
          )}
          <Button onClick={handleUpload} disabled={isUploading || (uploadMode === "file" ? !file : !linkUrl)}>
            {isUploading ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {/* List */}
      <div className="space-y-2">
        {!documents ? (
          <div className="text-sm text-muted-foreground">Loading documents...</div>
        ) : documents.length === 0 ? (
          <div className="text-sm text-muted-foreground">No documents attached yet.</div>
        ) : (
          documents.map(doc => (
            <div key={doc._id} className="flex items-center justify-between p-3 rounded-lg border border-border/50 bg-card">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-secondary rounded-md">
                  {doc.storage_id ? <FileText className="h-4 w-4" /> : <LinkIcon className="h-4 w-4" />}
                </div>
                <div>
                  {toSafeExternalUrl(doc.file_url) ? (
                    <a href={toSafeExternalUrl(doc.file_url)} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:underline text-primary">
                      {doc.title || doc.file_name || doc.type.replace(/_/g, " ").toUpperCase()} v{doc.version}
                    </a>
                  ) : (
                    <span className="text-sm font-medium text-muted-foreground">
                      {doc.title || doc.file_name || doc.type.replace(/_/g, " ").toUpperCase()} v{doc.version}
                    </span>
                  )}
                  {doc.diff_summary && (
                    <p className="text-xs text-muted-foreground mt-0.5">{doc.diff_summary}</p>
                  )}
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => deleteDocument({ id: doc._id })}>
                <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useConvex, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";

interface ImportPreviewSummary {
  fileName: string;
  exportedAt?: string;
  payload: Record<string, any>;
  counts: Array<{ label: string; count: number }>;
  storageDocsCount: number;
}

export function DataPrivacySection() {
  const router = useRouter();
  const convex = useConvex();
  const { activeWorkspace, activeWorkspaceId, isOwner } = useWorkspace();
  const deleteOwnedWorkspace = useMutation(api.workspaces.deleteOwnedWorkspace);
  const importWorkspaceData = useMutation(api.workspaces.importWorkspaceData);
  const generateUploadUrl = useMutation(api.documents.generateUploadUrl);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [exportMode, setExportMode] = useState<"full" | "redacted" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [importPreview, setImportPreview] = useState<ImportPreviewSummary | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importStatusText, setImportStatusText] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{
    totalInserted: number;
    totalSkipped: number;
    blobsReuploaded: number;
  } | null>(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const downloadJson = (payload: unknown, filename: string) => {
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExport = async (mode: "full" | "redacted") => {
    if (!activeWorkspaceId) return;
    setExportMode(mode);
    setExportError(null);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      if (mode === "redacted") {
        const payload = await convex.query(api.workspaces.exportRedactedWorkspaceData, {
          workspaceId: activeWorkspaceId,
        });
        downloadJson(payload, `launchpad_redacted_export_${dateStr}.json`);
      } else {
        const payload = await convex.query(api.workspaces.exportWorkspaceData, {
          workspaceId: activeWorkspaceId,
        });
        downloadJson(payload, `launchpad_full_export_${dateStr}.json`);
      }
    } catch (err: any) {
      setExportError(err?.message || "Failed to export workspace data.");
    } finally {
      setExportMode(null);
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setImportError(null);
    setImportResult(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, any>;

      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid file: expected a Launchpad JSON export object.");
      }
      if (parsed.redacted === true) {
        throw new Error(
          "This is a redacted export and cannot be imported. Export a Full Personal Archive (Unredacted JSON) from your source workspace first."
        );
      }

      const tableSpecs = [
        { key: "organizations", label: "Organizations" },
        { key: "persons", label: "Contacts & Recommenders" },
        { key: "programs", label: "Grad Programs" },
        { key: "grad_applications", label: "Grad Applications" },
        { key: "opportunities", label: "Industry Opportunities" },
        { key: "applications", label: "Industry Applications" },
        { key: "documents", label: "Documents" },
        { key: "essay_drafts", label: "SOP / Essay Drafts" },
        { key: "test_preps", label: "Test Prep Logs" },
        { key: "scholarships", label: "Scholarships" },
        { key: "notes", label: "Notes" },
        { key: "deadline_events", label: "Deadlines" },
      ];

      const counts = tableSpecs
        .map(({ key, label }) => ({
          label,
          count: Array.isArray(parsed[key]) ? parsed[key].length : 0,
        }))
        .filter((item) => item.count > 0);

      if (counts.length === 0) {
        throw new Error("No importable Launchpad records were found in this JSON file.");
      }

      const docs = Array.isArray(parsed.documents) ? parsed.documents : [];
      const storageDocsCount = docs.filter((d: any) => Boolean(d?.storage_id && d?.file_url)).length;

      setImportPreview({
        fileName: file.name,
        exportedAt: typeof parsed.exported_at === "string" ? parsed.exported_at : undefined,
        payload: parsed,
        counts,
        storageDocsCount,
      });
    } catch (err: any) {
      setImportError(err?.message || "Failed to read JSON export file.");
    }
  };

  const handleConfirmImport = async () => {
    if (!activeWorkspaceId || !importPreview) return;
    setIsImporting(true);
    setImportError(null);
    setImportStatusText("Preparing records...");

    try {
      const reloadedBlobs: Array<{ old_doc_id: string; storage_id: Id<"_storage"> }> = [];
      const docs = Array.isArray(importPreview.payload.documents)
        ? importPreview.payload.documents
        : [];
      const docsWithBlobs = docs.filter((d: any) => Boolean(d?.storage_id && d?.file_url));

      if (docsWithBlobs.length > 0) {
        setImportStatusText(`Migrating ${docsWithBlobs.length} stored file(s)...`);
        for (const doc of docsWithBlobs) {
          const oldId = String(doc._id || doc.id || "");
          if (!oldId || !doc.file_url) continue;
          try {
            const resp = await fetch(doc.file_url);
            if (!resp.ok) continue;
            const blob = await resp.blob();
            const uploadUrl = await generateUploadUrl({ workspace_id: activeWorkspaceId });
            const uploadResp = await fetch(uploadUrl, {
              method: "POST",
              headers: { "Content-Type": blob.type || "application/octet-stream" },
              body: blob,
            });
            if (!uploadResp.ok) continue;
            const { storageId } = (await uploadResp.json()) as { storageId?: Id<"_storage"> };
            if (storageId) {
              reloadedBlobs.push({ old_doc_id: oldId, storage_id: storageId });
            }
          } catch {
            // Gracefully fall back to existing URL if a source storage blob is unreachable
          }
        }
      }

      setImportStatusText("Remapping relationships and importing...");
      const result = await importWorkspaceData({
        workspaceId: activeWorkspaceId,
        payload: importPreview.payload,
        reloadedBlobs: reloadedBlobs.length > 0 ? reloadedBlobs : undefined,
      });

      setImportResult({
        totalInserted: result.totalInserted,
        totalSkipped: result.totalSkipped,
        blobsReuploaded: reloadedBlobs.length,
      });
      setImportPreview(null);
    } catch (err: any) {
      setImportError(err?.message || "Failed to import workspace archive.");
    } finally {
      setIsImporting(false);
      setImportStatusText(null);
    }
  };

  const closeDeleteModal = () => {
    if (isDeleting) return;
    setShowDeleteModal(false);
    setConfirmText("");
    setDeleteError(null);
  };

  const handleDeleteAccount = async () => {
    if (!activeWorkspaceId || confirmText.trim().toUpperCase() !== "DELETE") {
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteOwnedWorkspace({
        workspaceId: activeWorkspaceId,
        deleteAccount: true,
      });

      const res = await fetch("/api/account/delete", {
        method: "POST",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to remove authentication account.");
      }

      try {
        localStorage.removeItem("launchpad_active_workspace_id");
        localStorage.removeItem("launchpad_portal_theme");
        localStorage.removeItem("launchpad_recommender_token");
        localStorage.removeItem("launchpad_pending_consent_v");
      } catch {
        // ignore storage errors
      }

      router.push("/sign-in?deleted=1");
    } catch (err: any) {
      setDeleteError(err?.message || "Failed to delete workspace and account.");
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Data Ownership, Migration &amp; Privacy
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Export a full personal archive, migrate your Dev data safely into Production, download a redacted copy, or permanently erase your account.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <Link
            href="/privacy"
            target="_blank"
            className="inline-flex items-center gap-1 hover:text-foreground underline-offset-4 hover:underline"
          >
            Privacy Policy <ExternalLink className="h-3 w-3" />
          </Link>
          <Link
            href="/terms"
            target="_blank"
            className="inline-flex items-center gap-1 hover:text-foreground underline-offset-4 hover:underline"
          >
            Terms <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {!isOwner || !activeWorkspace ? (
        <div className="p-3.5 rounded-lg bg-secondary/30 border border-border/50 text-xs text-muted-foreground">
          Switch to your personal workspace to export, import/migrate records, or delete your account.
        </div>
      ) : (
        <>
          {/* Import / Dev -> Prod Migration */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-primary/30 bg-primary/5">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-foreground">
                Import / Migrate Workspace Data (JSON)
              </div>
              <p className="text-xs text-muted-foreground">
                Restore a Full Personal Archive (or migrate your Dev workspace to Prod). Remaps all internal links safely and skips existing duplicates without touching other users.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleSelectImportFile}
            />
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={exportMode !== null || isImporting || isDeleting}
              className="shrink-0 gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON Archive
            </Button>
          </div>

          {importResult && (
            <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-400 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">
                  Import complete: {importResult.totalInserted} record(s) imported, {importResult.totalSkipped} existing duplicate(s) skipped.
                  {importResult.blobsReuploaded > 0
                    ? ` Re-uploaded ${importResult.blobsReuploaded} stored file(s).`
                    : ""}
                </p>
              </div>
            </div>
          )}

          {importError && !importPreview && (
            <p className="text-xs text-destructive">{importError}</p>
          )}

          {/* Complete Redacted Export */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-border/60 bg-secondary/15">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-foreground">
                Export Complete Redacted Data (JSON)
              </div>
              <p className="text-xs text-muted-foreground">
                Full workspace export (Academia, Industry, SOPs, tests, scholarships, notes) with emails, phone numbers, portal usernames, tokens, and file URLs redacted for safe sharing.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleExport("redacted")}
              disabled={exportMode !== null || isImporting || isDeleting}
              className="shrink-0 gap-1.5"
            >
              {exportMode === "redacted" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-academia" />
              )}
              {exportMode === "redacted" ? "Exporting..." : "Export Redacted"}
            </Button>
          </div>

          {/* Complete Unredacted Archive */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-border/60 bg-secondary/15">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-foreground">
                Download Full Personal Archive (Unredacted JSON)
              </div>
              <p className="text-xs text-muted-foreground">
                Complete unredacted snapshot of all workspace records for personal backup, data portability, or Dev → Prod migration.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleExport("full")}
              disabled={exportMode !== null || isImporting || isDeleting}
              className="shrink-0 gap-1.5"
            >
              {exportMode === "full" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {exportMode === "full" ? "Exporting..." : "Export Full Data"}
            </Button>
          </div>

          {exportError && (
            <p className="text-xs text-destructive">{exportError}</p>
          )}

          {/* Account & Workspace Deletion Danger Zone */}
          <div className="p-4 rounded-lg border border-destructive/30 bg-destructive/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-destructive flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Delete Account &amp; All Workspace Data
              </div>
              <p className="text-xs text-muted-foreground">
                Permanently deletes your owned workspace(s), uploaded documents, SOP drafts, recommender links, and authentication account. This cannot be undone.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                setDeleteError(null);
                setConfirmText("");
                setShowDeleteModal(true);
              }}
              className="shrink-0 gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Account
            </Button>
          </div>

          {/* Import Dry-Run Preview Modal */}
          <Dialog
            open={Boolean(importPreview)}
            onClose={() => {
              if (!isImporting) {
                setImportPreview(null);
                setImportError(null);
              }
            }}
            title="Preview Workspace Import"
            description="Review parsed records before merging into your active workspace."
            className="max-w-lg"
          >
            {importPreview && (
              <div className="space-y-4">
                <div className="rounded-lg border border-border/60 bg-secondary/20 p-3.5 text-xs space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Source File:</span>
                    <span className="font-mono text-foreground truncate">{importPreview.fileName}</span>
                  </div>
                  {importPreview.exportedAt && (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Exported:</span>
                      <span className="text-foreground">
                        {new Date(importPreview.exportedAt).toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Target Workspace:</span>
                    <span className="font-semibold text-foreground">{activeWorkspace.name}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {importPreview.counts.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between px-3 py-2 rounded-md border border-border/50 bg-background/60 text-xs"
                    >
                      <span className="text-muted-foreground">{item.label}</span>
                      <span className="font-semibold text-foreground">{item.count}</span>
                    </div>
                  ))}
                </div>

                <div className="text-[11px] text-muted-foreground leading-relaxed bg-secondary/20 p-3 rounded-lg border border-border/40">
                  Existing matching records in <strong>{activeWorkspace.name}</strong> will be kept and skipped (non-destructive merge). All internal program, contact, and deadline links will be remapped automatically.
                  {importPreview.storageDocsCount > 0 && (
                    <span className="block mt-1">
                      Includes {importPreview.storageDocsCount} file-storage document(s) that will be copied into this workspace&apos;s storage if reachable.
                    </span>
                  )}
                </div>

                {importError && (
                  <p className="text-xs text-destructive">{importError}</p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isImporting}
                    onClick={() => {
                      setImportPreview(null);
                      setImportError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isImporting}
                    onClick={handleConfirmImport}
                    className="gap-1.5"
                  >
                    {isImporting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{importStatusText || "Importing..."}</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" />
                        <span>Import into Workspace</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </Dialog>

          {/* Delete Account Confirmation Modal */}
          <Dialog
            open={showDeleteModal}
            onClose={closeDeleteModal}
            title="Delete Account & Workspace Data?"
            description="This action is permanent and cannot be undone."
            className="max-w-md"
          >
            <div className="space-y-4">
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-foreground space-y-1.5">
                <p className="font-semibold text-destructive flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Everything in {activeWorkspace.name} will be permanently erased:
                </p>
                <ul className="list-disc pl-5 text-muted-foreground space-y-1">
                  <li>All grad school programs, industry opportunities, and applications</li>
                  <li>All SOP/essay drafts, notes, test logs, and scholarships</li>
                  <li>All contacts, collaborator access lists, and recommender links</li>
                  <li>All uploaded files and your Launchpad sign-in account</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="delete-account-confirm-input"
                  className="text-xs text-muted-foreground block"
                >
                  Type{" "}
                  <code className="px-1.5 py-0.5 rounded bg-destructive/15 text-destructive font-mono font-semibold">
                    DELETE
                  </code>{" "}
                  to confirm:
                </label>
                <Input
                  id="delete-account-confirm-input"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="DELETE"
                  disabled={isDeleting}
                  autoFocus
                  className="h-9 text-xs bg-background border-destructive/40"
                />
              </div>

              {deleteError && (
                <p className="text-xs text-destructive">{deleteError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isDeleting}
                  onClick={closeDeleteModal}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isDeleting || confirmText.trim().toUpperCase() !== "DELETE"}
                  onClick={handleDeleteAccount}
                  className="gap-1.5"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" />
                      Permanently Delete Everything
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Dialog>
        </>
      )}
    </div>
  );
}

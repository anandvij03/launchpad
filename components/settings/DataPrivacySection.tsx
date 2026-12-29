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
  fetchValidatedArchiveBlob,
  getApprovedArchiveOrigins,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_JSON_BYTES,
  MAX_IMPORT_TOTAL_BYTES,
  validateArchiveSchema,
} from "@/lib/archiveValidation";
import { formatUserErrorMessage } from "@/lib/utils";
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
  schemaVersion: number;
  exportedAt?: string;
  payload: Record<string, any>;
  counts: Array<{ label: string; count: number }>;
  storageDocsCount: number;
  warnings: string[];
}

export function DataPrivacySection() {
  const router = useRouter();
  const convex = useConvex();
  const { activeWorkspace, activeWorkspaceId, isOwner } = useWorkspace();
  const importWorkspaceData = useMutation(api.workspaces.importWorkspaceData);
  const deleteStagedUploads = useMutation(api.workspaces.deleteStagedUploads);
  const generateUploadUrl = useMutation(api.documents.generateUploadUrl);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [exportMode, setExportMode] = useState<"full" | "redacted" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [redactedPreview, setRedactedPreview] = useState<{
    filename: string;
    json: string;
    payload: unknown;
  } | null>(null);

  const [importPreview, setImportPreview] = useState<ImportPreviewSummary | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importStatusText, setImportStatusText] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{
    totalInserted: number;
    totalSkipped: number;
    blobsReuploaded: number;
    skippedFiles: Array<{ label: string; reason: string }>;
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
        setRedactedPreview({
          filename: `launchpad_shareable_summary_${dateStr}.json`,
          json: JSON.stringify(payload, null, 2),
          payload,
        });
      } else {
        const payload = await convex.query(api.workspaces.exportWorkspaceData, {
          workspaceId: activeWorkspaceId,
        });
        downloadJson(payload, `launchpad_full_export_${dateStr}.json`);
      }
    } catch (err: any) {
      setExportError(formatUserErrorMessage(err, "Failed to export workspace data."));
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
      if (file.size > MAX_IMPORT_JSON_BYTES) {
        throw new Error(
          `Archive file is too large (${Math.round(file.size / 1024 / 1024)} MB > ${Math.round(MAX_IMPORT_JSON_BYTES / 1024 / 1024)} MB limit).`
        );
      }
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, any>;
      const validated = validateArchiveSchema(parsed);

      const labelMap: Record<string, string> = {
        organizations: "Organizations",
        persons: "Contacts & Recommenders",
        programs: "Grad Programs",
        grad_applications: "Grad Applications",
        opportunities: "Industry Opportunities",
        applications: "Industry Applications",
        documents: "Documents",
        essay_drafts: "SOP / Essay Drafts",
        test_preps: "Test Prep Logs",
        scholarships: "Scholarships",
        notes: "Notes",
        deadline_events: "Deadlines",
        recommender_messages: "Recommender Messages",
      };

      const counts = validated.tableCounts.map(({ key, count }) => ({
        label: labelMap[key] || key,
        count,
      }));

      setImportPreview({
        fileName: file.name,
        schemaVersion: validated.schemaVersion,
        exportedAt: typeof parsed.exported_at === "string" ? parsed.exported_at : undefined,
        payload: parsed,
        counts,
        storageDocsCount: validated.storageDocsCount,
        warnings: validated.warnings,
      });
    } catch (err: any) {
      setImportError(formatUserErrorMessage(err, "Failed to read JSON export file."));
    }
  };

  const handleConfirmImport = async () => {
    if (!activeWorkspaceId || !importPreview) return;
    setIsImporting(true);
    setImportError(null);
    setImportStatusText("Validating archive...");

    const stagedStorageIds: Id<"_storage">[] = [];
    const reloadedBlobs: Array<{ old_doc_id: string; storage_id: Id<"_storage"> }> = [];
    const skippedFiles: Array<{ label: string; reason: string }> = [];

    try {
      const approvedOrigins = getApprovedArchiveOrigins(
        process.env.NEXT_PUBLIC_CONVEX_URL,
        process.env.NEXT_PUBLIC_ARCHIVE_ALLOWED_ORIGINS
      );
      const docs = Array.isArray(importPreview.payload.documents)
        ? importPreview.payload.documents
        : [];
      const docsWithBlobs = docs.filter((d: any) => Boolean(d?.storage_id && d?.file_url));

      if (docsWithBlobs.length > 0) {
        setImportStatusText(`Migrating ${docsWithBlobs.length} stored file(s)...`);
        let totalBytes = 0;

        for (const doc of docsWithBlobs) {
          const oldId = String(doc._id || doc.id || "");
          const label = String(doc.title || doc.file_name || oldId || "Document");
          if (!oldId || typeof doc.file_url !== "string") {
            skippedFiles.push({ label, reason: "Missing document ID or file URL" });
            continue;
          }
          if (approvedOrigins.length === 0) {
            skippedFiles.push({ label, reason: "No approved storage origins configured" });
            continue;
          }

          try {
            const remainingBytes = MAX_IMPORT_TOTAL_BYTES - totalBytes;
            if (remainingBytes <= 0) {
              skippedFiles.push({
                label,
                reason: "Total import file transfer limit reached",
              });
              continue;
            }
            const maxAllowed = Math.min(MAX_IMPORT_FILE_BYTES, remainingBytes);
            const expectedSha256 =
              typeof doc.storage_sha256 === "string" ? doc.storage_sha256 : undefined;
            const fetched = await fetchValidatedArchiveBlob(doc.file_url, {
              approvedOrigins,
              maxBytes: maxAllowed,
              expectedSha256,
            });
            totalBytes += fetched.byteLength;

            const uploadUrl = await generateUploadUrl({ workspace_id: activeWorkspaceId });
            const uploadResp = await fetch(uploadUrl, {
              method: "POST",
              headers: { "Content-Type": fetched.blob.type || "application/octet-stream" },
              body: fetched.blob,
            });
            if (!uploadResp.ok) {
              skippedFiles.push({ label, reason: `Upload failed (HTTP ${uploadResp.status})` });
              continue;
            }
            const { storageId } = (await uploadResp.json()) as { storageId?: Id<"_storage"> };
            if (storageId) {
              stagedStorageIds.push(storageId);
              reloadedBlobs.push({ old_doc_id: oldId, storage_id: storageId });
            } else {
              skippedFiles.push({ label, reason: "Upload returned no storage ID" });
            }
          } catch (err) {
            skippedFiles.push({
              label,
              reason: err instanceof Error ? err.message : "File validation/transfer failed",
            });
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
        skippedFiles,
      });
      setImportPreview(null);
    } catch (err: any) {
      if (stagedStorageIds.length > 0) {
        await deleteStagedUploads({
          workspaceId: activeWorkspaceId,
          storageIds: stagedStorageIds,
        }).catch(() => {});
      }
      setImportError(formatUserErrorMessage(err, "Failed to import workspace archive."));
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

  const deleteTargetLabel =
    activeWorkspace?.owner_username?.trim() ||
    activeWorkspace?.name?.trim() ||
    "workspace";
  const deleteConfirmPhrase = `DELETE ${deleteTargetLabel}`;
  const isDeleteConfirmed =
    confirmText.trim().replace(/\s+/g, " ") === deleteConfirmPhrase;

  const handleDeleteAccount = async () => {
    if (!activeWorkspaceId || !isDeleteConfirmed) {
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        status?: string;
        error?: string;
        retryable?: boolean;
      };
      if (!res.ok || !data.ok || data.status !== "completed") {
        throw new Error(
          data.error ||
            "Account deletion could not be completed. Please retry to finish."
        );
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
      setDeleteError(formatUserErrorMessage(err, "Failed to delete workspace and account."));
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
            <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-400 space-y-2">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <p className="font-medium">
                  Import complete: {importResult.totalInserted} record(s) imported, {importResult.totalSkipped} existing duplicate(s) skipped.
                  {importResult.blobsReuploaded > 0
                    ? ` Re-uploaded ${importResult.blobsReuploaded} stored file(s).`
                    : ""}
                </p>
              </div>
              {importResult.skippedFiles.length > 0 && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200 space-y-1">
                  <p className="font-semibold">
                    Skipped {importResult.skippedFiles.length} file attachment(s):
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {importResult.skippedFiles.map((f, i) => (
                      <li key={`${f.label}-${i}`}>
                        <strong>{f.label}</strong>: {f.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {importError && !importPreview && (
            <p className="text-xs text-destructive">{importError}</p>
          )}

          {/* Complete Redacted Export */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-border/60 bg-secondary/15">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-foreground">
                Export Shareable Summary (Allowlisted JSON)
              </div>
              <p className="text-xs text-muted-foreground">
                Explicit structural summary (counts, statuses, dates, tiers, scores only). Omits all names, free text, essays, notes, tokens, and URLs. Preview exact output before downloading.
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
              {exportMode === "redacted" ? "Preparing Preview..." : "Preview & Export"}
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

          {/* Shareable Export Exact Content Preview Modal (Fix #6) */}
          <Dialog
            open={Boolean(redactedPreview)}
            onClose={() => setRedactedPreview(null)}
            title="Preview Shareable Export"
            description="Exact outgoing JSON content. Free text, names, notes, essays, and private URLs are omitted."
            className="max-w-2xl"
          >
            {redactedPreview && (
              <div className="space-y-4">
                <pre className="max-h-96 overflow-auto rounded-lg border border-border/60 bg-background/80 p-3 text-[11px] font-mono text-foreground whitespace-pre">
                  {redactedPreview.json}
                </pre>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRedactedPreview(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => {
                      downloadJson(redactedPreview.payload, redactedPreview.filename);
                      setRedactedPreview(null);
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download JSON
                  </Button>
                </div>
              </div>
            )}
          </Dialog>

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
                    {deleteConfirmPhrase}
                  </code>{" "}
                  to confirm:
                </label>
                <Input
                  id="delete-account-confirm-input"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={deleteConfirmPhrase}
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
                  disabled={isDeleting || !isDeleteConfirmed}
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

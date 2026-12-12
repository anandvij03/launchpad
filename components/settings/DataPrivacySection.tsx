"use client";

import { useState } from "react";
import Link from "next/link";
import { useConvex, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";

export function DataPrivacySection() {
  const convex = useConvex();
  const { activeWorkspace, activeWorkspaceId, isOwner } = useWorkspace();
  const deleteOwnedWorkspace = useMutation(api.workspaces.deleteOwnedWorkspace);

  const [exportMode, setExportMode] = useState<"full" | "redacted" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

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

      window.location.assign("/sign-in?deleted=1");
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
            Data Ownership &amp; Privacy
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Export a complete personal archive, download a redacted copy for sharing, or permanently erase your account.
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
          Switch to your personal workspace to export all records or delete your account.
        </div>
      ) : (
        <>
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
              disabled={exportMode !== null || isDeleting}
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
                Complete unredacted snapshot of all workspace records for personal backup or data portability.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleExport("full")}
              disabled={exportMode !== null || isDeleting}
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

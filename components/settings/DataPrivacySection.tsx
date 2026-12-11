"use client";

import { useState } from "react";
import Link from "next/link";
import { useConvex, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleExportAllData = async () => {
    if (!activeWorkspaceId) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const payload = await convex.query(api.workspaces.exportWorkspaceData, {
        workspaceId: activeWorkspaceId,
      });
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `launchpad_full_export_${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setExportError(err?.message || "Failed to export workspace data.");
    } finally {
      setIsExporting(false);
    }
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
            Export a full machine-readable copy of your workspace or permanently erase your account and data.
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
          {/* Full JSON Export */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-border/60 bg-secondary/15">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-foreground">
                Download Full Workspace Archive (JSON)
              </div>
              <p className="text-xs text-muted-foreground">
                Includes organizations, contacts, programs, applications, SOP drafts, notes, test logs, scholarships, and document metadata.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportAllData}
              disabled={isExporting || isDeleting}
              className="shrink-0 gap-1.5"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {isExporting ? "Exporting..." : "Export All Data"}
            </Button>
          </div>

          {exportError && (
            <p className="text-xs text-destructive">{exportError}</p>
          )}

          {/* Account & Workspace Deletion Danger Zone */}
          <div className="p-4 rounded-lg border border-destructive/30 bg-destructive/5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-destructive flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  Delete Account &amp; All Workspace Data
                </div>
                <p className="text-xs text-muted-foreground">
                  Permanently deletes your owned workspace(s), uploaded documents, SOP drafts, recommender links, and authentication account. This cannot be undone.
                </p>
              </div>
              {!showDeleteConfirm && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setShowDeleteConfirm(true);
                    setDeleteError(null);
                  }}
                  className="shrink-0 gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Account
                </Button>
              )}
            </div>

            {showDeleteConfirm && (
              <div className="pt-3 border-t border-destructive/20 space-y-3">
                <p className="text-xs text-foreground">
                  Type <code className="px-1.5 py-0.5 rounded bg-destructive/15 text-destructive font-mono font-semibold">DELETE</code> below to permanently erase your account and all data in <strong>{activeWorkspace.name}</strong>.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="Type DELETE to confirm"
                    disabled={isDeleting}
                    className="h-9 text-xs bg-background border-destructive/40 max-w-xs"
                  />
                  <div className="flex items-center gap-2">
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
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isDeleting}
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setConfirmText("");
                        setDeleteError(null);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
                {deleteError && (
                  <p className="text-xs text-destructive">{deleteError}</p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

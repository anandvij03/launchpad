"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  useWorkspaceAction,
  useWorkspaceMutation,
  useWorkspaceQuery,
} from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useFeedback } from "@/components/ui/feedback";
import { cn, toSafeExternalUrl } from "@/lib/utils";
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  KeyRound,
  Link as LinkIcon,
  Loader2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";

type UploadMode = "file" | "text" | "link";
type LibraryFilter = "all" | "master" | "tailored";

function formatTitleFromFilename(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Uploaded CV";
}

function isReadableTextFile(file: File): boolean {
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("text/") || mime === "application/json") return true;
  return /\.(txt|md|markdown|tex|latex|csv)$/i.test(file.name);
}

export function CvManager() {
  const { toast } = useFeedback();

  const cvDocs = useWorkspaceQuery(api.documents.listCvLibrary, {});
  const aiStatus = useWorkspaceQuery(api.aiSettings.getAiAccessStatus, {});
  const opportunities = useWorkspaceQuery(api.opportunities.listWithOrg, {});
  const programs = useWorkspaceQuery(api.programs.listWithOrg, {});

  const generateUploadUrl = useWorkspaceMutation(api.documents.generateUploadUrl);
  const saveDocument = useWorkspaceMutation(api.documents.saveDocument);
  const updateDocument = useWorkspaceMutation(api.documents.updateDocument);
  const cloneMasterTemplate = useWorkspaceMutation(api.documents.cloneMasterTemplate);
  const syncProfileFromCv = useWorkspaceMutation(api.documents.syncProfileFromCv);
  const deleteDocument = useWorkspaceMutation(api.documents.deleteDocument);

  const analyzeCvDocument = useWorkspaceAction(api.ai.analyzeCvDocument);
  const tailorCvForTarget = useWorkspaceAction(api.ai.tailorCvForTarget);

  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [uploadMode, setUploadMode] = useState<UploadMode>("file");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [cvText, setCvText] = useState("");
  const [setAsPrimary, setSetAsPrimary] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [imageConfirmDocId, setImageConfirmDocId] = useState<Id<"documents"> | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  // Inspect / Edit CV modal
  const [editDocId, setEditDocId] = useState<Id<"documents"> | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editText, setEditText] = useState("");
  const [editDiffSummary, setEditDiffSummary] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  // Tailor with AI modal
  const [tailorDocId, setTailorDocId] = useState<Id<"documents"> | null>(null);
  const [tailorTargetType, setTailorTargetType] = useState<"opportunity" | "program">("opportunity");
  const [tailorTargetId, setTailorTargetId] = useState("");
  const [tailorInstructions, setTailorInstructions] = useState("");
  const [isTailoring, setIsTailoring] = useState(false);
  const [tailorResult, setTailorResult] = useState<{
    title: string;
    diff_summary: string;
    matched_keywords: string[];
    missing_keywords: string[];
    tailored_bullets: string[];
    tailored_cv_markdown: string;
  } | null>(null);

  // Attach / Clone modal (non-AI)
  const [cloneDocId, setCloneDocId] = useState<Id<"documents"> | null>(null);
  const [cloneTargetType, setCloneTargetType] = useState<"opportunity" | "program">("opportunity");
  const [cloneTargetId, setCloneTargetId] = useState("");
  const [isCloning, setIsCloning] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<{ id: Id<"documents">; label: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredCvs = useMemo(() => {
    const list = cvDocs || [];
    if (filter === "master") return list.filter((d) => d.target_type === "master_template");
    if (filter === "tailored") return list.filter((d) => d.target_type !== "master_template");
    return list;
  }, [cvDocs, filter]);

  const activeEditDoc = useMemo(
    () => (cvDocs || []).find((d) => d._id === editDocId) || null,
    [cvDocs, editDocId]
  );

  const aiReady = Boolean(
    aiStatus &&
      (aiStatus.is_unlimited ||
        (aiStatus.platform_ai_available && aiStatus.credits_remaining > 0))
  );

  const handleFileChange = async (selected: File | null) => {
    setFile(selected);
    if (!selected) return;
    if (!title.trim()) {
      setTitle(formatTitleFromFilename(selected.name));
    }
    if (isReadableTextFile(selected)) {
      try {
        const text = (await selected.text()).slice(0, 32_000).trim();
        if (text) setCvText(text);
      } catch {
        // Ignore read error
      }
    }
  };

  const handleSaveCv = async () => {
    if (uploadMode === "file" && !file) return;
    if (uploadMode === "link" && !linkUrl.trim()) return;
    if (uploadMode === "text" && !cvText.trim()) return;

    setIsSaving(true);
    try {
      let storageId: Id<"_storage"> | undefined = undefined;
      let fileName: string | undefined = undefined;
      let mimeType: string | undefined = undefined;

      if (uploadMode === "file" && file) {
        fileName = file.name;
        mimeType = file.type || "application/octet-stream";
        const postUrl = await generateUploadUrl();
        const res = await fetch(postUrl, {
          method: "POST",
          headers: { "Content-Type": mimeType },
          body: file,
        });
        if (!res.ok) throw new Error("Failed to upload CV file.");
        const uploaded = await res.json();
        storageId = uploaded.storageId;
      }

      const derivedTitle =
        title.trim() ||
        (file ? formatTitleFromFilename(file.name) : undefined) ||
        "Master CV";

      await saveDocument({
        type: "cv",
        target_type: "master_template",
        storage_id: storageId,
        external_url: uploadMode === "link" ? linkUrl.trim() : undefined,
        title: derivedTitle,
        file_name: fileName,
        mime_type: mimeType,
        extracted_text: cvText.trim() || undefined,
        is_primary: setAsPrimary,
      });

      setTitle("");
      setFile(null);
      setLinkUrl("");
      setCvText("");
      toast.success(`Saved "${derivedTitle}" to your CV library.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save CV.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunAnalyze = async (
    docId: Id<"documents">,
    allowUnredactedImage = false
  ) => {
    setAnalyzingId(String(docId));
    try {
      const res = await analyzeCvDocument({
        documentId: docId,
        allowUnredactedImage,
      });
      setImageConfirmDocId(null);
      const piiNote =
        res.piiScrubbedCount > 0
          ? ` · ${res.piiScrubbedCount} private item${res.piiScrubbedCount === 1 ? "" : "s"} stripped before AI`
          : "";
      toast.success(
        `AI analyzed "${res.recommended_title}" (${res.skills.length} skills extracted${piiNote}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "AI CV analysis failed.";
      if (msg.includes("UNREDACTED_IMAGE_CONFIRM_REQUIRED")) {
        setImageConfirmDocId(docId);
      } else {
        toast.error(msg);
      }
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleSyncToProfile = async (docId: Id<"documents">) => {
    setSyncingId(String(docId));
    try {
      const res = await syncProfileFromCv({ id: docId });
      toast.success(`Synced skills to Profile Settings (${res.keywordCount} total keywords).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sync skills to profile.");
    } finally {
      setSyncingId(null);
    }
  };

  const handleOpenEdit = (doc: NonNullable<typeof cvDocs>[number]) => {
    setEditDocId(doc._id);
    setEditTitle(doc.title || doc.file_name || `CV v${doc.version}`);
    setEditText(doc.extracted_text || "");
    setEditDiffSummary(doc.diff_summary || "");
  };

  const handleSaveEdit = async () => {
    if (!editDocId) return;
    setIsUpdating(true);
    try {
      await updateDocument({
        id: editDocId,
        title: editTitle,
        extracted_text: editText,
        diff_summary: editDiffSummary,
      });
      toast.success("CV details updated.");
      setEditDocId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update CV.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSetPrimary = async (docId: Id<"documents">) => {
    try {
      await updateDocument({ id: docId, is_primary: true });
      toast.success("Marked as your Primary Master CV.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to set primary CV.");
    }
  };

  const handleRunTailor = async () => {
    if (!tailorDocId || !tailorTargetId) return;
    setIsTailoring(true);
    setTailorResult(null);
    try {
      const res = await tailorCvForTarget({
        documentId: tailorDocId,
        target_type: tailorTargetType,
        target_id: tailorTargetId,
        customInstructions: tailorInstructions.trim() || undefined,
      });
      setTailorResult(res);
      const piiNote =
        res.piiScrubbedCount > 0
          ? ` (${res.piiScrubbedCount} private item${res.piiScrubbedCount === 1 ? "" : "s"} stripped before AI)`
          : "";
      toast.success(`Saved tailored CV "${res.title}"${piiNote}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI CV tailoring failed.");
    } finally {
      setIsTailoring(false);
    }
  };

  const handleCloneMaster = async () => {
    if (!cloneDocId || !cloneTargetId) return;
    setIsCloning(true);
    try {
      await cloneMasterTemplate({
        master_document_id: cloneDocId,
        target_type: cloneTargetType,
        target_id: cloneTargetId,
      });
      toast.success("Cloned CV onto selected application.");
      setCloneDocId(null);
      setCloneTargetId("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to attach CV.");
    } finally {
      setIsCloning(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteDocument({ id: deleteTarget.id });
      toast.success(`Deleted "${deleteTarget.label}".`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete CV.");
    } finally {
      setIsDeleting(false);
    }
  };

  const downloadMarkdown = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase() || "cv"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & AI Cred System Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span>Master CVs &amp; AI Resume Studio</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Upload, edit, and organize your CVs—then let Launchpad AI extract skills or tailor versions for any role or grad program.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-secondary text-muted-foreground border border-border/60"
            title="Names, emails, phone numbers, addresses, LinkedIn URLs, DOBs, IDs, and secret tokens are stripped before sending text to AI"
          >
            <ShieldCheck className="h-3 w-3 text-emerald-500" />
            <span>PII Stripped Before AI</span>
          </span>
          {aiStatus && (
            <Link
              href="/settings"
              className={cn(
                "inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-colors",
                aiReady
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/15"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25 hover:bg-amber-500/15"
              )}
              title="Manage AI credits or API key in Settings"
            >
              {aiStatus.is_unlimited ? (
                <>
                  <KeyRound className="h-3 w-3" />
                  <span>BYOK Active ({aiStatus.byok_provider})</span>
                </>
              ) : aiStatus.platform_ai_available ? (
                <>
                  <Coins className="h-3 w-3" />
                  <span>
                    {aiStatus.credits_remaining}/{aiStatus.credits_total_included} AI Credits
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3 w-3" />
                  <span>Configure AI Key in Settings</span>
                </>
              )}
            </Link>
          )}
        </div>
      </div>

      {/* Upload / Create Master CV Card */}
      <div className="bg-card border border-border/60 rounded-xl p-4 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex bg-secondary/50 rounded-md p-1">
            {(
              [
                { id: "file", label: "Upload File", icon: Upload },
                { id: "text", label: "Paste CV Text", icon: Edit3 },
                { id: "link", label: "Cloud Link", icon: LinkIcon },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setUploadMode(id)}
                className={cn(
                  "px-3 py-1 text-xs font-medium rounded flex items-center gap-1.5 transition-colors",
                  uploadMode === id
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3 w-3" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={setAsPrimary}
              onChange={(e) => setSetAsPrimary(e.target.checked)}
              className="rounded border-border"
            />
            <span>Set as Primary CV</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <Input
            placeholder="CV Title (e.g. ML Systems CV 2026)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-9 text-xs bg-background"
          />
          {uploadMode === "file" ? (
            <Input
              type="file"
              accept=".pdf,.doc,.docx,.txt,.md,.tex,.png,.jpg,.jpeg,.webp"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              className="h-9 text-xs md:col-span-2 cursor-pointer"
            />
          ) : uploadMode === "link" ? (
            <Input
              type="url"
              placeholder="https://docs.google.com/... or Overleaf link"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className="h-9 text-xs md:col-span-2 bg-background"
            />
          ) : (
            <div className="md:col-span-2 text-xs text-muted-foreground flex items-center px-2">
              Paste Markdown or plain text below so AI can inspect, tag skills, and tailor versions automatically.
            </div>
          )}
        </div>

        {(uploadMode === "text" || uploadMode === "file" || cvText) && (
          <Textarea
            rows={uploadMode === "text" ? 6 : 3}
            placeholder={
              uploadMode === "file"
                ? "Optional: paste CV text here too (auto-filled for .txt/.md/.tex files) so AI can analyze and tailor PDFs/DOCX immediately..."
                : "Paste your full CV / resume text or Markdown here..."
            }
            value={cvText}
            onChange={(e) => setCvText(e.target.value)}
            className="text-xs bg-background font-mono"
          />
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            {file
              ? `Selected: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`
              : "Supports PDF, DOCX, TXT/MD/LaTeX, PNG/JPG exports, or cloud links"}
          </span>
          <Button
            type="button"
            size="sm"
            disabled={
              isSaving ||
              (uploadMode === "file" && !file) ||
              (uploadMode === "link" && !linkUrl.trim()) ||
              (uploadMode === "text" && !cvText.trim())
            }
            onClick={handleSaveCv}
            className="h-8 text-xs gap-1.5"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            <span>{isSaving ? "Saving CV..." : "Save Master CV"}</span>
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 bg-secondary/40 p-1 rounded-lg">
          {(
            [
              { id: "all", label: `All CVs (${(cvDocs || []).length})` },
              {
                id: "master",
                label: `Master (${(cvDocs || []).filter((d) => d.target_type === "master_template").length})`,
              },
              {
                id: "tailored",
                label: `Application Versions (${(cvDocs || []).filter((d) => d.target_type !== "master_template").length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                filter === tab.id
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* CV Cards Grid */}
      {!cvDocs ? (
        <div className="text-xs text-muted-foreground py-4">Loading CV library...</div>
      ) : filteredCvs.length === 0 ? (
        <div className="bg-card border border-dashed border-border/60 rounded-xl p-8 text-center text-xs text-muted-foreground">
          No CVs in this view yet. Upload a PDF/file or paste CV text above to unlock AI skill extraction and job-specific CV tailoring.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCvs.map((doc) => {
            const safeUrl = toSafeExternalUrl(doc.file_url);
            const displayName = doc.title || doc.file_name || `CV v${doc.version}`;
            const isAnalyzing = analyzingId === String(doc._id);
            const isSyncing = syncingId === String(doc._id);

            return (
              <div
                key={doc._id}
                className="bg-card border border-border/50 rounded-xl p-4 flex flex-col justify-between gap-3.5 shadow-2xs"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold text-foreground truncate">
                          {displayName}
                        </h3>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                          v{doc.version}
                        </span>
                        {doc.is_primary && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
                            <Star className="h-2.5 w-2.5 fill-current" />
                            Primary CV
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {doc.target_label}
                        {doc.file_name ? ` · ${doc.file_name}` : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                          title="Open stored CV file/link"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenEdit(doc)}
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        title="Inspect & Edit CV Text"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTarget({ id: doc._id, label: displayName })}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        title="Delete CV"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {doc.ai_summary ? (
                    <p className="text-xs text-muted-foreground leading-relaxed bg-secondary/30 p-2.5 rounded-lg border border-border/40">
                      {doc.ai_summary}
                    </p>
                  ) : doc.diff_summary ? (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {doc.diff_summary}
                    </p>
                  ) : null}

                  {doc.ai_skills && doc.ai_skills.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {doc.ai_skills.slice(0, 10).map((skill) => (
                        <span
                          key={skill}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20"
                        >
                          {skill}
                        </span>
                      ))}
                      {doc.ai_skills.length > 10 && (
                        <span className="text-[10px] text-muted-foreground px-1">
                          +{doc.ai_skills.length - 10} more
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="pt-2.5 border-t border-border/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isAnalyzing || !aiReady}
                      onClick={() => handleRunAnalyze(doc._id)}
                      className="h-7 px-2.5 text-xs gap-1"
                      title={
                        aiReady
                          ? "Use 1 AI credit to extract summary, skills & bullet critique"
                          : "Configure AI key or credits in Settings first"
                      }
                    >
                      {isAnalyzing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3 text-primary" />
                      )}
                      <span>{doc.ai_summary ? "Re-Analyze" : "AI Analyze"}</span>
                    </Button>

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!aiReady}
                      onClick={() => {
                        setTailorDocId(doc._id);
                        setTailorResult(null);
                        setTailorTargetId("");
                      }}
                      className="h-7 px-2.5 text-xs gap-1"
                      title="Tailor a new version of this CV for a specific role or grad program (1 credit)"
                    >
                      <Wand2 className="h-3 w-3" />
                      <span>AI Tailor</span>
                    </Button>

                    {doc.ai_skills && doc.ai_skills.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isSyncing}
                        onClick={() => handleSyncToProfile(doc._id)}
                        className="h-7 px-2 text-xs gap-1 text-emerald-600 dark:text-emerald-400"
                        title="Sync extracted CV skills to Profile Fit Scoring"
                      >
                        {isSyncing ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        <span>Sync Skills</span>
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {doc.target_type === "master_template" && !doc.is_primary && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSetPrimary(doc._id)}
                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        Set Primary
                      </Button>
                    )}
                    {doc.target_type === "master_template" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setCloneDocId(doc._id);
                          setCloneTargetId("");
                        }}
                        className="h-7 px-2 text-xs"
                      >
                        Attach
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inspect / Edit CV Dialog */}
      <Dialog
        open={Boolean(editDocId)}
        onClose={() => setEditDocId(null)}
        title="Inspect & Edit CV"
        description="Edit your CV title, notes, or text content, or review AI highlights."
        className="max-w-2xl"
      >
        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">CV Title</label>
            <Input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Notes / Diff Summary</label>
            <Input
              value={editDiffSummary}
              onChange={(e) => setEditDiffSummary(e.target.value)}
              placeholder="What changed in this version?"
              className="h-9 text-xs"
            />
          </div>

          {activeEditDoc?.ai_highlights && activeEditDoc.ai_highlights.length > 0 && (
            <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 space-y-1.5">
              <div className="text-xs font-semibold text-primary">AI Review Highlights</div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-muted-foreground">
                {activeEditDoc.ai_highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium">CV Text / Markdown</label>
              {editText && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(editText);
                      toast.success("Copied CV Markdown.");
                    }}
                    className="h-6 px-2 text-[11px] gap-1"
                  >
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => downloadMarkdown(editTitle || "cv", editText)}
                    className="h-6 px-2 text-[11px] gap-1"
                  >
                    <Download className="h-3 w-3" />
                    <span>.md</span>
                  </Button>
                </div>
              )}
            </div>
            <Textarea
              rows={10}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              placeholder="Paste or edit CV text here..."
              className="text-xs font-mono"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditDocId(null)}>
              Cancel
            </Button>
            <Button size="sm" disabled={isUpdating} onClick={handleSaveEdit}>
              {isUpdating ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* AI Tailor CV Dialog */}
      <Dialog
        open={Boolean(tailorDocId)}
        onClose={() => setTailorDocId(null)}
        title="AI Tailor CV to Role or Program"
        description="Consumes 1 AI credit via Launchpad's AI cred system to create a tailored version linked to your target application."
        className="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="text-xs font-medium block mb-1">Track</label>
              <Select
                value={tailorTargetType}
                onChange={(e) => {
                  setTailorTargetType(e.target.value as "opportunity" | "program");
                  setTailorTargetId("");
                }}
                className="h-9 text-xs"
              >
                <option value="opportunity">Industry Role</option>
                <option value="program">Academia Program</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium block mb-1">
                {tailorTargetType === "opportunity" ? "Target Opportunity" : "Target Program"}
              </label>
              <Select
                value={tailorTargetId}
                onChange={(e) => setTailorTargetId(e.target.value)}
                className="h-9 text-xs"
              >
                <option value="">Select destination...</option>
                {tailorTargetType === "opportunity"
                  ? (opportunities || []).map((opp) => (
                      <option key={opp._id} value={opp._id}>
                        {opp.title}
                        {opp.organization ? ` @ ${opp.organization.name}` : ""}
                      </option>
                    ))
                  : (programs || []).map((prog) => (
                      <option key={prog._id} value={prog._id}>
                        {prog.program_name} — {prog.university}
                      </option>
                    ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">
              Optional Instructions
            </label>
            <Input
              placeholder="e.g. Emphasize distributed systems project and keep summary crisp"
              value={tailorInstructions}
              onChange={(e) => setTailorInstructions(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          {tailorResult && (
            <div className="p-4 rounded-xl bg-secondary/20 border border-border/60 space-y-3 max-h-80 overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Saved: {tailorResult.title}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    downloadMarkdown(tailorResult.title, tailorResult.tailored_cv_markdown)
                  }
                  className="h-7 px-2 text-xs gap-1"
                >
                  <Download className="h-3 w-3" />
                  <span>Download .md</span>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{tailorResult.diff_summary}</p>
              {tailorResult.missing_keywords.length > 0 && (
                <div className="text-xs">
                  <span className="font-semibold text-amber-500">Missing target keywords: </span>
                  <span className="text-muted-foreground">
                    {tailorResult.missing_keywords.join(", ")}
                  </span>
                </div>
              )}
              {tailorResult.tailored_bullets.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-xs">
                  {tailorResult.tailored_bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setTailorDocId(null)}>
              Close
            </Button>
            <Button
              size="sm"
              disabled={isTailoring || !tailorTargetId}
              onClick={handleRunTailor}
              className="gap-1.5"
            >
              {isTailoring ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              <span>{isTailoring ? "Tailoring CV..." : "Tailor CV (1 Credit)"}</span>
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Attach / Clone CV Dialog */}
      <Dialog
        open={Boolean(cloneDocId)}
        onClose={() => setCloneDocId(null)}
        title="Attach Master CV to Application"
        description="Clone a versioned copy onto any Industry Opportunity or Academia Program."
        className="max-w-md"
      >
        <div className="space-y-4">
          <Select
            value={cloneTargetType}
            onChange={(e) => {
              setCloneTargetType(e.target.value as "opportunity" | "program");
              setCloneTargetId("");
            }}
            className="h-9 text-xs"
          >
            <option value="opportunity">Industry Role</option>
            <option value="program">Academia Program</option>
          </Select>

          <Select
            value={cloneTargetId}
            onChange={(e) => setCloneTargetId(e.target.value)}
            className="h-9 text-xs"
          >
            <option value="">Select destination...</option>
            {cloneTargetType === "opportunity"
              ? (opportunities || []).map((opp) => (
                  <option key={opp._id} value={opp._id}>
                    {opp.title}
                    {opp.organization ? ` @ ${opp.organization.name}` : ""}
                  </option>
                ))
              : (programs || []).map((prog) => (
                  <option key={prog._id} value={prog._id}>
                    {prog.program_name} — {prog.university}
                  </option>
                ))}
          </Select>

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setCloneDocId(null)}>
              Cancel
            </Button>
            <Button size="sm" disabled={isCloning || !cloneTargetId} onClick={handleCloneMaster}>
              {isCloning ? "Attaching..." : "Attach CV"}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete CV Version"
        description={`Delete "${deleteTarget?.label || ""}"? This removes the document record and any unreferenced uploaded file.`}
        className="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={isDeleting}
            onClick={handleDelete}
          >
            {isDeleting ? "Deleting..." : "Delete CV"}
          </Button>
        </div>
      </Dialog>

      {/* Unredacted Image Privacy Confirmation Dialog */}
      <Dialog
        open={Boolean(imageConfirmDocId)}
        onClose={() => setImageConfirmDocId(null)}
        title="Image Privacy Notice"
        description="Uploaded PNG/JPG CV images cannot be automatically scrubbed of names, emails, or phone numbers before being sent to AI Vision. For full PII redaction, paste the CV text or upload a .txt / .md / .tex file instead."
        className="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => setImageConfirmDocId(null)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={Boolean(analyzingId)}
            onClick={() => imageConfirmDocId && handleRunAnalyze(imageConfirmDocId, true)}
          >
            {analyzingId ? "Analyzing..." : "Analyze Image Anyway"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

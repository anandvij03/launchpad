"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useRouter } from "next/navigation";
import {
  FileText,
  Plus,
  Trash2,
  Edit2,
  Check,
  ExternalLink,
  ChevronDown,
  Sparkles,
  Layers,
  ArrowRight,
  BookOpen,
  Copy,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "@/components/ui/dialog";
import { cn, toSafeExternalUrl } from "@/lib/utils";

export function ProgramSoPCard({
  programId,
  programDetails,
}: {
  programId: Id<"programs">;
  programDetails: any;
}) {
  const router = useRouter();
  const updateProgram = useWorkspaceMutation(api.programs.update);
  const docs = useWorkspaceQuery(api.documents.listByTarget, {
    target_type: "program",
    target_id: programId,
  });
  const drafts = useWorkspaceQuery(api.sopDrafts.listByProgram, {
    program_id: programId,
  });
  const saveDocument = useWorkspaceMutation(api.documents.saveDocument);
  const deleteDocument = useWorkspaceMutation(api.documents.deleteDocument);
  const deleteDraft = useWorkspaceMutation(api.sopDrafts.deleteDraft);
  const duplicateDraft = useWorkspaceMutation(api.sopDrafts.duplicateDraft);

  const [isEditingPrompts, setIsEditingPrompts] = useState(false);
  const [prompts, setPrompts] = useState<
    { type: string; prompt: string; word_limit?: number | string }[]
  >(programDetails?.sop_prompts || []);

  const [newDocUrl, setNewDocUrl] = useState("");

  // Draft Management State
  const [deleteDraftModalOpen, setDeleteDraftModalOpen] = useState(false);
  const [draftToDelete, setDraftToDelete] = useState<{ id: Id<"essay_drafts">; title: string } | null>(null);
  const [isDeletingDraft, setIsDeletingDraft] = useState(false);
  const [isDuplicatingDraft, setIsDuplicatingDraft] = useState(false);

  const handleDuplicateDraft = async (e: React.MouseEvent, id: Id<"essay_drafts">) => {
    e.stopPropagation();
    setIsDuplicatingDraft(true);
    try {
      await duplicateDraft({ id });
    } catch (err) {
      console.error("Duplicate failed", err);
    } finally {
      setIsDuplicatingDraft(false);
    }
  };

  const handlePromptDeleteDraft = (e: React.MouseEvent, draft: any) => {
    e.stopPropagation();
    setDraftToDelete({ id: draft._id, title: draft.title });
    setDeleteDraftModalOpen(true);
  };

  const handleConfirmDeleteDraft = async () => {
    if (!draftToDelete) return;
    setIsDeletingDraft(true);
    try {
      await deleteDraft({ id: draftToDelete.id });
    } catch (err) {
      console.error("Delete draft failed", err);
    } finally {
      setIsDeletingDraft(false);
      setDeleteDraftModalOpen(false);
      setDraftToDelete(null);
    }
  };

  const handleAddPrompt = () => {
    setPrompts([...prompts, { type: "SoP", prompt: "" }]);
  };

  const handleUpdatePrompt = (index: number, field: string, value: any) => {
    const updated = [...prompts];
    updated[index] = { ...updated[index], [field]: value };
    setPrompts(updated);
  };

  const handleRemovePrompt = (index: number) => {
    const updated = [...prompts];
    updated.splice(index, 1);
    setPrompts(updated);
  };

  const handleSavePrompts = async () => {
    await updateProgram({
      id: programId,
      sop_prompts: prompts,
    });
    setIsEditingPrompts(false);
  };

  const handleAddDoc = async () => {
    if (!newDocUrl.trim()) return;
    await saveDocument({
      type: "sop",
      target_type: "program",
      target_id: programId as string,
      external_url: newDocUrl,
    });
    setNewDocUrl("");
  };

  // Filter docs for SoP specifically (just in case other doc types are linked)
  const sopDocs = docs?.filter((d) => d.type === "sop") || [];

  return (
    <section className="bg-card border border-border/50 rounded-xl p-6 shadow-2xs space-y-6">
      {/* Card Header with SOP Studio CTA */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <FileText className="h-5 w-5 text-academia" />
            Statement of Purpose & Essays
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Plan, deconstruct prompts, outline with AI, and draft university-specific essays.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isEditingPrompts && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPrompts(programDetails?.sop_prompts || []);
                setIsEditingPrompts(true);
              }}
              className="h-8 text-xs"
            >
              <Edit2 className="h-3.5 w-3.5 mr-1.5" /> Edit Prompts
            </Button>
          )}

          <Button
            size="sm"
            onClick={() => router.push(`/academia/${programId}/sop`)}
            className="h-8 text-xs bg-academia hover:bg-academia/90 text-white font-medium shadow-xs"
          >
            <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Open SOP Studio
          </Button>
        </div>
      </div>

      {/* Inbuilt SOP Studio Drafts Showcase */}
      <div className="bg-secondary/10 border border-border/60 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-academia" />
            Studio Drafts & Outlines ({drafts?.length || 0})
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(`/academia/${programId}/sop`)}
            className="text-xs h-7 text-academia hover:text-academia hover:bg-academia/10 p-1 font-medium"
          >
            Studio Workspace <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </div>

        {drafts === undefined ? (
          <div className="animate-pulse h-16 bg-secondary/20 rounded-lg" />
        ) : drafts.length === 0 ? (
          <div className="p-4 rounded-lg border border-dashed border-border/80 bg-background/50 text-center space-y-2">
            <p className="text-xs text-muted-foreground">
              No drafts created yet for this program. Deconstruct the prompt and generate a structured 4-section outline in the SOP Studio.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => router.push(`/academia/${programId}/sop`)}
              className="text-xs border-academia/40 text-academia hover:bg-academia/10"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Start First Draft in Studio
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {drafts.map((d: any) => {
              const words =
                d.mode === "structured"
                  ? d.sections.reduce(
                      (acc: number, s: any) =>
                        acc +
                        (s.content?.trim()
                          ? s.content.trim().split(/\s+/).filter(Boolean).length
                          : 0),
                      0
                    )
                  : d.content?.trim()
                  ? d.content.trim().split(/\s+/).filter(Boolean).length
                  : 0;
              const limit = d.target_word_count || 1000;
              const percent = Math.min(100, Math.round((words / limit) * 100));

              return (
                <div
                  key={d._id}
                  onClick={() =>
                    router.push(
                      `/academia/${programId}/sop?draft=${d._id}&prompt=${d.prompt_index ?? 0}`
                    )
                  }
                  className="p-3.5 rounded-lg border border-border/50 bg-background hover:border-academia/50 cursor-pointer transition-all space-y-2 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-sm text-foreground group-hover:text-academia transition-colors">
                        {d.title}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        {d.essay_type} • v{d.version}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full bg-secondary text-muted-foreground capitalize">
                        {d.status}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => handleDuplicateDraft(e, d._id)}
                        disabled={isDuplicatingDraft}
                        className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground opacity-80 group-hover:opacity-100"
                        title="Duplicate draft revision"
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => handlePromptDeleteDraft(e, d)}
                        className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive opacity-80 group-hover:opacity-100"
                        title="Delete draft revision"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">Progress:</span>
                      <span className="font-medium text-foreground">
                        {words} / {limit} words ({percent}%)
                      </span>
                    </div>
                    <div className="w-full bg-secondary/50 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-academia h-full rounded-full transition-all"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Prompts Section */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider">
          Essay Prompts & Requirements
        </h3>

        {isEditingPrompts ? (
          <div className="space-y-4">
            {prompts.map((p, idx) => (
              <div
                key={idx}
                className="p-4 border border-border/50 rounded-lg bg-secondary/10 space-y-3 relative"
              >
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute top-2 right-2 h-6 w-6 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                  onClick={() => handleRemovePrompt(idx)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                <div className="flex gap-4 items-center pr-8">
                  <div className="flex-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Essay Type
                    </label>
                    <Input
                      value={p.type}
                      onChange={(e) => handleUpdatePrompt(idx, "type", e.target.value)}
                      className="h-8 mt-1"
                      placeholder="e.g. Statement of Purpose, Diversity Essay"
                    />
                  </div>
                  <div className="w-40">
                    <label className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                      Word / Page Limit
                    </label>
                    <Input
                      type="text"
                      value={p.word_limit || ""}
                      onChange={(e) =>
                        handleUpdatePrompt(idx, "word_limit", e.target.value || undefined)
                      }
                      className="h-8 mt-1"
                      placeholder="e.g. 500 words"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Prompt Description
                  </label>
                  <Textarea
                    value={p.prompt}
                    onChange={(e) => handleUpdatePrompt(idx, "prompt", e.target.value)}
                    className="mt-1 min-h-[80px]"
                    placeholder="Paste the prompt text here..."
                  />
                </div>
              </div>
            ))}

            <div className="flex justify-between items-center pt-2">
              <Button variant="outline" size="sm" onClick={handleAddPrompt}>
                <Plus className="h-4 w-4 mr-2" /> Add Another Essay
              </Button>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setIsEditingPrompts(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="bg-academia text-white hover:bg-academia/90"
                  onClick={handleSavePrompts}
                >
                  <Check className="h-4 w-4 mr-2" /> Save Prompts
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {programDetails?.sop_prompts && programDetails.sop_prompts.length > 0 ? (
              programDetails.sop_prompts.map((p: any, idx: number) => (
                <details
                  key={idx}
                  className="group border border-border/50 rounded-lg bg-secondary/5 overflow-hidden"
                >
                  <summary className="p-4 flex justify-between items-center cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-secondary/10 transition-colors">
                    <div className="flex items-center gap-3">
                      <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:-rotate-180" />
                      <h4 className="font-semibold text-sm">{p.type}</h4>
                    </div>
                    {p.word_limit && (
                      <span className="text-xs font-medium bg-academia/10 text-academia px-2 py-0.5 rounded-full">
                        {p.word_limit}
                        {String(p.word_limit).match(/^\d+$/) ? " words" : ""}
                      </span>
                    )}
                  </summary>
                  <div className="px-4 pb-4 pt-1 border-t border-border/50">
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-2">
                      {p.prompt}
                    </p>
                    <div className="mt-3 pt-2 border-t border-border/30 flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => router.push(`/academia/${programId}/sop?prompt=${idx}`)}
                        className="text-xs h-7 text-academia border-academia/40 hover:bg-academia/10"
                      >
                        <Sparkles className="h-3 w-3 mr-1" /> Write {p.type} in Studio
                      </Button>
                    </div>
                  </div>
                </details>
              ))
            ) : (
              <div className="text-sm text-muted-foreground italic p-4 border border-border/50 border-dashed rounded-lg text-center">
                No essay prompts added yet. Click 'Edit Prompts' to add them.
              </div>
            )}
          </div>
        )}
      </div>

      {/* External / Uploaded Documents Section */}
      <div className="pt-4 border-t border-border/50">
        <h3 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider">
          External Draft Links & Files
        </h3>

        <div className="space-y-3">
          {docs === undefined ? (
            <div className="animate-pulse h-12 bg-secondary/10 rounded-md" />
          ) : sopDocs.length === 0 ? (
            <p className="text-xs text-muted-foreground italic py-1">
              No external Google Docs or files linked yet.
            </p>
          ) : (
            sopDocs.map((doc) => (
              <div
                key={doc._id}
                className="p-3 bg-secondary/10 border border-border/50 rounded-md flex justify-between items-center"
              >
                <div>
                  <p className="font-medium text-sm">Statement of Purpose Draft</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Version {doc.version}</p>
                </div>
                <div className="flex items-center gap-2">
                  {toSafeExternalUrl(doc.file_url) && (
                    <a
                      href={toSafeExternalUrl(doc.file_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                    onClick={() => deleteDocument({ id: doc._id })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}

          <div className="flex gap-2 mt-2">
            <Input
              placeholder="Google Docs Link or File URL..."
              value={newDocUrl}
              onChange={(e) => setNewDocUrl(e.target.value)}
              className="h-9 text-xs flex-1"
            />
            <Button
              size="sm"
              className="h-9 bg-secondary text-foreground hover:bg-secondary/80 text-xs"
              onClick={handleAddDoc}
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Link External File
            </Button>
          </div>
        </div>
      </div>

      {/* Delete Draft Confirmation Dialog */}
      <Dialog
        open={deleteDraftModalOpen}
        onClose={() => {
          if (!isDeletingDraft) {
            setDeleteDraftModalOpen(false);
            setDraftToDelete(null);
          }
        }}
        title="Delete Essay Draft"
        description="This will permanently delete this draft revision and its saved storyboard sections or continuous prose."
      >
        <div className="space-y-4 py-2">
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Are you sure you want to delete this draft revision?</p>
              <p className="mt-1 text-muted-foreground">
                <strong className="text-foreground">{draftToDelete?.title}</strong> will be permanently removed.
              </p>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={isDeletingDraft}
              onClick={() => {
                setDeleteDraftModalOpen(false);
                setDraftToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={isDeletingDraft}
              className="text-xs gap-1.5"
              onClick={handleConfirmDeleteDraft}
            >
              {isDeletingDraft ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Delete Draft
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}

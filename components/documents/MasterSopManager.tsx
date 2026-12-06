"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useRouter } from "next/navigation";
import {
  FileText,
  Plus,
  Sparkles,
  Layers,
  ArrowRight,
  Copy,
  BookOpen,
  Check,
  Building,
  Edit2,
  Trash2,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function MasterSopManager() {
  const router = useRouter();
  const masterTemplates = useWorkspaceQuery(api.sopDrafts.listMasterTemplates, {});
  const programs = useWorkspaceQuery(api.programs.listWithOrg, {});
  const createDraft = useWorkspaceMutation(api.sopDrafts.createDraft);
  const cloneFromMaster = useWorkspaceMutation(api.sopDrafts.cloneFromMaster);
  const deleteDraft = useWorkspaceMutation(api.sopDrafts.deleteDraft);
  const duplicateDraft = useWorkspaceMutation(api.sopDrafts.duplicateDraft);
  const updateDraftMeta = useWorkspaceMutation(api.sopDrafts.updateDraftMeta);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState("Statement of Purpose");
  const [newTargetWords, setNewTargetWords] = useState("1000");

  // Edit Modal State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTemplateId, setEditTemplateId] = useState<Id<"essay_drafts"> | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editType, setEditType] = useState("Statement of Purpose");
  const [editTargetWords, setEditTargetWords] = useState("1000");

  // Delete Modal State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [templateToDelete, setTemplateToDelete] = useState<{ id: Id<"essay_drafts">; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Duplicating State
  const [isDuplicating, setIsDuplicating] = useState(false);

  // Clone Modal State
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [selectedMasterId, setSelectedMasterId] = useState<Id<"essay_drafts"> | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<string>("");
  const [isCloning, setIsCloning] = useState(false);

  const handleOpenEdit = (template: any) => {
    setEditTemplateId(template._id);
    setEditTitle(template.title);
    setEditType(template.essay_type || "Statement of Purpose");
    setEditTargetWords(String(template.target_word_count || 1000));
    setEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editTemplateId || !editTitle.trim()) return;
    try {
      await updateDraftMeta({
        id: editTemplateId,
        title: editTitle.trim(),
        essay_type: editType,
        target_word_count: parseInt(editTargetWords, 10) || 1000,
      });
      setEditModalOpen(false);
      setEditTemplateId(null);
    } catch (e) {
      console.error("Edit failed", e);
    }
  };

  const handleDuplicate = async (id: Id<"essay_drafts">) => {
    setIsDuplicating(true);
    try {
      await duplicateDraft({ id });
    } catch (e) {
      console.error("Duplicate failed", e);
    } finally {
      setIsDuplicating(false);
    }
  };

  const handlePromptDelete = (template: any) => {
    setTemplateToDelete({ id: template._id, title: template.title });
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!templateToDelete) return;
    setIsDeleting(true);
    try {
      await deleteDraft({ id: templateToDelete.id });
    } catch (e) {
      console.error("Delete failed", e);
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setTemplateToDelete(null);
    }
  };

  const handleCreateMaster = async () => {
    if (!newTitle.trim()) return;
    const draftId = await createDraft({
      title: newTitle.trim(),
      essay_type: newType,
      target_word_count: parseInt(newTargetWords, 10) || 1000,
      mode: "structured",
    });
    setIsCreateOpen(false);
    setNewTitle("");
    router.push(`/documents/sop/${draftId}`);
  };

  const handleCloneToProgram = async () => {
    if (!selectedMasterId || !selectedProgramId) return;
    setIsCloning(true);
    try {
      const prog = programs?.find((p: any) => p._id === selectedProgramId);
      const newDraftId = await cloneFromMaster({
        master_draft_id: selectedMasterId,
        program_id: selectedProgramId as Id<"programs">,
        title: `${prog?.university || "University"} - Statement of Purpose`,
      });
      setCloneModalOpen(false);
      router.push(`/academia/${selectedProgramId}/sop`);
    } catch (e) {
      console.error("Clone failed", e);
    } finally {
      setIsCloning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-academia" />
            Master SOP Templates & Outlines
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Maintain high-quality master essay architectures. Clone and tailor them for any shortlisted university with 1 click.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => setIsCreateOpen(true)}
          className="bg-academia hover:bg-academia/90 text-white text-xs h-8"
        >
          <Plus className="h-3.5 w-3.5 mr-1.5" /> Create Master SOP
        </Button>
      </div>

      {masterTemplates === undefined ? (
        <div className="animate-pulse h-24 bg-secondary/15 rounded-xl" />
      ) : masterTemplates.length === 0 ? (
        <div className="p-6 rounded-xl border border-dashed border-border/70 bg-card/40 text-center space-y-3">
          <Layers className="h-8 w-8 text-muted-foreground/60 mx-auto" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold">No Master Templates Yet</h4>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Create a base Master Statement of Purpose with standard research arcs that you can clone across universities.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsCreateOpen(true)}
            className="text-xs border-academia/40 text-academia hover:bg-academia/10"
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Start Master Template
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {masterTemplates.map((template: any) => {
            const wordCount =
              template.mode === "structured"
                ? template.sections.reduce(
                    (acc: number, s: any) =>
                      acc +
                      (s.content?.trim() ? s.content.trim().split(/\s+/).filter(Boolean).length : 0),
                    0
                  )
                : template.content?.trim()
                ? template.content.trim().split(/\s+/).filter(Boolean).length
                : 0;

            return (
              <div
                key={template._id}
                className="p-4 rounded-xl border border-border/60 bg-card hover:border-academia/40 transition-all space-y-3 shadow-2xs group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4
                      onClick={() => router.push(`/documents/sop/${template._id}`)}
                      className="font-semibold text-sm text-foreground group-hover:text-academia transition-colors cursor-pointer"
                    >
                      {template.title}
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {template.essay_type} • {template.sections.length} Storyboard Sections
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full bg-secondary text-muted-foreground capitalize">
                      {template.status}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenEdit(template)}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                      title="Edit template details"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDuplicate(template._id)}
                      disabled={isDuplicating}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                      title="Duplicate template"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handlePromptDelete(template)}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                      title="Delete master template"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/40">
                  <span>
                    Words: <strong className="text-foreground">{wordCount}</strong> /{" "}
                    {template.target_word_count || 1000}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedMasterId(template._id);
                        setCloneModalOpen(true);
                      }}
                      className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground"
                      title="Clone this template into a specific program"
                    >
                      <Copy className="h-3 w-3 mr-1" /> Clone to University
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => router.push(`/documents/sop/${template._id}`)}
                      className="h-7 text-xs px-2.5 text-academia border-academia/40 hover:bg-academia/10"
                    >
                      Open Studio <ArrowRight className="h-3 w-3 ml-1" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Dialog */}
      <Dialog
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Master SOP Architecture"
        description="Define a reusable master outline to clone across shortlisted universities."
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Master Title</label>
            <Input
              placeholder="e.g. Master Research SOP - Systems & Robotics"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Document Type</label>
              <Select value={newType} onValueChange={setNewType}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Statement of Purpose">Statement of Purpose</SelectItem>
                  <SelectItem value="Personal History Statement">Personal History Statement</SelectItem>
                  <SelectItem value="Diversity Essay">Diversity Essay</SelectItem>
                  <SelectItem value="Motivation Letter">Motivation Letter</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-32 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Target Words</label>
              <Input
                type="number"
                value={newTargetWords}
                onChange={(e) => setNewTargetWords(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-academia text-white hover:bg-academia/90 text-xs"
              onClick={handleCreateMaster}
            >
              Create & Open Studio
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Clone to University Dialog */}
      <Dialog
        open={cloneModalOpen}
        onClose={() => setCloneModalOpen(false)}
        title="Clone Master SOP to Program"
        description="Select which university program to clone this master template for. A fresh draft will be created with the master outline, ready for university-specific customization."
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Target Program</label>
            <Select value={selectedProgramId} onValueChange={setSelectedProgramId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Select Shortlisted Program..." />
              </SelectTrigger>
              <SelectContent>
                {programs && programs.length > 0 ? (
                  programs.map((p: any) => (
                    <SelectItem key={p._id} value={p._id}>
                      {p.university} — {p.department} ({p.degree_type})
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem value="none" disabled>
                    No programs shortlisted yet
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setCloneModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!selectedProgramId || isCloning}
              className="bg-academia text-white hover:bg-academia/90 text-xs"
              onClick={handleCloneToProgram}
            >
              {isCloning ? "Cloning..." : "Clone & Open Studio"}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Edit Master SOP Dialog */}
      <Dialog
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Master SOP Details"
        description="Update the master template title, essay type, or target word count."
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Master Title</label>
            <Input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Document Type</label>
              <Select value={editType} onValueChange={setEditType}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Statement of Purpose">Statement of Purpose</SelectItem>
                  <SelectItem value="Personal History Statement">Personal History Statement</SelectItem>
                  <SelectItem value="Diversity Essay">Diversity Essay</SelectItem>
                  <SelectItem value="Motivation Letter">Motivation Letter</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-32 space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Target Words</label>
              <Input
                type="number"
                value={editTargetWords}
                onChange={(e) => setEditTargetWords(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!editTitle.trim()}
              className="bg-academia text-white hover:bg-academia/90 text-xs"
              onClick={handleSaveEdit}
            >
              Save Changes
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Master SOP Confirmation Dialog */}
      <Dialog
        open={deleteModalOpen}
        onClose={() => {
          if (!isDeleting) {
            setDeleteModalOpen(false);
            setTemplateToDelete(null);
          }
        }}
        title="Delete Master Template"
        description="This will permanently delete this master SOP template. Program drafts already cloned from it will not be affected."
      >
        <div className="space-y-4 py-2">
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Are you sure you want to delete this master template?</p>
              <p className="mt-1 text-muted-foreground">
                <strong className="text-foreground">{templateToDelete?.title}</strong> will be permanently removed.
              </p>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={isDeleting}
              onClick={() => {
                setDeleteModalOpen(false);
                setTemplateToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={isDeleting}
              className="text-xs gap-1.5"
              onClick={handleConfirmDelete}
            >
              {isDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Delete Template
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

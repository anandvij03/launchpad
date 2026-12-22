"use client";

import { useState, useEffect, useRef, useCallback, useMemo, type SetStateAction } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  FileText,
  Sparkles,
  GraduationCap,
  Save,
  Check,
  ChevronDown,
  Layers,
  Edit3,
  Edit2,
  Copy,
  Plus,
  Trash2,
  SlidersHorizontal,
  AlertTriangle,
  Loader2,
  Clock,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SopOutliner, SopSection } from "./SopOutliner";
import { SopEditor } from "./SopEditor";
import { SopFacultyRail } from "./SopFacultyRail";
import { SopAiAssistant } from "./SopAiAssistant";
import { cn } from "@/lib/utils";

interface SopStudioProps {
  programId?: Id<"programs">;
  initialDraftId?: Id<"essay_drafts">;
}

export function SopStudio({ programId, initialDraftId }: SopStudioProps) {
  const router = useRouter();

  // Queries
  const program = useWorkspaceQuery(
    api.programs.getWithDetails,
    programId ? { id: programId } : "skip"
  );
  const drafts = useWorkspaceQuery(
    api.sopDrafts.listByProgram,
    programId ? { program_id: programId } : "skip"
  );
  const masterTemplates = useWorkspaceQuery(api.sopDrafts.listMasterTemplates, {});
  const userSettings = useWorkspaceQuery(api.ai.getUserSettings, {});

  // Mutations
  const createDraft = useWorkspaceMutation(api.sopDrafts.createDraft);
  const saveDraftMutation = useWorkspaceMutation(api.sopDrafts.saveDraft);
  const deleteDraftMutation = useWorkspaceMutation(api.sopDrafts.deleteDraft);
  const duplicateDraftMutation = useWorkspaceMutation(api.sopDrafts.duplicateDraft);
  const updateDraftMetaMutation = useWorkspaceMutation(api.sopDrafts.updateDraftMeta);
  const updateProgram = useWorkspaceMutation(api.programs.update);

  // Available Prompts Resolution
  const availablePrompts = useMemo(
    () =>
      program?.sop_prompts && program.sop_prompts.length > 0
        ? program.sop_prompts
        : [
            {
              type: "Statement of Purpose",
              prompt: "Standard Academic Statement of Purpose",
              word_limit: 1000,
            },
          ],
    [program]
  );

  const searchParams = useSearchParams();
  const promptParam = searchParams.get("prompt");
  const initialPromptIdx = promptParam ? parseInt(promptParam, 10) : 0;

  // Active Prompt Selection (Tab)
  const [promptTabOverride, setPromptTabOverride] = useState<{
    draftId: string;
    promptIdx: number;
  } | null>(null);
  const [rawSelectedPromptIdx, setRawSelectedPromptIdx] = useState<number>(
    !isNaN(initialPromptIdx) && initialPromptIdx >= 0 ? initialPromptIdx : 0
  );

  // Active Draft Selection
  const [selectedDraftId, setSelectedDraftId] = useState<Id<"essay_drafts"> | null>(
    initialDraftId || null
  );

  // Determine active prompt & drafts cleanly without synchronous setState-in-effect
  const tempSelectedPromptIdx = rawSelectedPromptIdx;
  const currentPromptDrafts = useMemo(() => {
    const promptObj = availablePrompts[tempSelectedPromptIdx] || availablePrompts[0];
    return (drafts || []).filter((d: any) => {
      if (d.prompt_index !== undefined) {
        return d.prompt_index === tempSelectedPromptIdx;
      }
      return d.essay_type?.toLowerCase() === promptObj?.type?.toLowerCase();
    });
  }, [drafts, availablePrompts, tempSelectedPromptIdx]);

  const activeDraftId = useMemo(() => {
    if (selectedDraftId && currentPromptDrafts.some((d: any) => d._id === selectedDraftId)) {
      return selectedDraftId;
    }
    return currentPromptDrafts[0]?._id ?? initialDraftId ?? null;
  }, [selectedDraftId, currentPromptDrafts, initialDraftId]);
  const setActiveDraftId = setSelectedDraftId;

  const activeDraft = useWorkspaceQuery(
    api.sopDrafts.getDraft,
    activeDraftId ? { id: activeDraftId } : "skip"
  );

  const selectedPromptIdx =
    activeDraft?.prompt_index !== undefined &&
    activeDraft.prompt_index < availablePrompts.length &&
    promptTabOverride?.draftId === String(activeDraft._id)
      ? promptTabOverride.promptIdx
      : rawSelectedPromptIdx;
  const setSelectedPromptIdx = useCallback(
    (idx: number) => {
      setRawSelectedPromptIdx(idx);
      if (activeDraft?._id) {
        setPromptTabOverride({ draftId: String(activeDraft._id), promptIdx: idx });
      }
    },
    [activeDraft]
  );
  const activePrompt = availablePrompts[selectedPromptIdx] || availablePrompts[0];

  // Local working edits overlay keyed by activeDraft._id (avoids cascading setState-in-effect)
  type DraftStatus = "brainstorming" | "outlining" | "drafting" | "reviewing" | "final";
  const [draftEdits, setDraftEdits] = useState<{
    draftId: string | null;
    mode?: "structured" | "freeform";
    sections?: SopSection[];
    content?: string;
    status?: DraftStatus;
    targetWordCount?: number;
  }>({ draftId: null });

  const activeKey = activeDraft?._id ? String(activeDraft._id) : null;
  const currentOverlay = draftEdits.draftId === activeKey ? draftEdits : null;

  const mode: "structured" | "freeform" =
    currentOverlay?.mode ?? activeDraft?.mode ?? "structured";
  const sections: SopSection[] = useMemo(
    () => currentOverlay?.sections ?? activeDraft?.sections ?? [],
    [currentOverlay?.sections, activeDraft?.sections]
  );
  const content: string = currentOverlay?.content ?? activeDraft?.content ?? "";
  const status: DraftStatus =
    currentOverlay?.status ?? activeDraft?.status ?? "outlining";
  const targetWordCount: number =
    currentOverlay?.targetWordCount ?? activeDraft?.target_word_count ?? 1000;

  const updateOverlay = useCallback(
    (patch: {
      mode?: "structured" | "freeform";
      sections?: SetStateAction<SopSection[]>;
      content?: SetStateAction<string>;
      status?: DraftStatus;
      targetWordCount?: number;
    }) => {
      setDraftEdits((prev) => {
        const base = prev.draftId === activeKey ? prev : { draftId: activeKey };
        const baseSections = base.sections ?? activeDraft?.sections ?? [];
        const baseContent = base.content ?? activeDraft?.content ?? "";
        return {
          ...base,
          draftId: activeKey,
          ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
          ...(patch.sections !== undefined
            ? {
                sections:
                  typeof patch.sections === "function"
                    ? patch.sections(baseSections)
                    : patch.sections,
              }
            : {}),
          ...(patch.content !== undefined
            ? {
                content:
                  typeof patch.content === "function"
                    ? patch.content(baseContent)
                    : patch.content,
              }
            : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.targetWordCount !== undefined
            ? { targetWordCount: patch.targetWordCount }
            : {}),
        };
      });
    },
    [activeKey, activeDraft?.sections, activeDraft?.content]
  );

  const setMode = useCallback((v: "structured" | "freeform") => updateOverlay({ mode: v }), [updateOverlay]);
  const setSections = useCallback((v: SetStateAction<SopSection[]>) => updateOverlay({ sections: v }), [updateOverlay]);
  const setContent = useCallback((v: SetStateAction<string>) => updateOverlay({ content: v }), [updateOverlay]);
  const setStatus = useCallback((v: DraftStatus) => updateOverlay({ status: v }), [updateOverlay]);
  const setTargetWordCount = useCallback((v: number) => updateOverlay({ targetWordCount: v }), [updateOverlay]);
  const [activeSectionIdx, setActiveSectionIdx] = useState<number>(0);

  // Side panels toggle
  const [showFacultyRail, setShowFacultyRail] = useState<boolean>(true);
  const [showAiAssistant, setShowAiAssistant] = useState<boolean>(false);
  const [isPromptExpanded, setIsPromptExpanded] = useState<boolean>(false);

  // Add Prompt Modal State
  const [isAddPromptOpen, setIsAddPromptOpen] = useState(false);
  const [newPromptType, setNewPromptType] = useState("");
  const [newPromptLimit, setNewPromptLimit] = useState("500");
  const [newPromptDesc, setNewPromptDesc] = useState("");

  // Manage, Rename & Delete Drafts Modal States
  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [manageFilter, setManageFilter] = useState<"prompt" | "all">("prompt");
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [renameDraftId, setRenameDraftId] = useState<Id<"essay_drafts"> | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [draftToDelete, setDraftToDelete] = useState<{ id: Id<"essay_drafts">; title: string } | null>(null);
  const [isDeletingDraft, setIsDeletingDraft] = useState(false);
  const [isDuplicatingDraft, setIsDuplicatingDraft] = useState(false);

  // Autosave Engine State
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "unsaved">("saved");
  const [manualLastSavedTime, setManualLastSavedTime] = useState<string | null>(null);
  const lastSavedTime = manualLastSavedTime
    ? manualLastSavedTime
    : activeDraft?.updated_at
    ? new Date(activeDraft.updated_at).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  const setLastSavedTime = setManualLastSavedTime;
  const [isInitializingDraft, setIsInitializingDraft] = useState<boolean>(false);

  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isCreatingDraftRef = useRef<boolean>(false);

  // Ref to hold latest state for seamless autosave
  const latestStateRef = useRef({
    activeDraftId,
    sections,
    content,
    mode,
    status,
    targetWordCount,
  });

  useEffect(() => {
    latestStateRef.current = {
      activeDraftId,
      sections,
      content,
      mode,
      status,
      targetWordCount,
    };
  }, [activeDraftId, sections, content, mode, status, targetWordCount]);

  // Automatically initialize an initial draft when a prompt has none
  useEffect(() => {
    if (!drafts || isCreatingDraftRef.current) return;
    if (currentPromptDrafts.length > 0 || !programId || !program || initialDraftId) {
      return;
    }

    const initDraft = async () => {
      isCreatingDraftRef.current = true;
      setIsInitializingDraft(true);
      try {
        const numericLimit =
          typeof activePrompt.word_limit === "number"
            ? activePrompt.word_limit
            : parseInt(String(activePrompt.word_limit || "").replace(/[^\d]/g, ""), 10) || 1000;

        const newId = await createDraft({
          program_id: programId,
          title: `${program.university} - ${activePrompt.type} (v1)`,
          essay_type: activePrompt.type,
          prompt_index: selectedPromptIdx,
          prompt_text: activePrompt.prompt,
          word_limit: activePrompt.word_limit || 1000,
          target_word_count: numericLimit,
          mode: "structured",
          target_faculty_ids: program.advisor_ids,
        });
        setActiveDraftId(newId);
      } catch (e) {
        console.error("Failed to auto-initialize draft", e);
      } finally {
        setIsInitializingDraft(false);
        isCreatingDraftRef.current = false;
      }
    };

    initDraft();
  }, [
    drafts,
    currentPromptDrafts.length,
    selectedPromptIdx,
    program,
    activePrompt.prompt,
    activePrompt.type,
    activePrompt.word_limit,
    createDraft,
    programId,
    initialDraftId,
    setActiveDraftId,
  ]);

  // Execute Save function
  const executeSave = useCallback(async () => {
    const currentState = latestStateRef.current;
    if (!currentState.activeDraftId) return;

    setSaveStatus("saving");
    try {
      // In structured mode, assemble continuous prose from non-empty sections
      let textToSave = currentState.content;
      if (currentState.mode === "structured") {
        textToSave = currentState.sections
          .map((s) => s.content.trim())
          .filter(Boolean)
          .join("\n\n");
      }

      await saveDraftMutation({
        id: currentState.activeDraftId,
        mode: currentState.mode,
        sections: currentState.sections,
        content: textToSave,
        status: currentState.status,
        target_word_count: currentState.targetWordCount,
      });

      setSaveStatus("saved");
      setLastSavedTime(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    } catch (e) {
      console.error("Autosave failed", e);
      setSaveStatus("unsaved");
    }
  }, [saveDraftMutation, setLastSavedTime]);

  // Trigger Autosave with debounce (800ms)
  const triggerAutosave = useCallback(() => {
    setSaveStatus("unsaved");

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(() => {
      executeSave();
    }, 800);
  }, [executeSave]);

  // Manual Save handler
  const handleManualSave = useCallback(async () => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    await executeSave();
  }, [executeSave]);

  // Keyboard shortcut Ctrl+S / Cmd+S for instant save
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        handleManualSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleManualSave]);

  // Flush save on window unload if changes are unsaved
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (latestStateRef.current.activeDraftId && saveStatus === "unsaved") {
        executeSave();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus, executeSave]);

  // Handle section updates in Storyboard mode
  const handleUpdateSection = (
    index: number,
    field: keyof SopSection,
    value: any
  ) => {
    const updated = [...sections];
    updated[index] = { ...updated[index], [field]: value };
    setSections(updated);
    triggerAutosave();
  };

  const handleAddSection = () => {
    const newSec: SopSection = {
      id: `section_${Date.now()}`,
      title: `${sections.length + 1}. Additional Focus Area`,
      target_words: 200,
      notes: "Describe key supporting technical achievements, coursework, or vision.",
      content: "",
      completed: false,
    };
    const updated = [...sections, newSec];
    setSections(updated);
    setActiveSectionIdx(updated.length - 1);
    triggerAutosave();
  };

  const handleRemoveSection = (idx: number) => {
    const updated = [...sections];
    updated.splice(idx, 1);
    setSections(updated);
    setActiveSectionIdx(Math.max(0, idx - 1));
    triggerAutosave();
  };

  // Compile sections into continuous prose
  const handleSyncToContinuous = () => {
    const compiled = sections
      .map((s) => s.content.trim())
      .filter(Boolean)
      .join("\n\n");
    setContent(compiled);
    setMode("freeform");
    triggerAutosave();
  };

  // Handle continuous content change
  const handleContentChange = (val: string) => {
    setContent(val);
    triggerAutosave();
  };

  // Insert faculty mention into active section or continuous editor
  const handleInsertFacultyText = (text: string) => {
    if (mode === "structured" && sections.length > 0) {
      const activeIdx =
        activeSectionIdx >= 0 && activeSectionIdx < sections.length ? activeSectionIdx : 0;
      const currentText = sections[activeIdx].content;
      const newText = currentText ? `${currentText} ${text}` : text;
      handleUpdateSection(activeIdx, "content", newText);
    } else {
      const newText = content ? `${content} ${text}` : text;
      handleContentChange(newText);
    }
  };

  // Create new draft version for the current prompt
  const handleCreateNewVersion = async () => {
    if (!program) return;
    const numericLimit =
      typeof activePrompt.word_limit === "number"
        ? activePrompt.word_limit
        : parseInt(String(activePrompt.word_limit || "").replace(/[^\d]/g, ""), 10) || 1000;

    const nextVerNum = currentPromptDrafts.length + 1;
    const newDraftId = await createDraft({
      program_id: programId,
      title: `${program.university} - ${activePrompt.type} (v${nextVerNum})`,
      essay_type: activePrompt.type,
      prompt_index: selectedPromptIdx,
      prompt_text: activePrompt.prompt,
      word_limit: activePrompt.word_limit || 1000,
      target_word_count: numericLimit,
      mode: "structured",
      target_faculty_ids: program.advisor_ids,
    });
    setActiveDraftId(newDraftId);
  };

  // Add a new essay prompt to the program and switch to it
  const handleAddNewPrompt = async () => {
    if (!newPromptType.trim() || !program) return;

    const currentPrompts = program.sop_prompts || [];
    const updatedPrompts = [
      ...currentPrompts,
      {
        type: newPromptType.trim(),
        prompt: newPromptDesc.trim() || "Essay prompt description",
        word_limit: newPromptLimit.trim() ? newPromptLimit.trim() : 500,
      },
    ];

    await updateProgram({
      id: program._id,
      sop_prompts: updatedPrompts,
    });

    const newIdx = updatedPrompts.length - 1;
    setSelectedPromptIdx(newIdx);
    setIsAddPromptOpen(false);
    setNewPromptType("");
    setNewPromptDesc("");
    setNewPromptLimit("500");
  };

  // Duplicate active draft
  const handleDuplicateActiveDraft = async () => {
    if (!activeDraftId) return;
    setIsDuplicatingDraft(true);
    try {
      const newId = await duplicateDraftMutation({ id: activeDraftId });
      setActiveDraftId(newId);
    } catch (err) {
      console.error("Failed to duplicate draft", err);
    } finally {
      setIsDuplicatingDraft(false);
    }
  };

  // Duplicate a specific draft (from manage modal)
  const handleDuplicateDraft = async (id: Id<"essay_drafts">) => {
    setIsDuplicatingDraft(true);
    try {
      const newId = await duplicateDraftMutation({ id });
      setActiveDraftId(newId);
    } catch (err) {
      console.error("Failed to duplicate draft", err);
    } finally {
      setIsDuplicatingDraft(false);
    }
  };

  // Open Rename Modal
  const handleOpenRename = (d: { id: Id<"essay_drafts">; title: string }) => {
    setRenameDraftId(d.id);
    setRenameTitle(d.title);
    setIsRenameModalOpen(true);
  };

  // Save Rename
  const handleSaveRename = async () => {
    if (!renameDraftId || !renameTitle.trim()) return;
    try {
      await updateDraftMetaMutation({
        id: renameDraftId,
        title: renameTitle.trim(),
      });
      setIsRenameModalOpen(false);
      setRenameDraftId(null);
    } catch (err) {
      console.error("Failed to rename draft", err);
    }
  };

  // Prompt Delete Confirmation
  const handlePromptDelete = (d: { id: Id<"essay_drafts">; title: string }) => {
    setDraftToDelete(d);
    setIsDeleteModalOpen(true);
  };

  // Confirm and execute draft deletion
  const handleConfirmDelete = async () => {
    if (!draftToDelete) return;
    const idToDelete = draftToDelete.id;
    setIsDeletingDraft(true);

    try {
      await deleteDraftMutation({ id: idToDelete });

      // If active draft was the one deleted:
      if (activeDraftId === idToDelete) {
        const remaining = currentPromptDrafts.filter((d: any) => d._id !== idToDelete);
        if (remaining.length > 0) {
          setActiveDraftId(remaining[0]._id);
        } else {
          // If in Master SOP studio (no program), redirect back to /documents
          if (!programId) {
            router.push("/documents");
            return;
          }
          // In program mode, create clean revision v1 so user has a working draft
          const numericLimit =
            typeof activePrompt.word_limit === "number"
              ? activePrompt.word_limit
              : parseInt(String(activePrompt.word_limit || "").replace(/[^\d]/g, ""), 10) || 1000;

          const newId = await createDraft({
            program_id: programId,
            title: `${program?.university || "University"} - ${activePrompt.type} (v1)`,
            essay_type: activePrompt.type,
            prompt_index: selectedPromptIdx,
            prompt_text: activePrompt.prompt,
            word_limit: activePrompt.word_limit || 1000,
            target_word_count: numericLimit,
            mode: "structured",
            target_faculty_ids: program?.advisor_ids,
          });
          setActiveDraftId(newId);
        }
      }
    } catch (err) {
      console.error("Failed to delete draft", err);
    } finally {
      setIsDeletingDraft(false);
      setIsDeleteModalOpen(false);
      setDraftToDelete(null);
    }
  };

  // Calculate current words
  const currentWords =
    mode === "structured"
      ? sections.reduce(
          (acc, s) =>
            acc +
            (s.content.trim() ? s.content.trim().split(/\s+/).filter(Boolean).length : 0),
          0
        )
      : content.trim()
      ? content.trim().split(/\s+/).filter(Boolean).length
      : 0;

  const currentPromptText =
    activeDraft?.prompt_text ||
    activePrompt?.prompt ||
    "Standard Academic Statement of Purpose";
  const currentWordLimit =
    activeDraft?.word_limit || activePrompt?.word_limit || 1000;

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background">
      {/* Top Header Bar */}
      <header className="h-14 border-b border-border/50 bg-card px-4 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (programId) router.push(`/academia/${programId}`);
              else router.back();
            }}
            className="h-8 px-2 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            <span className="hidden sm:inline">Program Detail</span>
          </Button>

          <span className="text-border">/</span>

          <div className="truncate min-w-0">
            <h1 className="font-semibold text-sm truncate flex items-center gap-2">
              <span className="text-foreground">{program?.university || "University Program"}</span>
              <span className="text-xs text-muted-foreground hidden md:inline">
                ({program?.degree_type} in {program?.department})
              </span>
            </h1>
          </div>
        </div>

        {/* Right Header Actions */}
        <div className="flex items-center gap-2">
          {/* Mode Switcher */}
          <div className="flex bg-secondary/50 rounded-lg p-0.5 border border-border/50">
            <button
              onClick={() => {
                setMode("structured");
                triggerAutosave();
              }}
              className={cn(
                "px-2.5 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5",
                mode === "structured"
                  ? "bg-background text-foreground shadow-2xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Layers className="h-3 w-3 text-academia" />
              <span className="hidden sm:inline">Storyboard</span>
            </button>
            <button
              onClick={() => {
                setMode("freeform");
                triggerAutosave();
              }}
              className={cn(
                "px-2.5 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5",
                mode === "freeform"
                  ? "bg-background text-foreground shadow-2xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Edit3 className="h-3 w-3 text-academia" />
              <span className="hidden sm:inline">Continuous</span>
            </button>
          </div>

          {/* Status selector */}
          <Select
            value={status}
            onValueChange={(val: any) => {
              setStatus(val);
              triggerAutosave();
            }}
          >
            <SelectTrigger className="h-8 text-xs w-[120px] bg-background capitalize hidden md:flex">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="brainstorming">Brainstorming</SelectItem>
              <SelectItem value="outlining">Outlining</SelectItem>
              <SelectItem value="drafting">Drafting</SelectItem>
              <SelectItem value="reviewing">Reviewing</SelectItem>
              <SelectItem value="final">Final Polish</SelectItem>
            </SelectContent>
          </Select>

          {/* Autosave Status Indicator */}
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-secondary/30 border border-border/40 text-xs">
            {saveStatus === "saving" && (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-academia" />
                <span className="text-muted-foreground hidden sm:inline">Saving...</span>
              </>
            )}
            {saveStatus === "saved" && (
              <>
                <Check className="h-3 w-3 text-emerald-500" />
                <span className="text-muted-foreground text-[11px] hidden sm:inline">
                  {lastSavedTime ? `Saved ${lastSavedTime}` : "Saved"}
                </span>
              </>
            )}
            {saveStatus === "unsaved" && (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                <span className="text-amber-500 text-[11px] hidden sm:inline">Unsaved edits</span>
              </>
            )}
          </div>

          {/* Manual Save Button */}
          <Button
            size="sm"
            variant="outline"
            onClick={handleManualSave}
            disabled={saveStatus === "saving"}
            className={cn(
              "h-8 text-xs gap-1.5 font-medium",
              saveStatus === "unsaved"
                ? "border-amber-500/80 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                : "text-foreground"
            )}
            title="Save immediately (Ctrl+S)"
          >
            <Save className="h-3.5 w-3.5 text-academia" />
            <span className="hidden sm:inline">Save</span>
          </Button>

          {/* Side Rail Toggles */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setShowFacultyRail(!showFacultyRail);
              if (!showFacultyRail) setShowAiAssistant(false);
            }}
            className={cn(
              "h-8 px-2 text-xs gap-1.5",
              showFacultyRail ? "bg-academia/10 text-academia" : "text-muted-foreground"
            )}
            title="Toggle Shortlisted Faculty Context"
          >
            <GraduationCap className="h-4 w-4" />
            <span className="hidden lg:inline">Faculty</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setShowAiAssistant(!showAiAssistant);
              if (!showAiAssistant) setShowFacultyRail(false);
            }}
            className={cn(
              "h-8 px-2 text-xs gap-1.5",
              showAiAssistant ? "bg-academia/10 text-academia" : "text-muted-foreground"
            )}
            title="Toggle Admissions AI Co-Pilot"
          >
            <Sparkles className="h-4 w-4" />
            <span className="hidden lg:inline">AI Co-Pilot</span>
          </Button>
        </div>
      </header>

      {/* Prominent Multi-Essay Tabs Bar */}
      <div className="bg-secondary/10 border-b border-border/50 px-4 py-2 flex items-center justify-between gap-3 overflow-x-auto shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground shrink-0 flex items-center gap-1">
            <BookOpen className="h-3.5 w-3.5 text-academia" />
            Essay Prompts:
          </span>

          {availablePrompts.map((p, pIdx) => {
            const isSelected = selectedPromptIdx === pIdx;
            const promptDraftCount = (drafts || []).filter(
              (d: any) =>
                (d.prompt_index !== undefined && d.prompt_index === pIdx) ||
                d.essay_type?.toLowerCase() === p.type?.toLowerCase()
            ).length;

            return (
              <button
                key={pIdx}
                onClick={() => setSelectedPromptIdx(pIdx)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-2 shrink-0 border",
                  isSelected
                    ? "bg-academia text-white border-academia shadow-xs"
                    : "bg-card/80 hover:bg-card border-border/60 text-muted-foreground hover:text-foreground"
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                <span className="font-semibold">{p.type || `Essay ${pIdx + 1}`}</span>
                {p.word_limit && (
                  <span
                    className={cn(
                      "text-[10px] px-1.5 py-0.5 rounded-full font-normal",
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-secondary text-muted-foreground"
                    )}
                  >
                    {p.word_limit}w
                  </span>
                )}
                <span
                  className={cn(
                    "text-[10px] px-1.5 py-0.5 rounded-full font-bold",
                    isSelected
                      ? "bg-white/30 text-white"
                      : "bg-academia/10 text-academia"
                  )}
                  title={`${promptDraftCount} draft(s) created for this prompt`}
                >
                  {promptDraftCount}
                </span>
              </button>
            );
          })}

          {program && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAddPromptOpen(true)}
              className="h-8 text-xs px-2.5 border-dashed border-border/80 text-muted-foreground hover:text-academia hover:border-academia shrink-0"
            >
              <Plus className="h-3 w-3 mr-1" /> Add Essay Prompt
            </Button>
          )}
        </div>

        {/* Per-Essay Draft Version Switcher & Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {currentPromptDrafts.length > 0 && (
            <Select
              value={activeDraftId || ""}
              onValueChange={(val) => setActiveDraftId(val as Id<"essay_drafts">)}
            >
              <SelectTrigger className="h-8 text-xs w-[150px] sm:w-[170px] bg-background">
                <SelectValue placeholder="Select Draft Version" />
              </SelectTrigger>
              <SelectContent>
                {currentPromptDrafts.map((d: any) => (
                  <SelectItem key={d._id} value={d._id}>
                    {d.title} (v{d.version})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {activeDraft && (
            <>
              {/* Quick Rename */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  handleOpenRename({ id: activeDraft._id, title: activeDraft.title })
                }
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                title="Rename this draft"
              >
                <Edit2 className="h-3.5 w-3.5" />
              </Button>

              {/* Quick Duplicate */}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDuplicateActiveDraft}
                disabled={isDuplicatingDraft}
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                title="Duplicate this draft revision"
              >
                {isDuplicatingDraft ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-academia" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>

              {/* Quick Delete */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  handlePromptDelete({ id: activeDraft._id, title: activeDraft.title })
                }
                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                title="Delete this draft revision"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}

          {/* Manage Drafts Dialog Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsManageModalOpen(true)}
            className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground px-2.5"
            title="Manage all drafts and revisions"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Manage Drafts</span>
            <span className="px-1.5 py-0.2 rounded-full bg-secondary text-[10px] font-semibold text-foreground">
              {currentPromptDrafts.length}
            </span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleCreateNewVersion}
            className="h-8 text-xs text-muted-foreground hover:text-foreground px-2"
            title="Create another draft revision for this essay prompt"
          >
            <Plus className="h-3 w-3 mr-1" /> New Revision
          </Button>
        </div>
      </div>

      {/* Main Studio Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Center Writing Workspace */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Collapsible Prompt Description Banner */}
          <div className="bg-secondary/5 border-b border-border/40 px-6 py-2.5 flex items-center justify-between text-xs">
            <div
              className="flex items-center gap-2 cursor-pointer flex-1 min-w-0"
              onClick={() => setIsPromptExpanded(!isPromptExpanded)}
            >
              <span className="font-semibold text-academia uppercase tracking-wider text-[10px] shrink-0">
                {activePrompt.type} Prompt:
              </span>
              <p
                className={cn(
                  "text-muted-foreground text-xs leading-normal",
                  !isPromptExpanded && "truncate"
                )}
              >
                {currentPromptText}
              </p>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform",
                  isPromptExpanded && "-rotate-180"
                )}
              />
            </div>

            <div className="flex items-center gap-3 shrink-0 ml-4">
              <span className="text-[11px] bg-background border border-border/50 px-2.5 py-0.5 rounded text-muted-foreground font-medium">
                Limit: {currentWordLimit} words
              </span>
            </div>
          </div>

          {/* Active Canvas */}
          {isInitializingDraft ? (
            <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin mr-2 text-academia" />
              Initializing draft for {activePrompt.type}...
            </div>
          ) : mode === "structured" ? (
            <SopOutliner
              sections={sections}
              targetTotalWords={targetWordCount}
              onUpdateSection={handleUpdateSection}
              onAddSection={handleAddSection}
              onRemoveSection={handleRemoveSection}
              onSyncToContinuous={handleSyncToContinuous}
              activeSectionIdx={activeSectionIdx}
              setActiveSectionIdx={setActiveSectionIdx}
            />
          ) : (
            <SopEditor
              content={content}
              onChange={handleContentChange}
              targetTotalWords={targetWordCount}
              title={activeDraft?.title || program?.university || "SOP"}
              essayType={activeDraft?.essay_type || activePrompt.type}
            />
          )}
        </main>

        {/* Right Panel: Faculty Rail or AI Assistant */}
        {showFacultyRail && (
          <SopFacultyRail
            faculty={activeDraft?.faculty || []}
            onInsertText={handleInsertFacultyText}
            studentInterests={userSettings?.research_interests}
            currentSectionText={
              mode === "structured" && sections[activeSectionIdx]
                ? sections[activeSectionIdx].content
                : content
            }
          />
        )}

        {showAiAssistant && (
          <SopAiAssistant
            prompt={currentPromptText}
            wordLimit={currentWordLimit}
            university={program?.university || "University"}
            degreeType={program?.degree_type || "Master of Science"}
            department={program?.department || "Engineering"}
            essayType={activeDraft?.essay_type || activePrompt.type}
            faculty={activeDraft?.faculty || []}
            draftText={
              mode === "structured"
                ? sections.map((s) => s.content.trim()).filter(Boolean).join("\n\n")
                : content
            }
            onApplyOutline={(newSections) => {
              setSections(newSections);
              triggerAutosave();
              setShowAiAssistant(false);
            }}
            onClose={() => setShowAiAssistant(false)}
          />
        )}
      </div>

      {/* Add Essay Prompt Dialog */}
      <Dialog
        open={isAddPromptOpen}
        onClose={() => setIsAddPromptOpen(false)}
        title="Add New Essay Prompt"
        description="Add another required essay, diversity statement, or research prompt for this university."
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Essay Title / Type</label>
            <Input
              placeholder="e.g. Diversity Statement, Research Proposal, Personal History"
              value={newPromptType}
              onChange={(e) => setNewPromptType(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Word / Page Limit</label>
            <Input
              placeholder="e.g. 500 words or 2 pages"
              value={newPromptLimit}
              onChange={(e) => setNewPromptLimit(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Official Prompt Text</label>
            <Textarea
              placeholder="Paste the prompt instructions from the university application portal..."
              value={newPromptDesc}
              onChange={(e) => setNewPromptDesc(e.target.value)}
              className="min-h-[100px] text-xs leading-relaxed resize-y"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setIsAddPromptOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!newPromptType.trim()}
              className="bg-academia text-white hover:bg-academia/90 text-xs"
              onClick={handleAddNewPrompt}
            >
              Add Essay & Open Studio
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Rename Draft Dialog */}
      <Dialog
        open={isRenameModalOpen}
        onClose={() => setIsRenameModalOpen(false)}
        title="Rename Draft Revision"
        description="Update the display title or revision tag for this essay draft."
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Draft Title</label>
            <Input
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              placeholder="e.g. Stanford MSCS - SOP (Research Focused v2)"
              className="h-8 text-xs"
              autoFocus
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsRenameModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!renameTitle.trim()}
              className="bg-academia text-white hover:bg-academia/90 text-xs"
              onClick={handleSaveRename}
            >
              Save Title
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={isDeleteModalOpen}
        onClose={() => {
          if (!isDeletingDraft) {
            setIsDeleteModalOpen(false);
            setDraftToDelete(null);
          }
        }}
        title="Delete Draft Revision"
        description="This action cannot be undone. All outlines and notes for this draft will be removed."
      >
        <div className="space-y-4 py-2">
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Are you sure you want to delete this draft?</p>
              <p className="mt-1 text-muted-foreground">
                <strong className="text-foreground">{draftToDelete?.title}</strong> will be permanently removed from your essay workspace.
              </p>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={isDeletingDraft}
              onClick={() => {
                setIsDeleteModalOpen(false);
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
              onClick={handleConfirmDelete}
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

      {/* Manage Revisions & Drafts Modal */}
      <Dialog
        open={isManageModalOpen}
        onClose={() => setIsManageModalOpen(false)}
        title="Manage Essay Drafts & Revisions"
        description="Review, switch between, duplicate, rename, or remove draft revisions."
        className="max-w-2xl"
      >
        <div className="space-y-4 py-1">
          {/* Filter options if program has multiple prompts */}
          {program && (
            <div className="flex items-center gap-2 border-b border-border/50 pb-2.5">
              <button
                onClick={() => setManageFilter("prompt")}
                className={cn(
                  "px-3 py-1 rounded-md text-xs font-medium transition-colors",
                  manageFilter === "prompt"
                    ? "bg-secondary text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Current Essay ({activePrompt.type})
                <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded-full bg-academia/10 text-academia font-bold">
                  {currentPromptDrafts.length}
                </span>
              </button>
              <button
                onClick={() => setManageFilter("all")}
                className={cn(
                  "px-3 py-1 rounded-md text-xs font-medium transition-colors",
                  manageFilter === "all"
                    ? "bg-secondary text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                All Prompts & Essays
                <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded-full bg-secondary-foreground/10 text-muted-foreground font-bold">
                  {drafts?.length || 0}
                </span>
              </button>
            </div>
          )}

          {/* List of drafts */}
          <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
            {(() => {
              const displayDrafts =
                manageFilter === "prompt" ? currentPromptDrafts : (drafts || []);

              if (displayDrafts.length === 0) {
                return (
                  <div className="p-6 text-center text-xs text-muted-foreground rounded-lg border border-dashed border-border/80">
                    No drafts found.
                  </div>
                );
              }

              return displayDrafts.map((d: any) => {
                const isActive = d._id === activeDraftId;
                const wordCount =
                  d.mode === "structured"
                    ? d.sections?.reduce(
                        (acc: number, s: any) =>
                          acc +
                          (s.content?.trim()
                            ? s.content.trim().split(/\s+/).filter(Boolean).length
                            : 0),
                        0
                      ) || 0
                    : d.content?.trim()
                    ? d.content.trim().split(/\s+/).filter(Boolean).length
                    : 0;

                return (
                  <div
                    key={d._id}
                    className={cn(
                      "p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                      isActive
                        ? "border-academia/80 bg-academia/5 shadow-2xs"
                        : "border-border/60 bg-card hover:border-border"
                    )}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-foreground truncate max-w-[240px]">
                          {d.title}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                          v{d.version}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded capitalize bg-secondary/80 text-muted-foreground">
                          {d.status}
                        </span>
                        {isActive && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-academia text-white">
                            Active
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
                        <span className="capitalize">{d.mode} mode</span>
                        <span>•</span>
                        <span>
                          {wordCount} / {d.target_word_count || 1000} words
                        </span>
                        <span>•</span>
                        <span>{d.essay_type}</span>
                        {d.updated_at && (
                          <>
                            <span>•</span>
                            <span>{new Date(d.updated_at).toLocaleDateString()}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isActive && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (d.prompt_index !== undefined) {
                              setSelectedPromptIdx(d.prompt_index);
                            }
                            setActiveDraftId(d._id);
                            setIsManageModalOpen(false);
                          }}
                          className="h-7 text-xs px-2.5 text-academia border-academia/40 hover:bg-academia/10"
                        >
                          Switch To
                        </Button>
                      )}

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenRename({ id: d._id, title: d.title })}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                        title="Rename draft"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDuplicateDraft(d._id)}
                        disabled={isDuplicatingDraft}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                        title="Duplicate draft revision"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePromptDelete({ id: d._id, title: d.title })}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                        title="Delete draft revision"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              });
            })()}
          </div>

          <div className="pt-2 border-t border-border/50 flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                handleCreateNewVersion();
              }}
              className="text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5 text-academia" />
              New Revision for {activePrompt.type}
            </Button>

            <Button
              size="sm"
              onClick={() => setIsManageModalOpen(false)}
              className="bg-secondary text-foreground hover:bg-secondary/80 text-xs"
            >
              Done
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

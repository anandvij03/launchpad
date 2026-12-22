"use client";

import React, { useState, useMemo, useEffect } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { DndContext, DragEndEvent, closestCorners, useDroppable, useDraggable } from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { useNow } from "@/lib/hooks";
import { 
  Building, 
  Calendar, 
  GripVertical, 
  CheckCircle2, 
  Clock, 
  Sparkles, 
  ClipboardCheck, 
  ExternalLink,
  Award,
  XCircle,
  Search,
  Edit2,
  GitFork,
  GitBranch,
  Split,
  ArrowRightLeft,
  LayoutGrid,
  ChevronRight,
  Filter,
  Check
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatDate, toSafeExternalUrl, toDateInputValue, fromDateInputValue } from "@/lib/utils";

// ─── Pipeline Column Definitions ─────────────────────────────────────────────
export const ACTIVE_FUNNEL_COLUMNS = [
  { 
    id: "preparing_materials", 
    title: "Preparing", 
    description: "Resume tailoring & targeting",
    color: "amber",
    badgeColor: "bg-amber-500/15 text-amber-500 border-amber-500/30",
    headerBg: "bg-amber-500/5",
    statuses: ["preparing_materials", "identified", "researching"],
  },
  { 
    id: "submitted_or_outreach", 
    title: "Submitted", 
    description: "Sent & awaiting responses",
    color: "blue",
    badgeColor: "bg-blue-500/15 text-blue-500 border-blue-500/30",
    headerBg: "bg-blue-500/5",
    statuses: ["submitted_or_outreach", "applied_outreach_sent", "awaiting_response"],
  },
  { 
    id: "oa_or_initial_chat", 
    title: "OA / Screening", 
    description: "Coding tests & phone screens",
    color: "cyan",
    badgeColor: "bg-cyan-500/15 text-cyan-500 border-cyan-500/30",
    headerBg: "bg-cyan-500/5",
    statuses: ["oa_or_initial_chat"],
  },
  { 
    id: "interview_or_proposal", 
    title: "Interviews", 
    description: "Technical & manager rounds",
    color: "purple",
    badgeColor: "bg-purple-500/15 text-purple-500 border-purple-500/30",
    headerBg: "bg-purple-500/5",
    statuses: ["interview_or_proposal", "interview_scheduled", "interview_complete"],
  },
] as const;

export const OUTCOME_COLUMNS = [
  { 
    id: "offer_or_accepted", 
    title: "Offers Extended 🎉", 
    description: "Successful offers & accepted",
    color: "emerald",
    badgeColor: "bg-emerald-500/20 text-emerald-500 border-emerald-500/40",
    headerBg: "bg-emerald-500/10",
    statuses: ["offer_or_accepted", "offer"],
  },
  { 
    id: "archived_outcomes", 
    title: "Not Selected / Closed", 
    description: "Retained for tracking & metrics",
    color: "rose",
    badgeColor: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    headerBg: "bg-secondary/30",
    statuses: ["rejected", "ghosted", "withdrawn", "declined", "refused", "not_proceeded"],
  },
] as const;

export const ALL_PIPELINE_COLUMNS = [...ACTIVE_FUNNEL_COLUMNS, ...OUTCOME_COLUMNS];

export type PipelineColumnId = typeof ALL_PIPELINE_COLUMNS[number]["id"];

// Normalize legacy statuses to funnel stages
function mapAppToColumnId(status: string): PipelineColumnId {
  if (["identified", "researching", "preparing_materials"].includes(status)) return "preparing_materials";
  if (["submitted_or_outreach", "applied_outreach_sent", "awaiting_response"].includes(status)) return "submitted_or_outreach";
  if (status === "oa_or_initial_chat") return "oa_or_initial_chat";
  if (["interview_or_proposal", "interview_scheduled", "interview_complete"].includes(status)) return "interview_or_proposal";
  if (["offer", "offer_or_accepted"].includes(status)) return "offer_or_accepted";
  if (["rejected", "ghosted", "withdrawn", "declined", "refused", "not_proceeded"].includes(status)) return "archived_outcomes";
  return "preparing_materials";
}

// ─── Individual Application Card ─────────────────────────────────────────────
function ApplicationCard({ 
  app, 
  onClick, 
  onEditTracking,
  onQuickStatusChange,
  onOpenOutcomeModal
}: { 
  app: any; 
  onClick: () => void;
  onEditTracking: (app: any) => void;
  onQuickStatusChange: (appId: Id<"applications">, status: string) => void;
  onOpenOutcomeModal: (app: any) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: app._id,
    data: { app },
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 50,
      }
    : undefined;

  const now = useNow();
  const isSubmitted = app.status !== "preparing_materials" && app.status !== "identified" && app.status !== "researching";
  const oaDaysLeft = app.oa_date ? Math.ceil((app.oa_date - now) / (1000 * 60 * 60 * 24)) : null;
  const isInterview = ["interview_or_proposal", "interview_scheduled", "interview_complete"].includes(app.status);
  const isOffer = app.status === "offer" || app.status === "offer_or_accepted";
  const isArchived = ["rejected", "ghosted", "withdrawn", "declined", "refused", "not_proceeded"].includes(app.status);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "bg-card rounded-xl border p-3.5 shadow-2xs app-card flex flex-col justify-between gap-2.5 relative group transition-all",
        isDragging && "opacity-50 shadow-xl ring-2 ring-primary/50",
        isOffer ? "border-emerald-500/40 bg-emerald-500/[0.03] hover:border-emerald-500/70" :
        isArchived ? "border-border/60 bg-secondary/20 hover:border-rose-500/40" :
        "border-border/80 hover:border-primary/50"
      )}
    >
      {/* Click backdrop to view detail */}
      <div 
        className="absolute inset-0 z-0 cursor-pointer rounded-xl" 
        onClick={onClick}
      />

      {/* Drag handle */}
      <div 
        className="absolute right-2 top-2.5 text-muted-foreground/40 hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing z-10 p-1" 
        {...attributes} 
        {...listeners}
        title="Drag to change funnel stage"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </div>

      <div>
        {/* Header / Company */}
        <div className="flex items-start justify-between gap-1.5 pr-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground truncate">
            <Building className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className="truncate">{app.organization?.name || "Company"}</span>
          </div>
        </div>

        {/* Opportunity Title */}
        <h4 className="text-xs font-bold text-foreground mt-1 line-clamp-2 leading-snug group-hover:text-primary transition-colors">
          {app.opportunity?.title || "Internship Role"}
        </h4>

        {/* Post-Application Milestone Indicators */}
        <div className="mt-2.5 space-y-1.5 text-[11px]">
          {isSubmitted ? (
            <>
              {(app.applied_at || app.submitted_at) && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <CheckCircle2 className="h-3 w-3 text-blue-500 shrink-0" />
                  <span>Applied: <strong>{formatDate(app.applied_at || app.submitted_at)}</strong></span>
                </div>
              )}

              {app.oa_date && (
                <div className={cn(
                  "flex items-center gap-1.5 font-medium px-1.5 py-0.5 rounded border w-fit",
                  oaDaysLeft !== null && oaDaysLeft <= 3
                    ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                    : "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20"
                )}>
                  <ClipboardCheck className="h-3 w-3 shrink-0" />
                  <span>OA: {formatDate(app.oa_date)}</span>
                  {oaDaysLeft !== null && (
                    <span className="text-[10px] opacity-80">
                      ({oaDaysLeft < 0 ? "Past" : oaDaysLeft === 0 ? "Today" : `${oaDaysLeft}d`})
                    </span>
                  )}
                </div>
              )}

              {app.follow_up_date && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="h-3 w-3 text-amber-500 shrink-0" />
                  <span>Follow-up: {formatDate(app.follow_up_date)}</span>
                </div>
              )}

              {app.decision_date && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Sparkles className="h-3 w-3 text-purple-500 shrink-0" />
                  <span>Result: <strong>{formatDate(app.decision_date)}</strong></span>
                </div>
              )}
            </>
          ) : (
            app.opportunity?.application_deadline && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Calendar className="h-3 w-3 shrink-0" />
                <span>Deadline: {formatDate(app.opportunity.application_deadline)}</span>
              </div>
            )
          )}
        </div>

        {/* ─── BRANCH OUTCOME / SWITCH ACTION BUTTONS ──────────────────────── */}
        {isInterview && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenOutcomeModal(app);
            }}
            className="w-full mt-2.5 py-1 px-2 rounded-lg text-[10px] font-bold border border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 flex items-center justify-center gap-1.5 transition-colors z-10 relative shadow-2xs"
            title="Branch outcome into Selected or Not Selected"
          >
            <GitFork className="h-3 w-3 text-purple-500" />
            <span>Decide Outcome (Branch)</span>
          </button>
        )}

        {(isOffer || isArchived) && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenOutcomeModal(app);
            }}
            className={cn(
              "w-full mt-2.5 py-1 px-2 rounded-lg text-[10px] font-bold border flex items-center justify-center gap-1.5 transition-colors z-10 relative shadow-2xs",
              isOffer 
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
            title="Switch outcome between Selected and Not Selected"
          >
            <ArrowRightLeft className="h-3 w-3" />
            <span>Switch Outcome (Branch)</span>
          </button>
        )}
      </div>

      {/* Card Footer: Quick Status Dropdown, Portal Button & Edit Button */}
      <div className="pt-2 mt-1 border-t border-border/50 flex items-center justify-between gap-1.5 z-10 relative">
        <select
          value={app.status}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onQuickStatusChange(app._id, e.target.value)}
          className={cn(
            "text-[10px] font-semibold rounded px-1.5 py-0.5 border cursor-pointer focus:outline-none transition-colors",
            isOffer 
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" :
            isArchived 
              ? "bg-secondary text-muted-foreground border-border" :
              "bg-secondary/70 text-foreground border-border hover:bg-secondary"
          )}
          title="Change application status"
        >
          <option value="preparing_materials">Preparing</option>
          <option value="submitted_or_outreach">Submitted</option>
          <option value="oa_or_initial_chat">OA / Screening</option>
          <option value="interview_or_proposal">Interview</option>
          <option value="offer_or_accepted">🎉 Offer Extended</option>
          <option value="rejected">Rejected</option>
          <option value="ghosted">Ghosted</option>
          <option value="declined">Declined / Refused</option>
          <option value="not_proceeded">Did Not Proceed</option>
          <option value="withdrawn">Withdrawn</option>
        </select>

        <div className="flex items-center gap-1">
          {toSafeExternalUrl(app.portal_url) && (
            <a 
              href={toSafeExternalUrl(app.portal_url)} 
              target="_blank" 
              rel="noopener noreferrer" 
              onClick={(e) => e.stopPropagation()} 
              className="text-[10px] font-medium text-blue-500 hover:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 px-1.5 py-0.5 rounded transition-colors flex items-center gap-0.5"
              title="Open applicant portal"
            >
              Portal <ExternalLink className="h-2.5 w-2.5" />
            </a>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              onEditTracking(app);
            }}
            className="p-1 text-muted-foreground hover:text-foreground rounded hover:bg-secondary transition-colors"
            title="Edit tracking dates & notes"
          >
            <Edit2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Standard Funnel Column ──────────────────────────────────────────────────
function FunnelColumn({ 
  column, 
  apps, 
  onAppClick,
  onEditTracking,
  onQuickStatusChange,
  onOpenOutcomeModal
}: { 
  column: typeof ACTIVE_FUNNEL_COLUMNS[number]; 
  apps: any[]; 
  onAppClick: (app: any) => void;
  onEditTracking: (app: any) => void;
  onQuickStatusChange: (appId: Id<"applications">, status: string) => void;
  onOpenOutcomeModal: (app: any) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
  });

  return (
    <div 
      className={cn(
        "flex flex-col flex-shrink-0 w-72 lg:w-auto bg-secondary/20 rounded-2xl border border-border/60 overflow-hidden h-full max-h-full transition-colors",
        isOver && "ring-2 ring-primary/40 bg-secondary/40"
      )}
    >
      {/* Column Header */}
      <div className={cn("p-3.5 border-b border-border/50 flex flex-col gap-1.5", column.headerBg)}>
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
            {column.title}
          </h3>
          <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full border", column.badgeColor)}>
            {apps.length}
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground line-clamp-1">
          {column.description}
        </p>
      </div>

      {/* Column Cards Drop Area */}
      <div
        ref={setNodeRef}
        className={cn(
          "flex-1 p-3 overflow-y-auto flex flex-col gap-3 transition-colors",
          isOver && "bg-secondary/30"
        )}
      >
        {apps.map((app) => (
          <ApplicationCard 
            key={app._id} 
            app={app} 
            onClick={() => onAppClick(app)}
            onEditTracking={onEditTracking}
            onQuickStatusChange={onQuickStatusChange}
            onOpenOutcomeModal={onOpenOutcomeModal}
          />
        ))}

        {apps.length === 0 && (
          <div className="h-32 flex flex-col items-center justify-center text-muted-foreground/60 text-xs italic border border-dashed border-border/50 rounded-xl p-4 text-center">
            <span>Drop applications here</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Selected Branch Drop Zone ───────────────────────────────────────────────
function SelectedBranchDropZone({
  apps,
  onAppClick,
  onEditTracking,
  onQuickStatusChange,
  onOpenOutcomeModal,
  maxHeight = "max-h-[230px]",
}: {
  apps: any[];
  onAppClick: (app: any) => void;
  onEditTracking: (app: any) => void;
  onQuickStatusChange: (appId: Id<"applications">, status: string) => void;
  onOpenOutcomeModal: (app: any) => void;
  maxHeight?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: "offer_or_accepted",
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] flex flex-col transition-colors",
        isOver && "ring-2 ring-emerald-500 bg-emerald-500/10 shadow-sm"
      )}
    >
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-emerald-500/20">
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
          <Award className="h-3.5 w-3.5" />
          <span>Selected / Offers Extended 🎉</span>
        </div>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
          {apps.length}
        </span>
      </div>

      <div className={cn("overflow-y-auto space-y-2.5 pr-0.5", maxHeight)}>
        {apps.map((app) => (
          <ApplicationCard
            key={app._id}
            app={app}
            onClick={() => onAppClick(app)}
            onEditTracking={onEditTracking}
            onQuickStatusChange={onQuickStatusChange}
            onOpenOutcomeModal={onOpenOutcomeModal}
          />
        ))}

        {apps.length === 0 && (
          <div className="py-6 flex flex-col items-center justify-center text-emerald-600/60 dark:text-emerald-400/60 text-xs italic border border-dashed border-emerald-500/20 rounded-lg text-center">
            <span>Drop extended offers here</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Not Selected Branch Drop Zone ───────────────────────────────────────────
function NotSelectedBranchDropZone({
  apps,
  onAppClick,
  onEditTracking,
  onQuickStatusChange,
  onOpenOutcomeModal,
  maxHeight = "max-h-[260px]",
}: {
  apps: any[];
  onAppClick: (app: any) => void;
  onEditTracking: (app: any) => void;
  onQuickStatusChange: (appId: Id<"applications">, status: string) => void;
  onOpenOutcomeModal: (app: any) => void;
  maxHeight?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: "archived_outcomes",
  });

  const [subFilter, setSubFilter] = useState<"all" | "rejected" | "ghosted" | "declined" | "not_proceeded" | "withdrawn">("all");

  const filtered = useMemo(() => {
    if (subFilter === "all") return apps;
    if (subFilter === "declined") return apps.filter((a) => a.status === "declined" || a.status === "refused");
    return apps.filter((a) => a.status === subFilter);
  }, [apps, subFilter]);

  const rejCount = apps.filter((a) => a.status === "rejected").length;
  const ghostCount = apps.filter((a) => a.status === "ghosted").length;
  const declinedCount = apps.filter((a) => a.status === "declined" || a.status === "refused").length;
  const notProceededCount = apps.filter((a) => a.status === "not_proceeded").length;
  const wdCount = apps.filter((a) => a.status === "withdrawn").length;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "p-2.5 rounded-xl border border-border/70 bg-secondary/20 flex flex-col transition-colors",
        isOver && "ring-2 ring-rose-500/50 bg-rose-500/5 shadow-sm"
      )}
    >
      <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-border/40">
        <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
          <XCircle className="h-3.5 w-3.5 text-rose-500" />
          <span>Not Selected / Concluded</span>
        </div>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-secondary border border-border text-foreground">
          {apps.length}
        </span>
      </div>

      {/* Sub filters */}
      <div className="flex items-center gap-1 mb-2 text-[10px] flex-wrap">
        <button
          onClick={() => setSubFilter("all")}
          className={cn(
            "px-1.5 py-0.5 rounded transition-colors",
            subFilter === "all" ? "bg-card font-bold text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
          )}
        >
          All ({apps.length})
        </button>
        <button
          onClick={() => setSubFilter("rejected")}
          className={cn(
            "px-1.5 py-0.5 rounded transition-colors",
            subFilter === "rejected" ? "bg-rose-500/20 font-bold text-rose-500" : "text-muted-foreground hover:text-foreground"
          )}
        >
          Rej ({rejCount})
        </button>
        <button
          onClick={() => setSubFilter("ghosted")}
          className={cn(
            "px-1.5 py-0.5 rounded transition-colors",
            subFilter === "ghosted" ? "bg-secondary font-bold text-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          Ghost ({ghostCount})
        </button>
        <button
          onClick={() => setSubFilter("declined")}
          className={cn(
            "px-1.5 py-0.5 rounded transition-colors",
            subFilter === "declined" ? "bg-amber-500/20 font-bold text-amber-500" : "text-muted-foreground hover:text-foreground"
          )}
        >
          Declined ({declinedCount})
        </button>
        <button
          onClick={() => setSubFilter("not_proceeded")}
          className={cn(
            "px-1.5 py-0.5 rounded transition-colors",
            subFilter === "not_proceeded" ? "bg-secondary font-bold text-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          Not Proceeded ({notProceededCount})
        </button>
        {wdCount > 0 && (
          <button
            onClick={() => setSubFilter("withdrawn")}
            className={cn(
              "px-1.5 py-0.5 rounded transition-colors",
              subFilter === "withdrawn" ? "bg-secondary font-bold text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            W/D ({wdCount})
          </button>
        )}
      </div>

      <div className={cn("overflow-y-auto space-y-2.5 pr-0.5", maxHeight)}>
        {filtered.map((app) => (
          <ApplicationCard
            key={app._id}
            app={app}
            onClick={() => onAppClick(app)}
            onEditTracking={onEditTracking}
            onQuickStatusChange={onQuickStatusChange}
            onOpenOutcomeModal={onOpenOutcomeModal}
          />
        ))}

        {filtered.length === 0 && (
          <div className="py-6 flex flex-col items-center justify-center text-muted-foreground/60 text-xs italic border border-dashed border-border/50 rounded-lg text-center">
            <span>No concluded opportunities</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Outcome Decision & Branch Switch Modal ──────────────────────────────────
function BranchOutcomeModal({
  app,
  isOpen,
  onClose,
  onSaveOutcome,
}: {
  app: any | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveOutcome: (
    appId: Id<"applications">,
    data: {
      status: "offer_or_accepted" | "rejected" | "ghosted" | "declined" | "refused" | "not_proceeded" | "withdrawn";
      decision_date?: number;
      follow_up_notes?: string;
    }
  ) => Promise<void>;
}) {
  if (!app || !isOpen) return null;

  return (
    <OutcomeModalBody
      key={app._id}
      app={app}
      isOpen={isOpen}
      onClose={onClose}
      onSaveOutcome={onSaveOutcome}
    />
  );
}

function OutcomeModalBody({
  app,
  isOpen,
  onClose,
  onSaveOutcome,
}: {
  app: any;
  isOpen: boolean;
  onClose: () => void;
  onSaveOutcome: (
    appId: Id<"applications">,
    data: {
      status: "offer_or_accepted" | "rejected" | "ghosted" | "declined" | "refused" | "not_proceeded" | "withdrawn";
      decision_date?: number;
      follow_up_notes?: string;
    }
  ) => Promise<void>;
}) {
  const isOffer = app.status === "offer" || app.status === "offer_or_accepted";
  const isClosed = ["rejected", "ghosted", "withdrawn", "declined", "refused", "not_proceeded"].includes(app.status);

  const [selectedBranch, setSelectedBranch] = useState<"selected" | "not_selected">(() =>
    isClosed && !isOffer ? "not_selected" : "selected"
  );
  const [notSelectedType, setNotSelectedType] = useState<
    "rejected" | "ghosted" | "declined" | "not_proceeded" | "withdrawn"
  >(() =>
    isClosed ? (app.status === "refused" ? "declined" : (app.status as any)) : "rejected"
  );
  const [decisionDate, setDecisionDate] = useState(() =>
    toDateInputValue(app.decision_date || Date.now())
  );
  const [outcomeNotes, setOutcomeNotes] = useState(() => app.follow_up_notes || "");

  const handleConfirm = async () => {
    const finalStatus = selectedBranch === "selected" ? "offer_or_accepted" : notSelectedType;
    await onSaveOutcome(app._id, {
      status: finalStatus,
      decision_date: fromDateInputValue(decisionDate) ?? undefined,
      follow_up_notes: outcomeNotes || undefined,
    });
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title={`Outcome Branch Decision: ${app?.organization?.name || "Company"}`}
      description={`Decide the final outcome for "${app?.opportunity?.title || "Internship"}" — branch into Selected or Not Selected.`}
      className="max-w-lg"
    >
      <div className="space-y-4 pt-2">
        {/* Branch Selection Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Branch 1: Selected / Offer Extended */}
          <button
            type="button"
            onClick={() => setSelectedBranch("selected")}
            className={cn(
              "p-3.5 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-3 cursor-pointer",
              selectedBranch === "selected"
                ? "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/30 shadow-sm"
                : "border-border/70 bg-card hover:border-emerald-500/50 hover:bg-emerald-500/5"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xl">🎉</span>
              <span className={cn(
                "text-[10px] font-bold px-2 py-0.5 rounded-full border",
                selectedBranch === "selected"
                  ? "bg-emerald-500 text-white border-emerald-500"
                  : "bg-secondary text-muted-foreground border-border"
              )}>
                {selectedBranch === "selected" ? "Selected Branch" : "Select"}
              </span>
            </div>
            <div>
              <h4 className="text-xs font-bold text-foreground">Selected — Offer Extended</h4>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                Official internship offer received or signed. Moves to the Offers branch.
              </p>
            </div>
          </button>

          {/* Branch 2: Not Selected / Closed */}
          <button
            type="button"
            onClick={() => setSelectedBranch("not_selected")}
            className={cn(
              "p-3.5 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-3 cursor-pointer",
              selectedBranch === "not_selected"
                ? "border-rose-500 bg-rose-500/10 ring-2 ring-rose-500/30 shadow-sm"
                : "border-border/70 bg-card hover:border-rose-500/50 hover:bg-rose-500/5"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xl">🍂</span>
              <span className={cn(
                "text-[10px] font-bold px-2 py-0.5 rounded-full border",
                selectedBranch === "not_selected"
                  ? "bg-rose-500 text-white border-rose-500"
                  : "bg-secondary text-muted-foreground border-border"
              )}>
                {selectedBranch === "not_selected" ? "Not Selected Branch" : "Select"}
              </span>
            </div>
            <div>
              <h4 className="text-xs font-bold text-foreground">Not Selected — Concluded</h4>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                Process concluded without offer. Retained permanently for tracking.
              </p>
            </div>
          </button>
        </div>

        {/* Dynamic Branch Details */}
        {selectedBranch === "selected" ? (
          <div className="space-y-3 p-3.5 bg-emerald-500/[0.05] border border-emerald-500/20 rounded-xl">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              <span>Offer Details & Acceptance Window</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-foreground">Offer Decision Deadline</label>
                <Input
                  type="date"
                  value={decisionDate}
                  onChange={(e) => setDecisionDate(e.target.value)}
                  className="text-xs h-8 bg-card"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-foreground">Stipend / Package Notes</label>
                <Input
                  placeholder="e.g. $45/hr + housing stipend"
                  value={outcomeNotes}
                  onChange={(e) => setOutcomeNotes(e.target.value)}
                  className="text-xs h-8 bg-card"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 p-3.5 bg-rose-500/[0.05] border border-rose-500/20 rounded-xl">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-500">
              <XCircle className="h-3.5 w-3.5" />
              <span>Outcome Classification & Retrospective Notes</span>
            </div>

            {/* Sub-status choices */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-foreground">Concluded Reason</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setNotSelectedType("rejected")}
                  className={cn(
                    "py-2 px-2.5 rounded-lg text-xs font-semibold border transition-all text-left flex flex-col gap-0.5",
                    notSelectedType === "rejected"
                      ? "bg-rose-500 text-white border-rose-500 shadow-2xs"
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  )}
                >
                  <span>✕ Rejected</span>
                  <span className={cn("text-[10px]", notSelectedType === "rejected" ? "text-rose-100" : "text-muted-foreground")}>By company</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNotSelectedType("ghosted")}
                  className={cn(
                    "py-2 px-2.5 rounded-lg text-xs font-semibold border transition-all text-left flex flex-col gap-0.5",
                    notSelectedType === "ghosted"
                      ? "bg-secondary text-foreground font-bold border-foreground/30 shadow-2xs"
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  )}
                >
                  <span>👻 Ghosted</span>
                  <span className={cn("text-[10px]", notSelectedType === "ghosted" ? "text-foreground/80" : "text-muted-foreground")}>No response</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNotSelectedType("declined")}
                  className={cn(
                    "py-2 px-2.5 rounded-lg text-xs font-semibold border transition-all text-left flex flex-col gap-0.5",
                    notSelectedType === "declined"
                      ? "bg-amber-500 text-white border-amber-500 shadow-2xs"
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  )}
                >
                  <span>✋ Declined / Refused</span>
                  <span className={cn("text-[10px]", notSelectedType === "declined" ? "text-amber-100" : "text-muted-foreground")}>By candidate</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNotSelectedType("not_proceeded")}
                  className={cn(
                    "py-2 px-2.5 rounded-lg text-xs font-semibold border transition-all text-left flex flex-col gap-0.5",
                    notSelectedType === "not_proceeded"
                      ? "bg-secondary text-foreground font-bold border-foreground/30 shadow-2xs"
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  )}
                >
                  <span>⏹ Did Not Proceed</span>
                  <span className={cn("text-[10px]", notSelectedType === "not_proceeded" ? "text-foreground/80" : "text-muted-foreground")}>Role closed / mutual pass</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNotSelectedType("withdrawn")}
                  className={cn(
                    "py-2 px-2.5 rounded-lg text-xs font-semibold border transition-all text-left flex flex-col gap-0.5 col-span-2 sm:col-span-1",
                    notSelectedType === "withdrawn"
                      ? "bg-secondary text-foreground font-bold border-foreground/30 shadow-2xs"
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  )}
                >
                  <span>↩ Withdrawn</span>
                  <span className={cn("text-[10px]", notSelectedType === "withdrawn" ? "text-foreground/80" : "text-muted-foreground")}>Formally retracted</span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Takeaway & Learning Notes</label>
              <Input
                placeholder="e.g. Focus on graph algorithms next round; headcount filled."
                value={outcomeNotes}
                onChange={(e) => setOutcomeNotes(e.target.value)}
                className="text-xs h-8 bg-card"
              />
            </div>
          </div>
        )}

        {/* Dialog Actions */}
        <div className="pt-2 border-t border-border flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={onClose} className="text-xs">
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleConfirm}
            className={cn(
              "text-xs font-bold transition-colors",
              selectedBranch === "selected"
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-rose-600 hover:bg-rose-700 text-white"
            )}
          >
            {selectedBranch === "selected" 
              ? "Confirm Offer & Move to Selected 🎉" 
              : "Confirm Outcome & Move to Closed 🍂"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ─── Main Integrated Pipeline Board ──────────────────────────────────────────
export function KanbanBoard() {
  const router = useRouter();
  const apps = useWorkspaceQuery(api.applications.listWithDetails);
  const updateStatus = useWorkspaceMutation(api.applications.updateStatus);
  const updateTracking = useWorkspaceMutation(api.applications.updateTracking);

  const [searchQuery, setSearchQuery] = useState("");
  const [outcomeLayoutMode, setOutcomeLayoutMode] = useState<"split" | "tabbed" | "flat">("split");
  const [activeOutcomeTab, setActiveOutcomeTab] = useState<"selected" | "not_selected">("selected");

  // Outcome Branching Modal State
  const [outcomeModalApp, setOutcomeModalApp] = useState<any>(null);
  const [isOutcomeModalOpen, setIsOutcomeModalOpen] = useState(false);

  // Tracking Edit Dialog State
  const [editingApp, setEditingApp] = useState<any>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    status: "preparing_materials" as any,
    applied_at: "",
    oa_date: "",
    follow_up_date: "",
    follow_up_notes: "",
    decision_date: "",
    portal_url: "",
  });

  const handleOpenEdit = (app: any) => {
    setEditingApp(app);
    setEditForm({
      status: app.status,
      applied_at: toDateInputValue(app.applied_at || app.submitted_at),
      oa_date: toDateInputValue(app.oa_date),
      follow_up_date: toDateInputValue(app.follow_up_date),
      follow_up_notes: app.follow_up_notes || "",
      decision_date: toDateInputValue(app.decision_date),
      portal_url: app.portal_url || app.opportunity?.website || "",
    });
    setIsDialogOpen(true);
  };

  const handleOpenOutcomeModal = (app: any) => {
    setOutcomeModalApp(app);
    setIsOutcomeModalOpen(true);
  };

  const handleSaveTracking = async () => {
    if (!editingApp) return;

    await updateTracking({
      id: editingApp._id,
      applied_at: fromDateInputValue(editForm.applied_at) ?? undefined,
      oa_date: fromDateInputValue(editForm.oa_date) ?? undefined,
      follow_up_date: fromDateInputValue(editForm.follow_up_date) ?? undefined,
      follow_up_notes: editForm.follow_up_notes || undefined,
      decision_date: fromDateInputValue(editForm.decision_date) ?? undefined,
      portal_url: editForm.portal_url || undefined,
    });

    if (editingApp.status !== editForm.status) {
      await updateStatus({
        id: editingApp._id,
        status: editForm.status,
      });
    }

    setIsDialogOpen(false);
  };

  const handleSaveOutcome = async (
    appId: Id<"applications">,
    data: {
      status: "offer_or_accepted" | "rejected" | "ghosted" | "declined" | "refused" | "not_proceeded" | "withdrawn";
      decision_date?: number;
      follow_up_notes?: string;
    }
  ) => {
    await updateStatus({ id: appId, status: data.status });
    await updateTracking({
      id: appId,
      decision_date: data.decision_date,
      follow_up_notes: data.follow_up_notes,
    });
  };

  const handleQuickStatusChange = (appId: Id<"applications">, status: string) => {
    updateStatus({
      id: appId,
      status: status as any,
    });
  };

  // Filter apps by search query
  const filteredApps = useMemo(() => {
    if (!apps) return [];
    if (!searchQuery.trim()) return apps;

    const q = searchQuery.toLowerCase();
    return apps.filter((a) => {
      const company = a.organization?.name?.toLowerCase() || "";
      const role = a.opportunity?.title?.toLowerCase() || "";
      return company.includes(q) || role.includes(q);
    });
  }, [apps, searchQuery]);

  // Handle Drag-and-Drop
  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const appId = active.id as Id<"applications">;
    const activeApp = apps?.find((a) => a._id === appId);
    if (!activeApp) return;

    const targetColId = over.id as PipelineColumnId;
    let targetStatus = targetColId as any;

    if (targetColId === "preparing_materials") targetStatus = "preparing_materials";
    if (targetColId === "submitted_or_outreach") targetStatus = "submitted_or_outreach";
    if (targetColId === "oa_or_initial_chat") targetStatus = "oa_or_initial_chat";
    if (targetColId === "interview_or_proposal") targetStatus = "interview_or_proposal";
    if (targetColId === "offer_or_accepted") targetStatus = "offer_or_accepted";
    if (targetColId === "archived_outcomes") {
      targetStatus = "rejected";
    }

    if (activeApp.status !== targetStatus) {
      updateStatus({ id: appId, status: targetStatus });
    }
  }

  if (apps === undefined) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Loading recruitment pipeline...</div>;
  }

  // Calculate Funnel Counts
  const totalCount = apps.length;
  const preparingCount = apps.filter((a) => mapAppToColumnId(a.status) === "preparing_materials").length;
  const submittedCount = apps.filter((a) => mapAppToColumnId(a.status) === "submitted_or_outreach").length;
  const oasCount = apps.filter((a) => mapAppToColumnId(a.status) === "oa_or_initial_chat").length;
  const interviewsCount = apps.filter((a) => mapAppToColumnId(a.status) === "interview_or_proposal").length;
  const offersCount = apps.filter((a) => mapAppToColumnId(a.status) === "offer_or_accepted").length;
  const archivedCount = apps.filter((a) => mapAppToColumnId(a.status) === "archived_outcomes").length;

  const offersApps = filteredApps.filter((a) => mapAppToColumnId(a.status) === "offer_or_accepted");
  const archivedApps = filteredApps.filter((a) => mapAppToColumnId(a.status) === "archived_outcomes");

  const handleAppClick = (app: any) => {
    router.push(`/industry/${app.opportunity_id}`);
  };

  return (
    <div className="space-y-4 h-full flex flex-col">
      {/* ─── TOP KPI STRIP & CONTROLS ───────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border/70 rounded-xl p-3 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span className="text-muted-foreground font-medium">Pipeline Funnel:</span>
          <span className="bg-secondary px-2 py-0.5 rounded-full font-bold text-foreground">
            {totalCount} Total
          </span>
          <span className="text-border">|</span>
          <span className="text-blue-500 font-semibold">{submittedCount} Submitted</span>
          <span className="text-cyan-500 font-semibold">{oasCount} OAs</span>
          <span className="text-purple-500 font-semibold">{interviewsCount} Interviews</span>
          <span className="text-emerald-500 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-full">
            {offersCount} Offers
          </span>
          <span className="text-muted-foreground">{archivedCount} Closed</span>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          {/* Branch Layout Switcher */}
          <div className="flex items-center bg-secondary/50 p-0.5 rounded-lg border border-border/50 text-[11px]">
            <button
              onClick={() => setOutcomeLayoutMode("split")}
              className={cn(
                "px-2 py-1 rounded font-medium transition-colors flex items-center gap-1",
                outcomeLayoutMode === "split"
                  ? "bg-background text-foreground shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title="Split Fork: Stacked branching outcomes"
            >
              <Split className="h-3 w-3 text-purple-500" />
              Split Fork
            </button>
            <button
              onClick={() => setOutcomeLayoutMode("tabbed")}
              className={cn(
                "px-2 py-1 rounded font-medium transition-colors flex items-center gap-1",
                outcomeLayoutMode === "tabbed"
                  ? "bg-background text-foreground shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title="Switch Tab: Segmented outcome switcher"
            >
              <ArrowRightLeft className="h-3 w-3 text-blue-500" />
              Switch Tab
            </button>
            <button
              onClick={() => setOutcomeLayoutMode("flat")}
              className={cn(
                "px-2 py-1 rounded font-medium transition-colors flex items-center gap-1",
                outcomeLayoutMode === "flat"
                  ? "bg-background text-foreground shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title="Flat 6-Column Layout"
            >
              <LayoutGrid className="h-3 w-3" />
              6 Columns
            </button>
          </div>

          {/* Quick Search */}
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search company or role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs bg-secondary/50"
            />
          </div>
        </div>
      </div>

      {/* ─── KANBAN BOARD CONTAINER ────────────────────────────────────────── */}
      <div className="flex-1 min-h-[480px]">
        <DndContext collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
          {outcomeLayoutMode === "flat" ? (
            /* ─── FLAT 6-COLUMN GRID ─── */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5 h-full overflow-x-auto pb-4">
              {ALL_PIPELINE_COLUMNS.map((col) => {
                const colApps = filteredApps.filter((a) => mapAppToColumnId(a.status) === col.id);
                return (
                  <FunnelColumn
                    key={col.id}
                    column={col as any}
                    apps={colApps}
                    onAppClick={handleAppClick}
                    onEditTracking={handleOpenEdit}
                    onQuickStatusChange={handleQuickStatusChange}
                    onOpenOutcomeModal={handleOpenOutcomeModal}
                  />
                );
              })}
            </div>
          ) : outcomeLayoutMode === "tabbed" ? (
            /* ─── 4 ACTIVE COLUMNS + 1 OUTCOME TABBED COLUMN ─── */
            <div className="flex gap-3.5 h-full overflow-x-auto pb-4">
              {ACTIVE_FUNNEL_COLUMNS.map((col) => {
                const colApps = filteredApps.filter((a) => mapAppToColumnId(a.status) === col.id);
                return (
                  <div key={col.id} className="w-72 lg:w-80 flex-shrink-0 h-full">
                    <FunnelColumn
                      column={col}
                      apps={colApps}
                      onAppClick={handleAppClick}
                      onEditTracking={handleOpenEdit}
                      onQuickStatusChange={handleQuickStatusChange}
                      onOpenOutcomeModal={handleOpenOutcomeModal}
                    />
                  </div>
                );
              })}

              {/* OUTCOME TABBED COLUMN */}
              <div className="flex flex-col flex-shrink-0 w-80 lg:w-96 bg-secondary/15 rounded-2xl border border-border/70 overflow-hidden h-full shadow-2xs">
                {/* Header with Segmented Tab Switch */}
                <div className="p-3 bg-secondary/30 border-b border-border/50 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <GitFork className="h-4 w-4 text-purple-500" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Outcome Branches
                      </h3>
                    </div>
                    <span className="text-[10px] font-semibold text-muted-foreground">
                      {offersCount + archivedCount} Decisions
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 bg-card p-1 rounded-xl border border-border/60">
                    <button
                      onClick={() => setActiveOutcomeTab("selected")}
                      className={cn(
                        "py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5",
                        activeOutcomeTab === "selected"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span>🎉 Selected</span>
                      <span className="text-[10px] bg-background/80 px-1.5 rounded-full font-bold">
                        {offersCount}
                      </span>
                    </button>

                    <button
                      onClick={() => setActiveOutcomeTab("not_selected")}
                      className={cn(
                        "py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5",
                        activeOutcomeTab === "not_selected"
                          ? "bg-secondary text-foreground border border-border shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span>🍂 Closed</span>
                      <span className="text-[10px] bg-background/80 px-1.5 rounded-full font-bold">
                        {archivedCount}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Tabbed Drop Zone Content */}
                <div className="flex-1 p-3 overflow-y-auto">
                  {activeOutcomeTab === "selected" ? (
                    <SelectedBranchDropZone
                      apps={offersApps}
                      onAppClick={handleAppClick}
                      onEditTracking={handleOpenEdit}
                      onQuickStatusChange={handleQuickStatusChange}
                      onOpenOutcomeModal={handleOpenOutcomeModal}
                      maxHeight="max-h-[500px]"
                    />
                  ) : (
                    <NotSelectedBranchDropZone
                      apps={archivedApps}
                      onAppClick={handleAppClick}
                      onEditTracking={handleOpenEdit}
                      onQuickStatusChange={handleQuickStatusChange}
                      onOpenOutcomeModal={handleOpenOutcomeModal}
                      maxHeight="max-h-[500px]"
                    />
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* ─── SPLIT FORK (DEFAULT): 4 FUNNEL COLUMNS + 1 BRANCHING CONTAINER ─── */
            <div className="flex gap-3.5 h-full overflow-x-auto pb-4">
              {ACTIVE_FUNNEL_COLUMNS.map((col) => {
                const colApps = filteredApps.filter((a) => mapAppToColumnId(a.status) === col.id);
                return (
                  <div key={col.id} className="w-72 lg:w-80 flex-shrink-0 h-full">
                    <FunnelColumn
                      column={col}
                      apps={colApps}
                      onAppClick={handleAppClick}
                      onEditTracking={handleOpenEdit}
                      onQuickStatusChange={handleQuickStatusChange}
                      onOpenOutcomeModal={handleOpenOutcomeModal}
                    />
                  </div>
                );
              })}

              {/* BRANCHING OUTCOMES COLUMN (STACKED FORK) */}
              <div className="flex flex-col flex-shrink-0 w-80 lg:w-[360px] bg-secondary/15 rounded-2xl border border-border/70 overflow-hidden h-full shadow-2xs">
                {/* Branching Header */}
                <div className="p-3 bg-secondary/30 border-b border-border/50 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <GitFork className="h-4 w-4 text-purple-500" />
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Branching Outcomes
                      </h3>
                      <p className="text-[10px] text-muted-foreground">
                        Interview stage branches into final outcomes
                      </p>
                    </div>
                  </div>

                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-secondary border border-border text-foreground">
                    {offersCount + archivedCount}
                  </span>
                </div>

                {/* Stacked Branch Drop Zones */}
                <div className="flex-1 p-2.5 overflow-y-auto space-y-3">
                  {/* Visual Branch Connection Indicator */}
                  <div className="flex items-center justify-between text-[10px] font-medium text-muted-foreground bg-card/60 px-2.5 py-1.5 rounded-lg border border-border/40">
                    <span className="flex items-center gap-1.5">
                      <GitBranch className="h-3 w-3 text-purple-500" />
                      From Interviews
                    </span>
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <span>Branches into:</span>
                      <Split className="h-3 w-3 text-primary rotate-90" />
                    </span>
                  </div>

                  {/* Upper Branch: Selected / Offers */}
                  <SelectedBranchDropZone
                    apps={offersApps}
                    onAppClick={handleAppClick}
                    onEditTracking={handleOpenEdit}
                    onQuickStatusChange={handleQuickStatusChange}
                    onOpenOutcomeModal={handleOpenOutcomeModal}
                    maxHeight="max-h-[220px]"
                  />

                  {/* Branch Junction Splitter */}
                  <div className="relative flex items-center justify-center my-1">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-border/50"></div>
                    </div>
                    <span className="relative bg-background px-2 text-[10px] font-bold text-muted-foreground flex items-center gap-1 uppercase tracking-wider">
                      <Split className="h-3 w-3 text-primary rotate-90" />
                      Outcome Fork
                    </span>
                  </div>

                  {/* Lower Branch: Not Selected / Closed */}
                  <NotSelectedBranchDropZone
                    apps={archivedApps}
                    onAppClick={handleAppClick}
                    onEditTracking={handleOpenEdit}
                    onQuickStatusChange={handleQuickStatusChange}
                    onOpenOutcomeModal={handleOpenOutcomeModal}
                    maxHeight="max-h-[260px]"
                  />
                </div>
              </div>
            </div>
          )}
        </DndContext>
      </div>

      {/* ─── OUTCOME BRANCH & SWITCH MODAL ─────────────────────────────────── */}
      <BranchOutcomeModal
        app={outcomeModalApp}
        isOpen={isOutcomeModalOpen}
        onClose={() => setIsOutcomeModalOpen(false)}
        onSaveOutcome={handleSaveOutcome}
      />

      {/* ─── TRACKING EDIT MODAL ────────────────────────────────────────────── */}
      <Dialog
        open={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        title={`Track Application: ${editingApp?.organization?.name || "Company"}`}
        description="Update post-application milestone dates, OA deadlines, and portal access link."
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          {/* Status Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Pipeline Stage</label>
            <select
              value={editForm.status}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value as any })}
              className="w-full text-xs bg-secondary/50 border border-border rounded-lg p-2 font-medium text-foreground"
            >
              <option value="preparing_materials">Preparing Materials</option>
              <option value="submitted_or_outreach">Submitted / Outreach Sent</option>
              <option value="oa_or_initial_chat">OA / Initial Screening</option>
              <option value="interview_or_proposal">Interviews & Technical Rounds</option>
              <option value="offer_or_accepted">🎉 Offer Extended / Accepted</option>
              <option value="rejected">Not Selected / Rejected</option>
              <option value="ghosted">Ghosted / No Response</option>
              <option value="declined">Declined / Refused (by Student)</option>
              <option value="not_proceeded">Did Not Proceed / Discontinued</option>
              <option value="withdrawn">Withdrawn by Student</option>
            </select>
          </div>

          {/* Applied Date */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Submission / Applied Date</label>
            <Input
              type="date"
              value={editForm.applied_at}
              onChange={(e) => setEditForm({ ...editForm, applied_at: e.target.value })}
              className="text-xs h-8"
            />
          </div>

          {/* OA Date */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Online Assessment (OA) Deadline</label>
            <Input
              type="date"
              value={editForm.oa_date}
              onChange={(e) => setEditForm({ ...editForm, oa_date: e.target.value })}
              className="text-xs h-8"
            />
          </div>

          {/* Follow-up Date & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Follow-Up Date</label>
              <Input
                type="date"
                value={editForm.follow_up_date}
                onChange={(e) => setEditForm({ ...editForm, follow_up_date: e.target.value })}
                className="text-xs h-8"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Expected Decision Date</label>
              <Input
                type="date"
                value={editForm.decision_date}
                onChange={(e) => setEditForm({ ...editForm, decision_date: e.target.value })}
                className="text-xs h-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Follow-Up Notes</label>
            <Input
              placeholder="e.g. Email recruiter for test feedback..."
              value={editForm.follow_up_notes}
              onChange={(e) => setEditForm({ ...editForm, follow_up_notes: e.target.value })}
              className="text-xs h-8"
            />
          </div>

          {/* Portal Link */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Candidate Portal URL</label>
            <Input
              type="url"
              placeholder="https://jobs.lever.co/..."
              value={editForm.portal_url}
              onChange={(e) => setEditForm({ ...editForm, portal_url: e.target.value })}
              className="text-xs h-8"
            />
          </div>

          {/* Dialog Action Buttons */}
          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setIsDialogOpen(false)} className="text-xs">
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveTracking} className="bg-primary text-primary-foreground text-xs">
              Save Milestones
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

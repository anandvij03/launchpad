"use client";

import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation } from "@/components/providers/WorkspaceProvider";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, AlertCircle, ExternalLink, Plus } from "lucide-react";
import { cn, formatDate, toSafeExternalUrl } from "@/lib/utils";
import { useNow } from "@/lib/hooks";

const COLUMNS = [
  { id: "shortlisted", title: "Shortlisted", className: "col-span-1 md:col-span-2 lg:col-span-1 row-span-1", innerClassName: "flex flex-col gap-4" },
  { id: "requirements_mapped", title: "Requirements Mapped", className: "col-span-1 md:col-span-2 lg:col-span-1 row-span-1", innerClassName: "flex flex-col gap-4" },
  { id: "application_started", title: "Application Started", className: "col-span-1 md:col-span-2 lg:col-span-2 row-span-1", innerClassName: "grid grid-cols-1 xl:grid-cols-2 gap-4 content-start" },
  { id: "materials_complete", title: "Materials Complete", className: "col-span-1 lg:col-span-1 row-span-1", innerClassName: "flex flex-col gap-4" },
  { id: "submitted", title: "Submitted", className: "col-span-1 lg:col-span-1 row-span-1", innerClassName: "flex flex-col gap-4" },
  { id: "interview_additional_requested", title: "Interview / Additional", className: "col-span-1 lg:col-span-1 row-span-1", innerClassName: "flex flex-col gap-4" },
  { id: "decision_received", title: "Decision Received", className: "col-span-1 lg:col-span-1 row-span-1", innerClassName: "flex flex-col gap-4" },
] as const;

type Status = typeof COLUMNS[number]["id"];

// Ensure applications with old legacy statuses map to "application_started" in UI
function getMappedStatus(status: string) {
  if (["test_prep_in_progress", "sop_drafting", "lors_requested"].includes(status)) {
    return "application_started";
  }
  return status;
}

export function AcademiaKanbanBoard({ applications }: { applications: any[] }) {
  const router = useRouter();
  const updateStatus = useWorkspaceMutation(api.gradApplications.updateStatus);
  const [draggedAppId, setDraggedAppId] = useState<string | null>(null);

  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData("applicationId", id);
    setDraggedAppId(id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // Necessary to allow dropping
  };

  const handleDrop = async (e: React.DragEvent, newStatus: Status) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("applicationId");
    setDraggedAppId(null);
    if (!id) return;

    const app = applications.find(a => a._id === id);
    // Automatically map old unmapped statuses to application_started when dropping if needed
    // or just assume we have standard statuses
    if (app && app.status !== newStatus) {
      await updateStatus({ id: id as Id<"grad_applications">, status: newStatus });
    }
  };

  const appsByColumn = useMemo(() => {
    const getAppTargetDeadline = (item: any) => {
      const hasBiyearly = Boolean(item.program?.has_biyearly_intake);
      const target = item.program?.target_intake || "primary";
      if (hasBiyearly && target === "secondary" && item.program?.secondary_intake_deadline) {
        return item.program.secondary_scholarship_deadline || item.program.secondary_intake_deadline;
      }
      return item.program?.scholarship_deadline || item.program?.application_deadline || 0;
    };

    const grouped: Record<Status, any[]> = {
      shortlisted: [],
      requirements_mapped: [],
      application_started: [],
      materials_complete: [],
      submitted: [],
      interview_additional_requested: [],
      decision_received: [],
    };
    for (const app of applications) {
      const mapped = getMappedStatus(app.status) as Status;
      if (grouped[mapped]) {
        grouped[mapped].push(app);
      }
    }
    for (const col of COLUMNS) {
      grouped[col.id].sort((a, b) => getAppTargetDeadline(a) - getAppTargetDeadline(b));
    }
    return grouped;
  }, [applications]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 min-h-full pb-4 auto-rows-[400px]">
      {COLUMNS.map((col) => {
        const columnApps = appsByColumn[col.id];
        
        return (
          <div 
            key={col.id} 
            className={cn(
              "bg-secondary/30 rounded-2xl flex flex-col h-full border border-border/50 shadow-sm overflow-hidden",
              col.className
            )}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, col.id)}
          >
            <div className="p-4 border-b border-border/50 flex items-center justify-between font-semibold bg-secondary/10">
              <span className="uppercase tracking-wider text-muted-foreground text-xs">{col.title}</span>
              <span className="bg-academia/10 text-academia text-xs px-2.5 py-0.5 rounded-full font-bold">
                {columnApps.length}
              </span>
            </div>
            
            <div className={cn("flex-1 p-4 overflow-y-auto", col.innerClassName)}>
              {columnApps.map((app) => (
                <KanbanCard 
                  key={app._id} 
                  app={app} 
                  isDragging={draggedAppId === app._id}
                  onDragStart={(e) => handleDragStart(e, app._id)}
                  onClick={() => router.push(`/academia/${app.program._id}`)}
                />
              ))}
              {columnApps.length === 0 && (
                <div className="h-full flex items-center justify-center text-muted-foreground text-xs italic">
                  Drag applications here
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function KanbanCard({ app, isDragging, onDragStart, onClick }: { 
  app: any, 
  isDragging: boolean,
  onDragStart: (e: React.DragEvent) => void,
  onClick: () => void
}) {
  const hasBiyearly = Boolean(app.program.has_biyearly_intake);
  const targetIntake = app.program.target_intake || "primary";
  const isSecondary = hasBiyearly && targetIntake === "secondary";
  const isBoth = hasBiyearly && targetIntake === "both";

  const primaryTerm = app.program.primary_intake_term || "Fall";
  const secondaryTerm = app.program.secondary_intake_term || "Spring";

  // If "both" is selected, the earlier cycle (Fall) is prioritized per user instruction:
  // "If both cycles are selected, then it should be the one that is earlier, ie; fall."
  const isPrioritizingSecondary = isSecondary;
  const prioritizedTerm = isPrioritizingSecondary ? secondaryTerm : primaryTerm;
  const alternateTerm = isPrioritizingSecondary ? primaryTerm : secondaryTerm;

  const regularDeadline = isPrioritizingSecondary && app.program.secondary_intake_deadline
    ? app.program.secondary_intake_deadline
    : app.program.application_deadline;

  const scholarshipDeadline = isPrioritizingSecondary
    ? app.program.secondary_scholarship_deadline
    : app.program.scholarship_deadline;

  const opening = isPrioritizingSecondary && app.program.secondary_opening_date
    ? app.program.secondary_opening_date
    : app.program.application_opening_date;

  const altDeadline = isPrioritizingSecondary
    ? app.program.application_deadline
    : app.program.secondary_intake_deadline;

  const isRolling = app.program.rolling_admissions;

  const now = useNow();
  // Target scholarship deadline if it exists, otherwise regular deadline
  const targetDeadline = scholarshipDeadline || regularDeadline;
  const daysUntilDeadline = Math.ceil((targetDeadline - now) / (1000 * 60 * 60 * 24));
  
  let deadlineUrgency = "normal";
  if (daysUntilDeadline < 0) deadlineUrgency = "passed";
  else if (daysUntilDeadline <= 14) deadlineUrgency = "urgent";
  else if (daysUntilDeadline <= 30) deadlineUrgency = "soon";

  // Check if opened and not yet started
  const mappedStatus = getMappedStatus(app.status);
  const isOpened = Boolean((opening && now > opening) || isRolling);
  const isNotYetStarted = mappedStatus === "shortlisted" || mappedStatus === "requirements_mapped";
  const shouldHighlightOpen = isOpened && isNotYetStarted;

  // Determine card border styling with clear differentiation:
  let cardHighlightClass = "border-border/50";
  if (app.status !== "submitted" && app.status !== "decision_received") {
    if (deadlineUrgency === "urgent" || deadlineUrgency === "passed") {
      cardHighlightClass = "border-red-500/70 bg-red-500/5 shadow-sm shadow-red-500/10";
    } else if (shouldHighlightOpen) {
      cardHighlightClass = "border-emerald-500/70 bg-emerald-500/5 dark:bg-emerald-950/20 shadow-sm shadow-emerald-500/10";
    } else if (deadlineUrgency === "soon") {
      cardHighlightClass = "border-amber-500/50 bg-amber-500/5";
    }
  }

  return (
    <div 
      draggable
      onDragStart={onDragStart}
      onClick={onClick}
      className={cn(
        "bg-card border rounded-lg p-3 cursor-grab active:cursor-grabbing hover:border-primary/50 transition-all shadow-sm",
        isDragging ? "opacity-50 border-primary" : cardHighlightClass
      )}
    >
      <div className="text-xs font-semibold text-academia mb-1 truncate">
        {app.organization?.name || "Unknown University"}
      </div>
      <div className="font-medium text-sm leading-snug mb-2">
        {app.program.degree_type} {app.program.department}
      </div>

      {/* Prominently Highlight Targeted Intake Cycle */}
      {hasBiyearly && (
        <div className="mb-2.5 flex items-center justify-between gap-1.5 flex-wrap">
          <span className={cn(
            "text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1.5 shadow-2xs",
            isPrioritizingSecondary
              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
              : isBoth
                ? "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30"
                : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
          )}>
            <span className={cn(
              "w-1.5 h-1.5 rounded-full shrink-0",
              isPrioritizingSecondary ? "bg-amber-500" : isBoth ? "bg-blue-500" : "bg-emerald-500"
            )} />
            <span>
              {isPrioritizingSecondary
                ? `Target: ${secondaryTerm} Cycle`
                : isBoth
                  ? `Dual Target (${primaryTerm} Prioritized)`
                  : `Target: ${primaryTerm} Cycle`
              }
            </span>
          </span>
          {altDeadline && (
            <span className="text-[10px] text-muted-foreground/80">
              Alt: {formatDate(altDeadline)}
            </span>
          )}
        </div>
      )}
      
      <div className="flex flex-col gap-1.5 mt-2 border-t border-border/50 pt-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1 text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span className="flex flex-col">
              <span className={cn(
                scholarshipDeadline ? "font-semibold text-academia" : "font-semibold text-foreground",
                deadlineUrgency === "urgent" ? "text-red-500 font-bold" : ""
              )}>
                {hasBiyearly && (
                  <span className="opacity-80 font-normal mr-1">
                    [{prioritizedTerm}]:
                  </span>
                )}
                {scholarshipDeadline ? `Scholarship: ${formatDate(scholarshipDeadline)}` : formatDate(regularDeadline)}
                {isRolling && !scholarshipDeadline && " (Rolling)"}
              </span>
              {scholarshipDeadline && (
                <span className="text-[11px] opacity-80">
                  (Final App: {formatDate(regularDeadline)}{isRolling && " Rolling"})
                </span>
              )}
            </span>
          </div>
          {deadlineUrgency === "urgent" && <AlertCircle className="h-3 w-3 text-red-500 shrink-0" />}
        </div>
        {shouldHighlightOpen && (
          <div className={cn(
            "text-[10px] font-medium px-1.5 py-0.5 rounded w-fit border",
            isRolling 
              ? "text-purple-600 dark:text-purple-400 bg-purple-500/10 border-purple-500/20" 
              : "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
          )}>
            {hasBiyearly ? `${prioritizedTerm} Apps Open!` : (isRolling ? "Rolling Apps Open!" : "Applications Open!")}
          </div>
        )}
        <div className="mt-1">
          {toSafeExternalUrl(app.program.portal_url) ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                const safePortalUrl = toSafeExternalUrl(app.program.portal_url);
                if (safePortalUrl) {
                  window.open(safePortalUrl, '_blank', 'noopener,noreferrer');
                }
              }}
              className="w-full flex items-center justify-center gap-1 text-[10px] font-semibold bg-academia/10 text-academia hover:bg-academia/20 py-1.5 rounded transition-colors"
            >
              Continue Application <ExternalLink className="h-3 w-3" />
            </button>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                // This triggers the parent onClick which routes to the detail page
                // where the user can then add the portal link.
                onClick();
              }}
              className="w-full flex items-center justify-center gap-1 text-[10px] font-semibold bg-secondary/50 text-muted-foreground hover:bg-secondary py-1.5 rounded transition-colors border border-border border-dashed"
            >
              <Plus className="h-3 w-3" /> Add Portal Link
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

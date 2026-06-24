"use client";

import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, AlertCircle } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";

const COLUMNS = [
  { id: "shortlisted", title: "Shortlisted" },
  { id: "requirements_mapped", title: "Reqs Mapped" },
  { id: "test_prep_in_progress", title: "Test Prep" },
  { id: "sop_drafting", title: "SOP Drafting" },
  { id: "lors_requested", title: "LORs Requested" },
  { id: "materials_complete", title: "Materials Complete" },
  { id: "submitted", title: "Submitted" },
  { id: "interview_additional_requested", title: "Interview/Additional" },
  { id: "decision_received", title: "Decision" },
] as const;

type Status = typeof COLUMNS[number]["id"];

export function AcademiaKanbanBoard({ applications }: { applications: any[] }) {
  const router = useRouter();
  const updateStatus = useMutation(api.gradApplications.updateStatus);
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
    if (app && app.status !== newStatus) {
      await updateStatus({ id: id as Id<"grad_applications">, status: newStatus });
    }
  };

  return (
    <div className="flex h-full gap-4 overflow-x-auto pb-4">
      {COLUMNS.map((col) => {
        const columnApps = applications.filter(a => a.status === col.id);
        
        return (
          <div 
            key={col.id} 
            className="flex-none w-80 bg-secondary/30 rounded-xl flex flex-col h-full border border-border/50"
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, col.id)}
          >
            <div className="p-3 border-b border-border/50 flex items-center justify-between font-medium text-sm">
              <span className="uppercase tracking-wider text-muted-foreground text-xs">{col.title}</span>
              <span className="bg-secondary text-secondary-foreground text-xs px-2 py-0.5 rounded-full">
                {columnApps.length}
              </span>
            </div>
            
            <div className="flex-1 p-3 overflow-y-auto space-y-3">
              {columnApps.map((app) => (
                <KanbanCard 
                  key={app._id} 
                  app={app} 
                  isDragging={draggedAppId === app._id}
                  onDragStart={(e) => handleDragStart(e, app._id)}
                  onClick={() => router.push(`/academia/${app.program._id}`)}
                />
              ))}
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
  const deadline = app.program.application_deadline;
  const opening = app.program.application_opening_date;
  const isRolling = app.program.rolling_admissions;

  const now = Date.now();
  const daysUntilDeadline = Math.ceil((deadline - now) / (1000 * 60 * 60 * 24));
  
  let deadlineUrgency = "normal";
  if (daysUntilDeadline < 0) deadlineUrgency = "passed";
  else if (daysUntilDeadline <= 14) deadlineUrgency = "urgent";
  else if (daysUntilDeadline <= 30) deadlineUrgency = "soon";

  // Check if rolling and opened
  const isOpenedRolling = isRolling && opening && now > opening;

  return (
    <div 
      draggable
      onDragStart={onDragStart}
      onClick={onClick}
      className={cn(
        "bg-card border rounded-lg p-3 cursor-grab active:cursor-grabbing hover:border-primary/50 transition-colors shadow-sm",
        isDragging ? "opacity-50 border-primary" : "border-border/50",
        (deadlineUrgency === "urgent" || isOpenedRolling) && app.status !== "submitted" && app.status !== "decision_received" ? "border-red-500/50 bg-red-500/5" : ""
      )}
    >
      <div className="text-xs font-semibold text-academia mb-1">
        {app.organization?.name || "Unknown University"}
      </div>
      <div className="font-medium text-sm leading-snug mb-2">
        {app.program.degree_type} {app.program.department}
      </div>
      
      <div className="flex flex-col gap-1.5 mt-3 border-t border-border/50 pt-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1 text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span>
              {formatDate(deadline)}
              {isRolling && " (Rolling)"}
            </span>
          </div>
          {deadlineUrgency === "urgent" && <AlertCircle className="h-3 w-3 text-red-500" />}
        </div>
        {isOpenedRolling && (
          <div className="text-[10px] font-medium text-red-500 bg-red-500/10 px-1.5 py-0.5 rounded w-fit">
            Rolling Applications Open!
          </div>
        )}
      </div>
    </div>
  );
}

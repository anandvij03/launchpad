"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { DndContext, DragEndEvent, closestCorners } from "@dnd-kit/core";
import { useDroppable } from "@dnd-kit/core";
import { useDraggable } from "@dnd-kit/core";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building, Calendar, GripVertical } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";

const COLUMNS = [
  { id: "preparing_materials", label: "Preparing" },
  { id: "submitted_or_outreach", label: "Submitted / Outreach" },
  { id: "oa_or_initial_chat", label: "OA / Initial Chat" },
  { id: "interview_or_proposal", label: "Int. / Proposal" },
  { id: "terminal", label: "Terminal" }, // Virtual column for terminal states
];

const TERMINAL_STATES = ["offer_or_accepted", "rejected", "withdrawn", "ghosted"];

function ApplicationCard({ app, onClick }: { app: any; onClick: () => void }) {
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

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "bg-card rounded-md border border-border p-3 shadow-sm app-card flex flex-col gap-2 relative group",
        isDragging && "opacity-50 shadow-xl ring-2 ring-primary/50"
      )}
    >
      <div 
        className="absolute inset-0 z-0 cursor-pointer" 
        onClick={onClick}
      />
      <div className="absolute left-2 top-3 text-muted-foreground/50 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing z-10" {...attributes} {...listeners}>
        <GripVertical className="h-4 w-4" />
      </div>
      <div className="pl-5">
        <h4 className="text-sm font-medium text-foreground line-clamp-2 leading-snug">
          {app.opportunity?.title}
        </h4>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
          <Building className="h-3 w-3" />
          <span className="truncate">{app.organization?.name}</span>
        </div>
        {app.opportunity?.application_deadline && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
            <Calendar className="h-3 w-3" />
            <span>{formatDate(app.opportunity.application_deadline)}</span>
          </div>
        )}
      </div>

      {TERMINAL_STATES.includes(app.status) && (
        <div className="pl-5 mt-1">
          <span className={cn(
            "text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-sm",
            app.status === "offer_or_accepted" ? "bg-emerald-500/20 text-emerald-400" :
            app.status === "ghosted" ? "bg-muted text-muted-foreground" :
            "bg-destructive/20 text-destructive-foreground"
          )}>
            {app.status}
          </span>
        </div>
      )}
    </div>
  );
}

function KanbanColumn({ id, label, apps, onAppClick }: { id: string; label: string; apps: any[]; onAppClick: (app: any) => void }) {
  const { setNodeRef, isOver } = useDroppable({
    id: id,
  });

  return (
    <div className="flex flex-col flex-shrink-0 w-72 bg-secondary/20 rounded-lg border border-border/50 overflow-hidden h-full max-h-full">
      <div className="p-3 border-b border-border/50 bg-secondary/40 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </h3>
        <span className="text-xs font-medium text-muted-foreground bg-background px-1.5 rounded-full">
          {apps.length}
        </span>
      </div>
      
      <div
        ref={setNodeRef}
        className={cn(
          "flex-1 p-3 overflow-y-auto flex flex-col gap-3 transition-colors z-0",
          isOver && "kanban-col-drag-over"
        )}
      >
        {apps.map((app) => (
          <ApplicationCard key={app._id} app={app} onClick={() => onAppClick(app)} />
        ))}
      </div>
    </div>
  );
}

export function KanbanBoard() {
  const apps = useQuery(api.applications.listWithDetails);
  const updateStatus = useMutation(api.applications.updateStatus);
  const [selectedApp, setSelectedApp] = useState<any>(null);
  const router = useRouter();

  if (apps === undefined) {
    return <div className="p-4 text-sm text-muted-foreground">Loading pipeline...</div>;
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const appId = active.id as Id<"applications">;
    const activeApp = active.data.current?.app;
    let targetStatus = over.id as string;

    // Can't drag into "terminal" column generically, must pick a specific state
    // For now, if dragged to terminal, default to "rejected". (Better UI would prompt)
    if (targetStatus === "terminal") {
      targetStatus = "rejected"; 
    }

    if (activeApp && activeApp.status !== targetStatus) {
      updateStatus({ id: appId, status: targetStatus as any });
    }
  }

  const columnsWithApps = COLUMNS.map(col => {
    let colApps = [];
    if (col.id === "terminal") {
      colApps = apps.filter(a => TERMINAL_STATES.includes(a.status));
    } else {
      colApps = apps.filter(a => a.status === col.id);
    }
    return { ...col, apps: colApps };
  });

  return (
    <>
      <DndContext collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
        <div className="flex gap-4 h-[calc(100vh-16rem)] overflow-x-auto pb-4 items-start">
          {columnsWithApps.map((col) => (
            <KanbanColumn 
              key={col.id} 
              id={col.id} 
              label={col.label} 
              apps={col.apps} 
              onAppClick={(app) => router.push(`/8thsemapplications/${app._id}`)} 
            />
          ))}
        </div>
      </DndContext>
    </>
  );
}

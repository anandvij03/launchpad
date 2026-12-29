"use client";

import { useState } from "react";
import { Id } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { useWorkspace, useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { cn, formatDate } from "@/lib/utils";
import { EighthSemNoteModal } from "@/components/notes/EighthSemNoteModal";
import { MastersNoteModal } from "@/components/notes/MastersNoteModal";
import { BookOpen, Briefcase, GraduationCap, Clock, FileEdit, AlertCircle } from "lucide-react";
import { useFeedback } from "@/components/ui/feedback";

export default function NotesPage() {
  const { confirm } = useFeedback();
  const { useCaseConfig } = useWorkspace();
  const showAcademia = useCaseConfig.tracks.academia;
  const showIndustry = useCaseConfig.tracks.industry;
  const showBothTracks = showAcademia && showIndustry;

  const [tabOverride, setTabOverride] = useState<"all" | "8th_sem" | "masters">("all");
  const activeTab: "all" | "8th_sem" | "masters" = !showBothTracks
    ? showAcademia
      ? "masters"
      : "8th_sem"
    : tabOverride;
  const setActiveTab = setTabOverride;

  const notes = useWorkspaceQuery(api.notes.list, {
    track: activeTab === "all" ? undefined : activeTab,
  });
  
  const removeNote = useWorkspaceMutation(api.notes.remove);
  const updateNote = useWorkspaceMutation(api.notes.update);

  const [editingNoteId, setEditingNoteId] = useState<Id<"notes"> | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editType, setEditType] = useState<"decision_change" | "detail_altered" | "general_log">("general_log");

  const getIconForType = (type: string) => {
    switch(type) {
      case "decision_change": return <AlertCircle className="h-4 w-4 text-orange-500" />;
      case "detail_altered": return <FileEdit className="h-4 w-4 text-blue-500" />;
      default: return <BookOpen className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getTrackColor = (track: string) => {
    return track === "8th_sem" ? "text-industry border-industry bg-industry/10" : "text-academia border-academia bg-academia/10";
  };

  const getTrackIcon = (track: string) => {
    return track === "8th_sem" ? <Briefcase className="h-3 w-3" /> : <GraduationCap className="h-3 w-3" />;
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Notes & Changelog</h1>
          <p className="text-sm text-muted-foreground mt-1">Decision log and updates.</p>
        </div>
        <div className="flex gap-2">
          {showIndustry && (
            <EighthSemNoteModal>
              <Button variant="outline" className="text-industry border-industry/50 hover:bg-industry/10 h-8">
                <Briefcase className="h-4 w-4 mr-2" />
                Log Industry Note
              </Button>
            </EighthSemNoteModal>
          )}
          {showAcademia && (
            <MastersNoteModal>
              <Button variant="outline" className="text-academia border-academia/50 hover:bg-academia/10 h-8">
                <GraduationCap className="h-4 w-4 mr-2" />
                Log Master&apos;s Note
              </Button>
            </MastersNoteModal>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6 max-w-4xl">
        {showBothTracks && (
          <div className="mb-6 flex gap-2 border-b border-border/50 pb-2">
            <button
              onClick={() => setActiveTab("all")}
              className={cn("px-4 py-1.5 text-sm font-medium rounded-t-md transition-colors", activeTab === "all" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              All Logs
            </button>
            <button
              onClick={() => setActiveTab("8th_sem")}
              className={cn("px-4 py-1.5 text-sm font-medium rounded-t-md transition-colors", activeTab === "8th_sem" ? "bg-industry/20 text-industry" : "text-muted-foreground hover:text-foreground")}
            >
              Industry Track
            </button>
            <button
              onClick={() => setActiveTab("masters")}
              className={cn("px-4 py-1.5 text-sm font-medium rounded-t-md transition-colors", activeTab === "masters" ? "bg-academia/20 text-academia" : "text-muted-foreground hover:text-foreground")}
            >
              Master&apos;s Track
            </button>
          </div>
        )}

        <div className="space-y-4">
          {notes === undefined ? (
            <div className="text-sm text-muted-foreground">Loading notes...</div>
          ) : notes.length === 0 ? (
            <div className="text-center py-12 border border-border/50 rounded-md bg-secondary/10">
              <BookOpen className="h-8 w-8 text-muted-foreground mx-auto mb-3 opacity-50" />
              <h3 className="text-sm font-medium">No logs yet</h3>
              <p className="text-xs text-muted-foreground mt-1">Add a note to start tracking changes.</p>
            </div>
          ) : (
            <div className="relative border-l border-border/50 ml-3 space-y-8 pb-8">
              {notes.map((note) => (
                <div key={note._id} className="relative pl-6 group">
                  {/* Timeline dot */}
                  <div className="absolute -left-[5px] top-1 h-2.5 w-2.5 rounded-full bg-border" />
                  
                  <div className="bg-card border border-border/50 rounded-lg p-4 hover:border-border transition-colors relative">
                    <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => {
                          setEditingNoteId(note._id);
                          setEditContent(note.content);
                          setEditType(note.type as any);
                        }} 
                        className="text-xs text-primary hover:underline"
                      >
                        Edit
                      </button>
                      <button 
                        onClick={async () => {
                          if (await confirm({ title: "Delete this note?", confirmLabel: "Delete", destructive: true })) {
                            await removeNote({ id: note._id });
                          }
                        }} 
                        className="text-xs text-red-500 hover:underline"
                      >
                        Delete
                      </button>
                    </div>

                    {editingNoteId === note._id ? (
                      <div className="space-y-3">
                        <select 
                          value={editType} 
                          onChange={(e) => setEditType(e.target.value as any)}
                          className="w-full h-8 text-sm bg-secondary/50 border border-border/50 rounded-md px-2"
                        >
                          <option value="general_log">General Log</option>
                          <option value="decision_change">Decision Change</option>
                          <option value="detail_altered">Detail Altered</option>
                        </select>
                        <textarea 
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          className="w-full h-24 text-sm bg-secondary/50 border border-border/50 rounded-md p-2"
                        />
                        <div className="flex gap-2 justify-end">
                          <Button variant="ghost" size="sm" onClick={() => setEditingNoteId(null)}>Cancel</Button>
                          <Button size="sm" onClick={async () => {
                            if (editContent.trim()) {
                              await updateNote({ id: note._id, content: editContent, type: editType });
                              setEditingNoteId(null);
                            }
                          }}>Save</Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-4 mb-2 pr-16">
                          <div className="flex items-center gap-2">
                            {getIconForType(note.type)}
                            <span className="font-semibold text-sm capitalize">
                              {note.type.replace("_", " ")}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {formatDate(note._creationTime)}
                          </div>
                        </div>
                        
                        <p className="text-sm text-foreground whitespace-pre-wrap">{note.content}</p>
                        
                        <div className="mt-3 pt-3 border-t border-border/50 flex flex-wrap gap-2 items-center">
                          <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border", getTrackColor(note.track))}>
                            {getTrackIcon(note.track)}
                            {note.track === "8th_sem" ? "Industry Track" : "Academia Track"}
                          </span>
                          {note.entityName && (
                            <span className="text-xs text-muted-foreground font-medium bg-secondary px-2 py-0.5 rounded-md">
                              Linked to: {note.entityName}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

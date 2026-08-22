"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { FileText, Plus, Trash2, Edit2, Check, ExternalLink, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function ProgramSoPCard({ programId, programDetails }: { programId: Id<"programs">, programDetails: any }) {
  const updateProgram = useMutation(api.programs.update);
  const docs = useQuery(api.documents.listByTarget, { target_type: "program", target_id: programId });
  const saveDocument = useMutation(api.documents.saveDocument);
  const deleteDocument = useMutation(api.documents.deleteDocument);

  const [isEditingPrompts, setIsEditingPrompts] = useState(false);
  const [prompts, setPrompts] = useState<{ type: string; prompt: string; word_limit?: number | string }[]>(
    programDetails?.sop_prompts || []
  );

  const [newDocUrl, setNewDocUrl] = useState("");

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
  const sopDocs = docs?.filter(d => d.type === "sop") || [];

  return (
    <section className="bg-card border border-border/50 rounded-xl p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <FileText className="h-5 w-5 text-academia" />
          Statement of Purpose & Essays
        </h2>
        {!isEditingPrompts && (
          <Button variant="outline" size="sm" onClick={() => {
            setPrompts(programDetails?.sop_prompts || []);
            setIsEditingPrompts(true);
          }}>
            <Edit2 className="h-4 w-4 mr-2" /> Edit Prompts
          </Button>
        )}
      </div>

      <div className="space-y-6">
        {/* Prompts Section */}
        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider">Essay Prompts</h3>
          
          {isEditingPrompts ? (
            <div className="space-y-4">
              {prompts.map((p, idx) => (
                <div key={idx} className="p-4 border border-border/50 rounded-lg bg-secondary/10 space-y-3 relative">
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
                      <label className="text-xs font-medium text-muted-foreground">Essay Type</label>
                      <Input 
                        value={p.type} 
                        onChange={e => handleUpdatePrompt(idx, "type", e.target.value)} 
                        className="h-8 mt-1" 
                        placeholder="e.g. Statement of Purpose, Diversity Essay"
                      />
                    </div>
                    <div className="w-40">
                      <label className="text-xs font-medium text-muted-foreground whitespace-nowrap">Word / Page Limit</label>
                      <Input 
                        type="text"
                        value={p.word_limit || ""} 
                        onChange={e => handleUpdatePrompt(idx, "word_limit", e.target.value || undefined)} 
                        className="h-8 mt-1" 
                        placeholder="e.g. 500 words"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Prompt Description</label>
                    <Textarea 
                      value={p.prompt} 
                      onChange={e => handleUpdatePrompt(idx, "prompt", e.target.value)} 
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
                  <Button variant="ghost" size="sm" onClick={() => setIsEditingPrompts(false)}>Cancel</Button>
                  <Button size="sm" className="bg-academia text-white hover:bg-academia/90" onClick={handleSavePrompts}>
                    <Check className="h-4 w-4 mr-2" /> Save Prompts
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {programDetails?.sop_prompts && programDetails.sop_prompts.length > 0 ? (
                programDetails.sop_prompts.map((p: any, idx: number) => (
                  <details key={idx} className="group border border-border/50 rounded-lg bg-secondary/5 overflow-hidden">
                    <summary className="p-4 flex justify-between items-center cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-secondary/10 transition-colors">
                      <div className="flex items-center gap-3">
                        <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:-rotate-180" />
                        <h4 className="font-semibold text-sm">{p.type}</h4>
                      </div>
                      {p.word_limit && (
                        <span className="text-xs font-medium bg-academia/10 text-academia px-2 py-0.5 rounded-full">
                          {p.word_limit}{String(p.word_limit).match(/^\d+$/) ? " words" : ""}
                        </span>
                      )}
                    </summary>
                    <div className="px-4 pb-4 pt-1 border-t border-border/50">
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-2">{p.prompt}</p>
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

        {/* Linked Documents Section */}
        <div className="pt-4 border-t border-border/50">
          <h3 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider">Draft Documents</h3>
          
          <div className="space-y-3">
            {docs === undefined ? (
              <div className="animate-pulse h-12 bg-secondary/10 rounded-md" />
            ) : sopDocs.length === 0 ? (
              <p className="text-sm text-muted-foreground italic text-center py-2">No drafts linked yet.</p>
            ) : (
              sopDocs.map(doc => (
                <div key={doc._id} className="p-3 bg-secondary/10 border border-border/50 rounded-md flex justify-between items-center">
                  <div>
                    <p className="font-medium text-sm">Statement of Purpose Draft</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Version {doc.version}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a href={doc.file_url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10" onClick={() => deleteDocument({ id: doc._id })}>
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
                onChange={e => setNewDocUrl(e.target.value)}
                className="h-9 text-sm flex-1"
              />
              <Button size="sm" className="h-9 bg-academia text-white hover:bg-academia/90" onClick={handleAddDoc}>
                <Plus className="h-4 w-4 mr-2" /> Link Draft
              </Button>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}

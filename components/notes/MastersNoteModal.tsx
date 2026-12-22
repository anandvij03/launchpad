"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useFeedback } from "@/components/ui/feedback";

export function MastersNoteModal({ children }: { children: React.ReactNode }) {
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const programs = useWorkspaceQuery(api.programs.listWithOrg);
  const addNote = useWorkspaceMutation(api.notes.addMastersNote);

  const [formData, setFormData] = useState({
    type: "general_log" as "decision_change" | "detail_altered" | "general_log",
    content: "",
    programId: "",
  });

  const handleSubmit = async () => {
    if (!formData.content) {
      toast.error("Please enter note content.");
      return;
    }
    setIsSubmitting(true);
    try {
      await addNote({
        type: formData.type,
        content: formData.content,
        program_id: formData.programId ? formData.programId as any : undefined,
      });
      setOpen(false);
      setFormData({ type: "general_log", content: "", programId: "" });
    } catch (e: any) {
      toast.error("Error saving note: " + e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div onClick={() => setOpen(true)} className="inline-block">
        {children}
      </div>
      <Dialog 
        open={open} 
        onClose={() => setOpen(false)}
        title="Log Master's Note"
        className="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">Note Type</label>
            <Select 
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
              className="mt-1 w-full"
            >
              <option value="general_log">General Log</option>
              <option value="decision_change">Decision Change</option>
              <option value="detail_altered">Detail Altered</option>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium">Related Program <span className="text-muted-foreground font-normal">(Optional)</span></label>
            <Select 
              value={formData.programId}
              onChange={(e) => setFormData({ ...formData, programId: e.target.value })}
              className="mt-1 w-full"
            >
              <option value="">None</option>
              {programs?.map((prog) => (
                <option key={prog._id} value={prog._id}>
                  {prog.university} {prog.program_name ? `- ${prog.program_name}` : ''}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium">Note Content</label>
            <Textarea 
              placeholder="Describe the decision or detail change..."
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              className="mt-1 min-h-[100px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Log"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useFeedback } from "@/components/ui/feedback";

export function EighthSemNoteModal({ children }: { children: React.ReactNode }) {
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const opportunities = useWorkspaceQuery(api.opportunities.list, {});
  const addNote = useWorkspaceMutation(api.notes.addEighthSemNote);

  const [formData, setFormData] = useState({
    type: "general_log" as "decision_change" | "detail_altered" | "general_log",
    content: "",
    opportunityId: "",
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
        opportunity_id: formData.opportunityId ? formData.opportunityId as any : undefined,
      });
      setOpen(false);
      setFormData({ type: "general_log", content: "", opportunityId: "" });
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
        title="Log Industry Note"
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
            <label className="text-sm font-medium">Related Opportunity <span className="text-muted-foreground font-normal">(Optional)</span></label>
            <Select 
              value={formData.opportunityId}
              onChange={(e) => setFormData({ ...formData, opportunityId: e.target.value })}
              className="mt-1 w-full"
            >
              <option value="">None</option>
              {opportunities?.map((opp) => (
                <option key={opp._id} value={opp._id}>{opp.title}</option>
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

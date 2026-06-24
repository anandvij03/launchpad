"use client";

import { useState } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Check, X, Building, Calendar, FileText } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/utils";

export function DraftQueue() {
  const drafts = useQuery(api.opportunities.listWithOrg, { status: "draft" });
  const acceptDraft = useMutation(api.opportunities.acceptDraft);
  const discardDraft = useMutation(api.opportunities.discardDraft);
  const updateOpp = useMutation(api.opportunities.update);
  const updateOrg = useMutation(api.organizations.update);
  const calculateScore = useAction(api.ai.scoreFit);

  const [selectedDraft, setSelectedDraft] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [isScoring, setIsScoring] = useState(false);

  const handleSave = async () => {
    if (!selectedDraft) return;
    
    // Update opportunity
    const oppFields: any = {};
    if (editForm.title !== undefined) oppFields.title = editForm.title;
    if (editForm.jd_text !== undefined) oppFields.jd_text = editForm.jd_text;
    if (editForm.application_deadline !== undefined) oppFields.application_deadline = editForm.application_deadline;
    
    if (Object.keys(oppFields).length > 0) {
      await updateOpp({ id: selectedDraft._id, ...oppFields });
    }

    // Update organization
    if (selectedDraft.organization) {
      const orgFields: any = {};
      if (editForm.orgName !== undefined) orgFields.name = editForm.orgName;
      if (editForm.orgType !== undefined) orgFields.type = editForm.orgType;
      if (editForm.orgLocation !== undefined) orgFields.location = editForm.orgLocation;
      if (editForm.orgWebsite !== undefined) orgFields.website = editForm.orgWebsite;
      if (editForm.orgQsRanking !== undefined) orgFields.qs_ranking = editForm.orgQsRanking;

      if (Object.keys(orgFields).length > 0) {
        await updateOrg({ id: selectedDraft.organization._id, ...orgFields });
      }
    }

    setSelectedDraft(null);
    setEditForm({});
  };

  const handleScoreFit = async () => {
    if (!selectedDraft) return;
    setIsScoring(true);
    try {
      await calculateScore({
        textToScore: selectedDraft.jd_text,
        opportunityId: selectedDraft._id,
      });
      // Updating UI is handled by Convex reactivity as the drafts query will update automatically
    } catch (e: any) {
      alert(e.message || "Failed to calculate score.");
    } finally {
      setIsScoring(false);
    }
  };

  if (drafts === undefined) {
    return <div className="text-sm text-muted-foreground p-4">Loading drafts...</div>;
  }

  if (drafts.length === 0) {
    return (
      <div className="text-sm text-muted-foreground p-4 bg-secondary/20 rounded-md border border-border/50">
        Draft queue is empty. Paste a JD or add an opportunity to get started.
      </div>
    );
  }

  return (
    <>
      <div className="flex gap-4 overflow-x-auto pb-4 snap-x">
        {drafts.map((draft) => (
          <div
            key={draft._id}
            onClick={() => {
              setSelectedDraft(draft);
              setEditForm({});
            }}
            className="flex-shrink-0 w-80 bg-card rounded-lg border border-border p-4 flex flex-col gap-3 shadow-sm snap-start cursor-pointer hover:border-primary/50 transition-colors"
          >
            <div>
              <div className="flex justify-between items-start">
                <h3 className="font-semibold text-foreground line-clamp-2">
                  {draft.title}
                </h3>
                {draft.fit_score !== undefined && (
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ml-2 shrink-0 ${draft.fit_score >= 80 ? 'bg-green-100 text-green-800' : draft.fit_score >= 50 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>
                    {draft.fit_score} Fit
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
                <Building className="h-3.5 w-3.5" />
                <span className="truncate">
                  {draft.organization?.name} • {draft.organization?.location}
                </span>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <div className="flex items-start gap-1.5 text-xs text-muted-foreground mb-2">
                <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <div className="line-clamp-4 leading-relaxed">
                  {draft.jd_text}
                </div>
              </div>

              {draft.application_deadline && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>
                    Deadline: {formatDate(draft.application_deadline)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex gap-2 mt-auto pt-3 border-t border-border/50">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 border-destructive/30 text-destructive hover:bg-destructive/10"
                onClick={(e) => { e.stopPropagation(); discardDraft({ id: draft._id }); }}
              >
                <X className="h-3.5 w-3.5 mr-1" />
                Discard
              </Button>
              <Button
                size="sm"
                className="flex-1"
                onClick={(e) => { e.stopPropagation(); acceptDraft({ id: draft._id }); }}
              >
                <Check className="h-3.5 w-3.5 mr-1" />
                Accept
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog 
        open={!!selectedDraft} 
        onClose={() => {
          setSelectedDraft(null);
          setEditForm({});
        }}
        title="Draft Details"
        className="max-w-2xl"
      >
        {selectedDraft && (
          <div className="space-y-6 mt-4">
            <div className="flex items-center justify-between bg-muted/30 p-4 rounded-md border border-border/50">
              <div>
                <h3 className="font-semibold">AI Fit Score</h3>
                <p className="text-sm text-muted-foreground">
                  {selectedDraft.fit_score !== undefined 
                    ? `Score: ${selectedDraft.fit_score}/100` 
                    : "Not scored yet."}
                </p>
                {selectedDraft.fit_rationale && (
                  <p className="text-sm mt-2 italic border-l-2 pl-2 border-primary/50">
                    "{selectedDraft.fit_rationale}"
                  </p>
                )}
              </div>
              <Button variant="secondary" onClick={handleScoreFit} disabled={isScoring}>
                {isScoring ? "Scoring..." : "Calculate Fit"}
              </Button>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Title</label>
              <Input 
                value={editForm.title ?? selectedDraft.title} 
                onChange={e => setEditForm({ ...editForm, title: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Deadline</label>
              <Input 
                type="date"
                value={
                  editForm.application_deadline 
                    ? new Date(editForm.application_deadline).toISOString().split('T')[0]
                    : selectedDraft.application_deadline 
                      ? new Date(selectedDraft.application_deadline).toISOString().split('T')[0]
                      : ""
                }
                onChange={e => setEditForm({ ...editForm, application_deadline: e.target.value ? new Date(e.target.value).getTime() : undefined })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Job Description / Notes</label>
              <Textarea 
                className="min-h-[150px]"
                value={editForm.jd_text ?? selectedDraft.jd_text} 
                onChange={e => setEditForm({ ...editForm, jd_text: e.target.value })}
              />
            </div>

            <div className="bg-muted/30 p-4 rounded-md border border-border/50">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2"><Building className="h-4 w-4 text-muted-foreground"/> Organization Details</h3>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Organization Name</label>
                  <Input 
                    className="mt-1"
                    value={editForm.orgName ?? selectedDraft.organization?.name ?? ""} 
                    onChange={e => setEditForm({ ...editForm, orgName: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Type</label>
                    <select 
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors mt-1"
                      value={editForm.orgType ?? selectedDraft.organization?.type ?? "company"} 
                      onChange={e => setEditForm({ ...editForm, orgType: e.target.value })}
                    >
                      <option value="company">Company</option>
                      <option value="university">University</option>
                      <option value="research_lab">Research Lab</option>
                      <option value="government">Government</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Location</label>
                    <Input 
                      className="mt-1"
                      value={editForm.orgLocation ?? selectedDraft.organization?.location ?? ""} 
                      onChange={e => setEditForm({ ...editForm, orgLocation: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Website</label>
                    <Input 
                      type="url"
                      className="mt-1"
                      value={editForm.orgWebsite ?? selectedDraft.organization?.website ?? ""} 
                      onChange={e => setEditForm({ ...editForm, orgWebsite: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">QS Ranking (Optional)</label>
                    <Input 
                      type="number"
                      className="mt-1"
                      value={editForm.orgQsRanking ?? selectedDraft.organization?.qs_ranking ?? ""} 
                      onChange={e => setEditForm({ ...editForm, orgQsRanking: e.target.value ? parseInt(e.target.value) : undefined })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => {
                setSelectedDraft(null);
                setEditForm({});
              }}>Cancel</Button>
              <Button onClick={handleSave}>Save Changes</Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

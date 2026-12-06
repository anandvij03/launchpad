"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Plus, Banknote, Link as LinkIcon, Calendar, Trash2, Edit2, CheckCircle2, Circle, XCircle, ExternalLink, Sparkles, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toSafeExternalUrl, toDateInputValue, fromDateInputValue } from "@/lib/utils";

interface ProgramFundingCardProps {
  programId: Id<"programs">;
  programDetails: any;
}

export function ProgramFundingCard({ programId, programDetails }: ProgramFundingCardProps) {
  const scholarships = useWorkspaceQuery(api.scholarships.getByProgram, { program_id: programId });
  const createScholarship = useWorkspaceMutation(api.scholarships.create);
  const updateScholarship = useWorkspaceMutation(api.scholarships.update);
  const updateScholarshipStatus = useWorkspaceMutation(api.scholarships.updateStatus);
  const deleteScholarship = useWorkspaceMutation(api.scholarships.remove);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<Id<"scholarships"> | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    provider: "Internal",
    amount: "",
    deadline: "",
    link: "",
    application_portal: "",
    status: "exploring" as any,
    applied_at: "",
    decision_date: "",
    follow_up_date: "",
    follow_up_notes: "",
    requirements: "",
    notes: "",
  });

  const handleOpenNew = () => {
    setEditingId(null);
    setFormData({
      name: "",
      provider: "Internal",
      amount: "",
      deadline: "",
      link: "",
      application_portal: "",
      status: "exploring",
      applied_at: "",
      decision_date: "",
      follow_up_date: "",
      follow_up_notes: "",
      requirements: "",
      notes: "",
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (item: any) => {
    setEditingId(item._id);
    setFormData({
      name: item.name,
      provider: item.provider || "Internal",
      amount: item.amount || "",
      deadline: toDateInputValue(item.deadline),
      link: item.link || "",
      application_portal: item.application_portal || "",
      status: item.status,
      applied_at: toDateInputValue(item.applied_at),
      decision_date: toDateInputValue(item.decision_date),
      follow_up_date: toDateInputValue(item.follow_up_date),
      follow_up_notes: item.follow_up_notes || "",
      requirements: item.requirements || "",
      notes: item.notes || "",
    });
    setIsDialogOpen(true);
  };

  const handleQuickStatusChange = async (id: Id<"scholarships">, newStatus: string) => {
    await updateScholarshipStatus({
      id,
      status: newStatus as any,
      applied_at: newStatus === "applied" ? Date.now() : undefined,
    });
  };

  const handleSave = async () => {
    if (!formData.name) return;

    const payload: any = {
      name: formData.name,
      provider: formData.provider,
      amount: formData.amount || undefined,
      deadline: fromDateInputValue(formData.deadline) ?? (editingId ? null : undefined),
      link: formData.link || undefined,
      application_portal: formData.application_portal || undefined,
      status: formData.status,
      applied_at: fromDateInputValue(formData.applied_at) ?? (formData.status === "applied" ? Date.now() : (editingId ? null : undefined)),
      decision_date: fromDateInputValue(formData.decision_date) ?? (editingId ? null : undefined),
      follow_up_date: fromDateInputValue(formData.follow_up_date) ?? (editingId ? null : undefined),
      follow_up_notes: formData.follow_up_notes || (editingId ? null : undefined),
      requirements: formData.requirements || undefined,
      notes: formData.notes || undefined,
      program_id: programId,
    };

    if (editingId) {
      await updateScholarship({ id: editingId, ...payload });
    } else {
      await createScholarship(payload);
    }

    setIsDialogOpen(false);
  };

  const handleDelete = async (id: Id<"scholarships">) => {
    await deleteScholarship({ id });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "awarded": return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case "rejected": return <XCircle className="h-4 w-4 text-red-500" />;
      case "applied": return <Circle className="h-4 w-4 text-blue-500 fill-blue-500/20" />;
      default: return <Circle className="h-4 w-4 text-muted-foreground" />;
    }
  };

  return (
    <div className="bg-card border border-border/50 rounded-xl p-6 relative">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Banknote className="h-5 w-5 text-academia" />
          Funding & Scholarships
        </h2>
        <Button size="sm" onClick={handleOpenNew}>
          <Plus className="h-4 w-4 mr-2" /> Add Funding
        </Button>
      </div>

      <div className="space-y-4">
        {!scholarships ? (
          <div className="animate-pulse flex space-x-4">
            <div className="flex-1 space-y-4 py-1">
              <div className="h-4 bg-secondary rounded w-3/4"></div>
              <div className="space-y-2">
                <div className="h-4 bg-secondary rounded"></div>
                <div className="h-4 bg-secondary rounded w-5/6"></div>
              </div>
            </div>
          </div>
        ) : scholarships.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground text-sm bg-secondary/20 rounded-lg border border-dashed border-border/50">
            No funding sources logged yet.
          </div>
        ) : (
          scholarships.map((scholarship: any) => (
            <div key={scholarship._id} className="p-4 border border-border/50 rounded-lg bg-background hover:border-academia/30 transition-colors group">
              <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenEdit(scholarship)}>
                  <Edit2 className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(scholarship._id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-medium flex items-center gap-2">
                    {getStatusIcon(scholarship.status)}
                    {scholarship.name}
                  </h3>
                  <div className="flex items-center flex-wrap gap-2 sm:gap-4 mt-2 text-sm text-muted-foreground">
                    <span className="bg-secondary px-2 py-0.5 rounded-full text-xs">
                      {scholarship.provider}
                    </span>
                    <select
                      value={scholarship.status}
                      onChange={(e) => handleQuickStatusChange(scholarship._id, e.target.value)}
                      className={`text-xs font-medium rounded-md px-2 py-0.5 border cursor-pointer bg-background transition-colors focus:outline-none ${
                        scholarship.status === 'awarded' ? 'bg-green-500/10 text-green-600 border-green-500/30' :
                        scholarship.status === 'rejected' ? 'bg-red-500/10 text-red-600 border-red-500/30' :
                        scholarship.status === 'applied' ? 'bg-blue-500/10 text-blue-600 border-blue-500/30' :
                        'bg-muted/50 text-muted-foreground border-border/50'
                      }`}
                    >
                      <option value="exploring">Exploring</option>
                      <option value="applied">Applied</option>
                      <option value="awarded">Awarded</option>
                      <option value="rejected">Rejected</option>
                    </select>
                    {scholarship.amount && <span>{scholarship.amount}</span>}

                    {scholarship.status === 'applied' ? (
                      <>
                        <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Applied{scholarship.applied_at ? ` on ${new Date(scholarship.applied_at).toLocaleDateString()}` : ""}
                        </span>
                        {scholarship.decision_date && (
                          <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                            <Sparkles className="h-3.5 w-3.5" />
                            Result: {new Date(scholarship.decision_date).toLocaleDateString()}
                          </span>
                        )}
                        {scholarship.follow_up_date && (
                          <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <Clock className="h-3.5 w-3.5" />
                            Follow-up: {new Date(scholarship.follow_up_date).toLocaleDateString()}
                          </span>
                        )}
                      </>
                    ) : scholarship.status === 'awarded' ? (
                      <span className="flex items-center gap-1 text-green-600 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Awarded
                      </span>
                    ) : scholarship.status === 'rejected' ? (
                      <span className="flex items-center gap-1 text-red-500 font-medium">
                        <XCircle className="h-3.5 w-3.5" /> Not Selected
                      </span>
                    ) : (
                      scholarship.deadline && (
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          Due: {new Date(scholarship.deadline).toLocaleDateString()}
                        </span>
                      )
                    )}

                    {toSafeExternalUrl(scholarship.link) && (
                      <a href={toSafeExternalUrl(scholarship.link)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-academia hover:underline">
                        <LinkIcon className="h-3.5 w-3.5" /> Info
                      </a>
                    )}
                    {toSafeExternalUrl(scholarship.application_portal) && (
                      <a href={toSafeExternalUrl(scholarship.application_portal)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-500 font-medium hover:underline">
                        <ExternalLink className="h-3.5 w-3.5" /> Portal
                      </a>
                    )}
                    {!scholarship.application_portal && toSafeExternalUrl(programDetails?.portal_url) && (
                      <a href={toSafeExternalUrl(programDetails?.portal_url)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-500 font-medium hover:underline">
                        <ExternalLink className="h-3.5 w-3.5" /> Program Portal
                      </a>
                    )}
                  </div>
                  {scholarship.status === 'applied' && scholarship.follow_up_notes && (
                    <div className="mt-2 text-xs bg-amber-500/10 text-amber-700 dark:text-amber-400 p-2 rounded-md border border-amber-500/20">
                      Check-in Note: {scholarship.follow_up_notes}
                    </div>
                  )}
                </div>
              </div>
              
              {scholarship.requirements && (
                <div className="mt-3 text-sm">
                  <strong className="text-muted-foreground">Requirements:</strong>
                  <p className="mt-1">{scholarship.requirements}</p>
                </div>
              )}
              {scholarship.notes && (
                <div className="mt-2 text-sm">
                  <strong className="text-muted-foreground">Notes:</strong>
                  <p className="mt-1">{scholarship.notes}</p>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <Dialog 
        open={isDialogOpen} 
        onClose={() => setIsDialogOpen(false)}
        title={editingId !== null ? "Edit Funding" : "Add Funding"}
        className="sm:max-w-[500px]"
      >
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="text-sm font-medium">Name</label>
              <Input 
                value={formData.name} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Dean's Fellowship"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Provider</label>
              <select 
                value={formData.provider}
                onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="Internal">Internal (University)</option>
                <option value="External">External</option>
                <option value="Government">Government</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Amount</label>
              <Input 
                value={formData.amount} 
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                placeholder="e.g. $10,000 or Full Tuition"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Deadline</label>
              <Input 
                type="date"
                value={formData.deadline} 
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Status</label>
              <select 
                value={formData.status}
                onChange={(e) => {
                  const newStatus = e.target.value as any;
                  setFormData({ 
                    ...formData, 
                    status: newStatus,
                    applied_at: newStatus === "applied" && !formData.applied_at ? toDateInputValue(Date.now()) : formData.applied_at,
                  });
                }}
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="exploring">Exploring</option>
                <option value="applied">Applied</option>
                <option value="awarded">Awarded</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            {formData.status === "applied" && (
              <div className="col-span-2 p-3 rounded-lg border border-blue-500/20 bg-blue-500/5 space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Post-Application Tracking
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium">Applied Date</label>
                    <Input 
                      type="date"
                      value={formData.applied_at} 
                      onChange={(e) => setFormData({ ...formData, applied_at: e.target.value })}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium">Expected Decision Date</label>
                    <Input 
                      type="date"
                      value={formData.decision_date} 
                      onChange={(e) => setFormData({ ...formData, decision_date: e.target.value })}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-xs font-medium">Follow-up Check Date</label>
                    <Input 
                      type="date"
                      value={formData.follow_up_date} 
                      onChange={(e) => setFormData({ ...formData, follow_up_date: e.target.value })}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-xs font-medium">Follow-up / Portal Check Note</label>
                    <Input 
                      value={formData.follow_up_notes} 
                      onChange={(e) => setFormData({ ...formData, follow_up_notes: e.target.value })}
                      placeholder="e.g. Check portal for interview or status"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}
            <div className="col-span-2 md:col-span-1">
              <label className="text-sm font-medium">Info Link</label>
              <Input 
                type="url"
                value={formData.link} 
                onChange={(e) => setFormData({ ...formData, link: e.target.value })}
                placeholder="https://..."
                className="mt-1"
              />
            </div>
            <div className="col-span-2 md:col-span-1">
              <label className="text-sm font-medium">Application Portal</label>
              <Input 
                type="url"
                value={formData.application_portal} 
                onChange={(e) => setFormData({ ...formData, application_portal: e.target.value })}
                placeholder="https://apply..."
                className="mt-1"
              />
            </div>
            <div className="col-span-2">
              <label className="text-sm font-medium">Requirements</label>
              <Textarea 
                value={formData.requirements} 
                onChange={(e) => setFormData({ ...formData, requirements: e.target.value })}
                placeholder="e.g. Separate essay required, specific demographic..."
                className="mt-1 h-20"
              />
            </div>
            <div className="col-span-2">
              <label className="text-sm font-medium">Notes</label>
              <Textarea 
                value={formData.notes} 
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Any other notes..."
                className="mt-1 h-20"
              />
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleSave}>Save</Button>
        </div>
      </Dialog>
    </div>
  );
}

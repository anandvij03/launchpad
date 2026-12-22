"use client";

import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button, buttonClassName } from "@/components/ui/button";
import { ArrowLeft, Banknote, Calendar, Link as LinkIcon, Plus, Pencil, Trash2, CheckCircle2, Circle, XCircle, ExternalLink, Clock, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Id } from "@/convex/_generated/dataModel";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn, toSafeExternalUrl, toDateInputValue, fromDateInputValue } from "@/lib/utils";
import { useFeedback } from "@/components/ui/feedback";

export default function ScholarshipsPage() {
  const { confirm } = useFeedback();
  const scholarships = useWorkspaceQuery(api.scholarships.listAll);
  const createScholarship = useWorkspaceMutation(api.scholarships.create);
  const updateScholarship = useWorkspaceMutation(api.scholarships.update);
  const updateScholarshipStatus = useWorkspaceMutation(api.scholarships.updateStatus);
  const deleteScholarship = useWorkspaceMutation(api.scholarships.remove);

  const programsList = useWorkspaceQuery(api.programs.listWithOrg); // To link scholarships to specific programs
  const gradApps = useWorkspaceQuery(api.gradApplications.getPipeline) || [];
  const persons = useWorkspaceQuery(api.persons.listWithOrg) || [];

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<Id<"scholarships"> | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    provider: "External",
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
    program_id: "none" as string,
  });

  if (scholarships === undefined || programsList === undefined) {
    return <div className="p-8 text-center animate-pulse">Loading scholarships...</div>;
  }

  const handleOpenNew = () => {
    setEditingId(null);
    setFormData({
      name: "",
      provider: "External",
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
      program_id: "none",
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (item: any) => {
    setEditingId(item._id);
    setFormData({
      name: item.name,
      provider: item.provider,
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
      program_id: item.program_id || "none",
    });
    setIsDialogOpen(true);
  };

  const handleQuickStatusChange = async (id: Id<"scholarships">, newStatus: string) => {
    await updateScholarshipStatus({
      id,
      status: newStatus as any,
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
      program_id: formData.program_id !== "none" ? (formData.program_id as Id<"programs">) : (editingId ? null : undefined),
    };

    if (editingId) {
      await updateScholarship({ id: editingId, ...payload });
    } else {
      await createScholarship(payload);
    }

    setIsDialogOpen(false);
  };

  const handleDelete = async (id: Id<"scholarships">) => {
    if (
      await confirm({
        title: "Delete this scholarship?",
        confirmLabel: "Delete",
        destructive: true,
      })
    ) {
      await deleteScholarship({ id });
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "awarded": return <CheckCircle2 className="h-5 w-5 text-green-500" />;
      case "rejected": return <XCircle className="h-5 w-5 text-red-500" />;
      case "applied": return <Circle className="h-5 w-5 text-blue-500 fill-blue-500/20" />;
      default: return <Circle className="h-5 w-5 text-muted-foreground" />;
    }
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/academia" className="text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
          </div>
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Banknote className="h-4 w-4 text-green-500" /> Scholarships & Funding
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/academia/tests" className={buttonClassName({ variant: "outline", size: "sm" })}>
            Tests & Exams
          </Link>
          <Button size="sm" className="bg-green-600 text-white hover:bg-green-700" onClick={handleOpenNew}>
            <Plus className="h-4 w-4 mr-2" /> Add Scholarship
          </Button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        {scholarships.length === 0 ? (
          <div className="text-center p-12 border border-border/50 border-dashed rounded-xl bg-card">
            <Banknote className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
            <h3 className="text-lg font-medium">No scholarships found</h3>
            <p className="text-sm text-muted-foreground mt-1 mb-4">Start tracking funding opportunities here.</p>
            <Button className="bg-green-600 text-white hover:bg-green-700" onClick={handleOpenNew}>
              Add Scholarship
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {scholarships.map((scholarship: any) => (
              <div key={scholarship._id} className="bg-card border border-border/50 rounded-xl overflow-hidden flex flex-col">
                <div className="p-5 flex-1">
                  <div className="flex justify-between items-start gap-4 mb-2">
                    <h3 className="text-lg font-semibold leading-tight flex items-start gap-2">
                      <span className="mt-0.5">{getStatusIcon(scholarship.status)}</span>
                      {scholarship.name}
                    </h3>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-2 mb-4">
                    <span className="px-2 py-0.5 rounded-md bg-secondary/80 text-xs font-medium text-secondary-foreground border border-border/50">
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
                  </div>

                  <div className="space-y-2 text-sm text-muted-foreground">
                    {scholarship.amount && (
                      <div className="flex items-center gap-2 text-foreground font-medium">
                        <Banknote className="h-4 w-4 text-green-500" />
                        {scholarship.amount}
                      </div>
                    )}

                    {scholarship.status === 'applied' ? (
                      <>
                        <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-medium">
                          <CheckCircle2 className="h-4 w-4" />
                          Applied{scholarship.applied_at ? ` on ${new Date(scholarship.applied_at).toLocaleDateString()}` : " • Awaiting Decision"}
                        </div>
                        {scholarship.decision_date && (
                          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                            <Sparkles className="h-4 w-4" />
                            Decision Expected: {new Date(scholarship.decision_date).toLocaleDateString()}
                          </div>
                        )}
                        {scholarship.follow_up_date && (
                          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                            <Clock className="h-4 w-4" />
                            Follow-up: {new Date(scholarship.follow_up_date).toLocaleDateString()}
                          </div>
                        )}
                        {scholarship.follow_up_notes && (
                          <div className="text-xs bg-amber-500/10 text-amber-700 dark:text-amber-400 p-2 rounded-md border border-amber-500/20">
                            Check-in Note: {scholarship.follow_up_notes}
                          </div>
                        )}
                      </>
                    ) : scholarship.status === 'awarded' ? (
                      <div className="flex items-center gap-2 text-green-600 font-medium">
                        <CheckCircle2 className="h-4 w-4" />
                        Funding Awarded
                      </div>
                    ) : scholarship.status === 'rejected' ? (
                      <div className="flex items-center gap-2 text-red-500 font-medium">
                        <XCircle className="h-4 w-4" />
                        Decision Received: Not Selected
                      </div>
                    ) : (
                      scholarship.deadline && (
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4" />
                          Due: {new Date(scholarship.deadline).toLocaleDateString()}
                        </div>
                      )
                    )}

                    {scholarship.program && (
                      <div className="flex items-center gap-2 text-academia">
                        <ArrowLeft className="h-4 w-4 rotate-180" />
                        Linked to: {scholarship.program.program_name} 
                        {scholarship.organization && ` (${scholarship.organization.name})`}
                      </div>
                    )}
                    {toSafeExternalUrl(scholarship.link) && (
                      <a href={toSafeExternalUrl(scholarship.link)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-blue-500 hover:underline">
                        <LinkIcon className="h-4 w-4" /> Info Link
                      </a>
                    )}
                    {toSafeExternalUrl(scholarship.application_portal) && (
                      <a href={toSafeExternalUrl(scholarship.application_portal)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-academia font-medium hover:underline">
                        <ExternalLink className="h-4 w-4" /> Application Portal
                      </a>
                    )}
                    {!scholarship.application_portal && toSafeExternalUrl(scholarship.program?.portal_url) && (
                      <a href={toSafeExternalUrl(scholarship.program?.portal_url)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-academia font-medium hover:underline">
                        <ExternalLink className="h-4 w-4" /> Program Application Portal
                      </a>
                    )}

                    {/* Assigned Recommenders for this Scholarship */}
                    {(() => {
                      if (!scholarship.program_id) return null;
                      const app = gradApps.find((a: any) => a.program_id === scholarship.program_id);
                      const assignedLors = app?.lor_status || [];
                      if (assignedLors.length === 0) return null;

                      return (
                        <div className="pt-2.5 border-t border-border/40 space-y-1.5">
                          <div className="text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Users className="h-3 w-3 text-academia" />
                              <span>Assigned Recommenders ({assignedLors.length})</span>
                            </span>
                            <Link href="/academia/recommenders" className="text-[10px] text-academia hover:underline">
                              Manage &rarr;
                            </Link>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {assignedLors.map((lor: any) => {
                              const rec = persons.find((p: any) => p._id === lor.recommender_id);
                              if (!rec) return null;
                              return (
                                <span
                                  key={lor.recommender_id}
                                  className={cn(
                                    "text-[10px] px-2 py-0.5 rounded font-medium border flex items-center gap-1",
                                    lor.status === "submitted"
                                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-semibold"
                                      : "bg-secondary/70 text-foreground border-border/50"
                                  )}
                                >
                                  {rec.name}
                                  <span className="text-[9px] text-muted-foreground capitalize">
                                    ({lor.status === "submitted" ? "✓ Done" : lor.status.replace("_", " ")})
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {(scholarship.requirements || scholarship.notes) && (
                    <div className="mt-4 pt-4 border-t border-border/50 space-y-3">
                      {scholarship.requirements && (
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Requirements</h4>
                          <p className="text-sm line-clamp-3">{scholarship.requirements}</p>
                        </div>
                      )}
                      {scholarship.notes && (
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Notes</h4>
                          <p className="text-sm line-clamp-2">{scholarship.notes}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                
                <div className="bg-secondary/20 p-3 border-t border-border/50 flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(scholarship)}>
                    <Pencil className="h-4 w-4 mr-2" /> Edit
                  </Button>
                  <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => handleDelete(scholarship._id)}>
                    <Trash2 className="h-4 w-4 mr-2" /> Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <Dialog 
        open={isDialogOpen} 
        onClose={() => setIsDialogOpen(false)}
        title={editingId ? "Edit Scholarship" : "Add Scholarship"}
        className="sm:max-w-[500px]"
      >
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="text-sm font-medium">Name</label>
              <Input 
                value={formData.name} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Fulbright Scholar Program"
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
                <option value="External">External / Independent</option>
                <option value="Government">Government</option>
                <option value="Internal">Internal (University)</option>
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
            <div className="col-span-2">
              <label className="text-sm font-medium">Link to Program</label>
              <select 
                value={formData.program_id}
                onChange={(e) => setFormData({ ...formData, program_id: e.target.value })}
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="none">Not linked to a specific program (Global)</option>
                {programsList?.map((p: any) => (
                  <option key={p._id} value={p._id}>
                    {p.organization?.name ? `${p.organization.name} - ` : ''}{p.program_name} {p.department ? `(${p.department})` : ''}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground mt-1">If this scholarship is specific to a university/program, select it here.</p>
            </div>
            <div className="col-span-2 md:col-span-1">
              <label className="text-sm font-medium">Info Link / URL</label>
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

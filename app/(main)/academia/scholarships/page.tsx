"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Banknote, Calendar, Link as LinkIcon, Plus, Pencil, Trash2, CheckCircle2, Circle, XCircle, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Id } from "@/convex/_generated/dataModel";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function ScholarshipsPage() {
  const scholarships = useQuery(api.scholarships.listAll);
  const createScholarship = useMutation(api.scholarships.create);
  const updateScholarship = useMutation(api.scholarships.update);
  const deleteScholarship = useMutation(api.scholarships.remove);

  const programsList = useQuery(api.programs.listWithOrg); // To link scholarships to specific programs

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
      deadline: item.deadline ? new Date(item.deadline).toISOString().split('T')[0] : "",
      link: item.link || "",
      application_portal: item.application_portal || "",
      status: item.status,
      requirements: item.requirements || "",
      notes: item.notes || "",
      program_id: item.program_id || "none",
    });
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name) return;

    const payload = {
      name: formData.name,
      provider: formData.provider,
      amount: formData.amount || undefined,
      deadline: formData.deadline ? new Date(formData.deadline).getTime() : undefined,
      link: formData.link || undefined,
      application_portal: formData.application_portal || undefined,
      status: formData.status,
      requirements: formData.requirements || undefined,
      notes: formData.notes || undefined,
      program_id: formData.program_id !== "none" ? (formData.program_id as Id<"programs">) : undefined,
    };

    if (editingId) {
      await updateScholarship({ id: editingId, ...payload });
    } else {
      await createScholarship(payload);
    }

    setIsDialogOpen(false);
  };

  const handleDelete = async (id: Id<"scholarships">) => {
    if (confirm("Are you sure you want to delete this scholarship?")) {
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
          <Button variant="outline" size="sm" onClick={() => window.location.href = '/academia/tests'}>
            Tests & Exams
          </Button>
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
                    <span className={`px-2 py-0.5 rounded-md text-xs font-medium border ${
                      scholarship.status === 'awarded' ? 'bg-green-500/10 text-green-600 border-green-500/20' :
                      scholarship.status === 'rejected' ? 'bg-red-500/10 text-red-600 border-red-500/20' :
                      scholarship.status === 'applied' ? 'bg-blue-500/10 text-blue-600 border-blue-500/20' :
                      'bg-muted/50 text-muted-foreground border-border/50'
                    }`}>
                      {scholarship.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="space-y-2 text-sm text-muted-foreground">
                    {scholarship.amount && (
                      <div className="flex items-center gap-2 text-foreground font-medium">
                        <Banknote className="h-4 w-4 text-green-500" />
                        {scholarship.amount}
                      </div>
                    )}
                    {scholarship.deadline && (
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4" />
                        Due: {new Date(scholarship.deadline).toLocaleDateString()}
                      </div>
                    )}
                    {scholarship.program && (
                      <div className="flex items-center gap-2 text-academia">
                        <ArrowLeft className="h-4 w-4 rotate-180" />
                        Linked to: {scholarship.program.program_name} 
                        {scholarship.organization && ` (${scholarship.organization.name})`}
                      </div>
                    )}
                    {scholarship.link && (
                      <a href={scholarship.link} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-blue-500 hover:underline">
                        <LinkIcon className="h-4 w-4" /> Info Link
                      </a>
                    )}
                    {scholarship.application_portal && (
                      <a href={scholarship.application_portal} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-academia font-medium hover:underline">
                        <ExternalLink className="h-4 w-4" /> Application Portal
                      </a>
                    )}
                    {!scholarship.application_portal && scholarship.program?.portal_url && (
                      <a href={scholarship.program.portal_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-academia font-medium hover:underline">
                        <ExternalLink className="h-4 w-4" /> Program Application Portal
                      </a>
                    )}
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
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="exploring">Exploring</option>
                <option value="applied">Applied</option>
                <option value="awarded">Awarded</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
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

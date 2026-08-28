"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Plus, Banknote, Link as LinkIcon, Calendar, Trash2, Edit2, CheckCircle2, Circle, XCircle, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

interface ProgramFundingCardProps {
  programId: Id<"programs">;
  programDetails: any;
}

export function ProgramFundingCard({ programId, programDetails }: ProgramFundingCardProps) {
  const scholarships = useQuery(api.scholarships.getByProgram, { program_id: programId });
  const createScholarship = useMutation(api.scholarships.create);
  const updateScholarship = useMutation(api.scholarships.update);
  const deleteScholarship = useMutation(api.scholarships.remove);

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
      deadline: item.deadline ? new Date(item.deadline).toISOString().split('T')[0] : "",
      link: item.link || "",
      application_portal: item.application_portal || "",
      status: item.status,
      requirements: item.requirements || "",
      notes: item.notes || "",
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
                  <div className="flex items-center flex-wrap gap-4 mt-2 text-sm text-muted-foreground">
                    <span className="bg-secondary px-2 py-0.5 rounded-full text-xs">
                      {scholarship.provider}
                    </span>
                    {scholarship.amount && <span>{scholarship.amount}</span>}
                    {scholarship.deadline && (
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(scholarship.deadline).toLocaleDateString()}
                      </span>
                    )}
                    {scholarship.link && (
                      <a href={scholarship.link} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-academia hover:underline">
                        <LinkIcon className="h-3.5 w-3.5" /> Info
                      </a>
                    )}
                    {scholarship.application_portal && (
                      <a href={scholarship.application_portal} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-blue-500 font-medium hover:underline">
                        <ExternalLink className="h-3.5 w-3.5" /> Portal
                      </a>
                    )}
                    {!scholarship.application_portal && programDetails?.portal_url && (
                      <a href={programDetails.portal_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-blue-500 font-medium hover:underline">
                        <ExternalLink className="h-3.5 w-3.5" /> Program Portal
                      </a>
                    )}
                  </div>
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
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="exploring">Exploring</option>
                <option value="applied">Applied</option>
                <option value="awarded">Awarded</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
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
    </section>
  );
}

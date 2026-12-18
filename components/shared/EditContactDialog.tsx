"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useFeedback } from "@/components/ui/feedback";

interface EditContactDialogProps {
  contact: any;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditContactDialog({ contact, open, onOpenChange }: EditContactDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={() => onOpenChange(false)}
      title="Edit Contact"
      className="max-w-md"
    >
      {open ? (
        <EditContactForm
          key={contact._id}
          contact={contact}
          onClose={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  );
}

function EditContactForm({ contact, onClose }: { contact: any; onClose: () => void }) {
  const { toast, confirm } = useFeedback();
  const updateContact = useWorkspaceMutation(api.persons.update);
  const removeContact = useWorkspaceMutation(api.persons.remove);
  const orgs = useWorkspaceQuery(api.organizations.list);

  const [formData, setFormData] = useState({
    name: contact.name || "",
    role: contact.role || "other",
    orgId: contact.organization_id || "",
    orgName: "", // for new org
    email: contact.email || "",
    linkedin_url: contact.linkedin_url || "",
    profile_url: contact.profile_url || "",
    relationship_type: contact.relationship_type || "cold",
    notes: contact.notes || "",
    research_areas: contact.research_areas ? contact.research_areas.join(", ") : "",
  });

  const [isCreatingOrg, setIsCreatingOrg] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const createOrg = useWorkspaceMutation(api.organizations.create);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      if (!formData.name) {
        toast.error("Name is required");
        setIsSubmitting(false);
        return;
      }

      const researchAreas = formData.research_areas
        ? formData.research_areas.split(",").map((s: string) => s.trim()).filter(Boolean)
        : undefined;

      let finalOrgId = formData.orgId;
      if (isCreatingOrg && formData.orgName) {
        finalOrgId = await createOrg({
          name: formData.orgName,
          type: "university", // Assume university by default for now
          location: "Unknown",
          website: ""
        });
      }

      await updateContact({
        id: contact._id,
        name: formData.name,
        role: formData.role,
        organization_id: finalOrgId || undefined,
        email: formData.email,
        linkedin_url: formData.linkedin_url || undefined,
        profile_url: formData.profile_url || undefined,
        relationship_type: formData.relationship_type,
        notes: formData.notes,
        research_areas: researchAreas,
      });

      onClose();
    } catch (e: any) {
      toast.error("Failed to update contact: " + e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
      <div className="space-y-4 pt-2">
        
        <div>
          <label className="text-sm font-medium">Name</label>
          <Input 
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="mt-1"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Role</label>
            <select 
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
              className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="professor_pi">Professor / PI</option>
              <option value="recruiter">Recruiter</option>
              <option value="recommender">Recommender</option>
              <option value="alumnus">Alumnus</option>
              <option value="hr_contact">HR Contact</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium">Relationship</label>
            <select 
              value={formData.relationship_type}
              onChange={(e) => setFormData({ ...formData, relationship_type: e.target.value as any })}
              className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="cold">Cold</option>
              <option value="warm_intro">Warm Intro</option>
              <option value="met_in_person">Met in Person</option>
              <option value="existing_mentor">Existing Mentor</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium">Organization</label>
          {!isCreatingOrg ? (
            <div className="flex gap-2">
              <select 
                value={formData.orgId} 
                onChange={(e) => setFormData({ ...formData, orgId: e.target.value })}
                className="flex h-9 flex-1 rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Select organization...</option>
                {orgs?.map(o => (
                  <option key={o._id} value={o._id}>{o.name}</option>
                ))}
              </select>
              <Button variant="outline" onClick={() => setIsCreatingOrg(true)}>New</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input 
                placeholder="Organization Name" 
                value={formData.orgName}
                onChange={(e) => setFormData({ ...formData, orgName: e.target.value })}
                className="flex-1"
              />
              <Button variant="outline" onClick={() => setIsCreatingOrg(false)}>Cancel</Button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Email</label>
            <Input 
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="mt-1"
            />
          </div>
          <div>
            <label className="text-sm font-medium">LinkedIn URL</label>
            <Input 
              type="url"
              value={formData.linkedin_url}
              onChange={(e) => setFormData({ ...formData, linkedin_url: e.target.value })}
              className="mt-1"
            />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium">Profile URL</label>
          <Input 
            type="url"
            value={formData.profile_url}
            onChange={(e) => setFormData({ ...formData, profile_url: e.target.value })}
            className="mt-1"
            placeholder="https://..."
          />
        </div>

        {formData.role === "professor_pi" && (
          <div>
            <label className="text-sm font-medium">Research Areas (comma separated)</label>
            <Input 
              value={formData.research_areas}
              onChange={(e) => setFormData({ ...formData, research_areas: e.target.value })}
              className="mt-1"
              placeholder="Machine Learning, NLP"
            />
          </div>
        )}

        <div>
          <label className="text-sm font-medium">Notes</label>
          <Textarea 
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            className="mt-1 h-20"
          />
        </div>

        <div className="pt-2 flex items-center justify-between gap-2 border-t border-border/40">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={async () => {
              const ok = await confirm({
                title: `Delete "${formData.name}"?`,
                description:
                  "This will permanently delete this contact and remove any LOR or advisor assignments.",
                confirmLabel: "Delete Contact",
                destructive: true,
              });
              if (ok) {
                setIsSubmitting(true);
                try {
                  await removeContact({ id: contact._id });
                  onClose();
                } catch (err: any) {
                  if (err?.message?.includes("Could not find public function")) {
                    await updateContact({ id: contact._id, role: "professor_pi" });
                    toast.info(
                      `"${formData.name}" was unassigned from recommender slots. Deploy the latest Convex functions to permanently delete contacts.`
                    );
                    onClose();
                  } else {
                    toast.error("Failed to delete contact: " + err.message);
                  }
                } finally {
                  setIsSubmitting(false);
                }
              }
            }}
            disabled={isSubmitting}
          >
            Delete Contact
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </div>
  );
}

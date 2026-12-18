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

export function AddContactDialog({ 
  children, 
  defaultRole = "professor_pi" 
}: { 
  children: React.ReactNode, 
  defaultRole?: "recruiter" | "professor_pi" | "alumnus" | "hr_contact" | "recommender" | "other" 
}) {
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  
  const orgs = useWorkspaceQuery(api.organizations.list);
  const programs = useWorkspaceQuery(api.programs.listWithOrg);
  
  const createContact = useWorkspaceMutation(api.persons.create);
  const createOrg = useWorkspaceMutation(api.organizations.create);

  const [formData, setFormData] = useState({
    name: "",
    role: defaultRole,
    orgId: "",
    orgName: "", // for new org
    email: "",
    linkedin_url: "",
    profile_url: "",
    relationship_type: "cold" as "cold" | "warm_intro" | "met_in_person" | "existing_mentor",
    notes: "",
    linked_program_id: "", // optional
  });

  const [isCreatingOrg, setIsCreatingOrg] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      if (!formData.name) {
        toast.error("Name is required");
        setIsSubmitting(false);
        return;
      }

      let finalOrgId = formData.orgId;
      if (isCreatingOrg || !finalOrgId) {
        if (!formData.orgName) {
          toast.error("Organization name is required");
          setIsSubmitting(false);
          return;
        }
        finalOrgId = await createOrg({
          name: formData.orgName,
          type: "university", // default for contacts, could be company
          location: "Unknown",
          website: "",
        });
      }

      await createContact({
        name: formData.name,
        role: formData.role,
        organization_id: finalOrgId as any,
        email: formData.email,
        linkedin_url: formData.linkedin_url,
        profile_url: formData.profile_url,
        relationship_type: formData.relationship_type,
        notes: formData.notes,
        linked_program_ids: formData.linked_program_id ? [formData.linked_program_id as any] : undefined,
      });

      setOpen(false);
      setFormData({
        name: "",
        role: "professor_pi",
        orgId: "",
        orgName: "",
        email: "",
        linkedin_url: "",
        profile_url: "",
        relationship_type: "cold",
        notes: "",
        linked_program_id: "",
      });
    } catch (e: any) {
      toast.error("Failed to create contact: " + e.message);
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
        title="Add New Contact"
        className="max-w-md"
      >
        <div className="space-y-4">
          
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
              <Select 
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
                className="w-full mt-1"
              >
                <option value="professor_pi">Professor / PI</option>
                <option value="recruiter">Recruiter</option>
                <option value="recommender">Recommender</option>
                <option value="alumnus">Alumnus</option>
                <option value="hr_contact">HR Contact</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">Relationship</label>
              <Select 
                value={formData.relationship_type}
                onChange={(e) => setFormData({ ...formData, relationship_type: e.target.value as any })}
                className="w-full mt-1"
              >
                <option value="cold">Cold</option>
                <option value="warm_intro">Warm Intro</option>
                <option value="met_in_person">Met in Person</option>
                <option value="existing_mentor">Existing Mentor</option>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">Organization</label>
            {!isCreatingOrg ? (
              <div className="flex gap-2">
                <Select 
                  value={formData.orgId} 
                  onChange={(e) => setFormData({ ...formData, orgId: e.target.value })}
                  className="flex-1"
                >
                  <option value="">Select organization...</option>
                  {orgs?.map(o => (
                    <option key={o._id} value={o._id}>{o.name}</option>
                  ))}
                </Select>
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
            <div>
              <label className="text-sm font-medium">Profile URL</label>
              <Input 
                type="url"
                value={formData.profile_url}
                onChange={(e) => setFormData({ ...formData, profile_url: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">Link to Program (Optional)</label>
            <Select 
              value={formData.linked_program_id}
              onChange={(e) => setFormData({ ...formData, linked_program_id: e.target.value })}
              className="w-full mt-1"
            >
              <option value="">None</option>
              {programs?.map(p => (
                <option key={p._id} value={p._id}>{p.university} - {p.department}</option>
              ))}
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium">Notes / Research Areas</label>
            <Textarea 
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="mt-1"
              placeholder="If PI, paste research areas here to help AI fit scoring..."
            />
          </div>

        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Add Contact"}
          </Button>
        </div>
      </Dialog>
    </>
  );
}

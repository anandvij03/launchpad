"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/form";
import { Plus } from "lucide-react";

export function AddProgramDialog({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const orgs = useWorkspaceQuery(api.organizations.list);
  const createOrg = useWorkspaceMutation(api.organizations.create);
  const createProgram = useWorkspaceMutation(api.programs.create);

  const [formData, setFormData] = useState({
    universityName: "",
    orgId: "", // if selecting existing
    programName: "",
    department: "",
    degree_type: "",
    funding_type: "self_funded" as "funded_assistantship" | "self_funded" | "mixed_unclear",
    deadline: "",
    scholarship_deadline: "",
    application_opening_date: "",
    orgWebsite: "",
    programWebsite: "",
    tier: "match" as "reach" | "match" | "safety",
    preference_rank: "",
    lor_count: "",
    has_biyearly_intake: false,
    primary_intake_term: "Fall",
    secondary_intake_term: "Spring",
    secondary_intake_deadline: "",
    secondary_opening_date: "",
    target_intake: "primary" as "primary" | "secondary" | "both",
  });

  const [isCreatingOrg, setIsCreatingOrg] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      let finalOrgId = formData.orgId;

      if (isCreatingOrg || !finalOrgId) {
        if (!formData.universityName) {
          alert("Please enter a University Name");
          setIsSubmitting(false);
          return;
        }
        finalOrgId = await createOrg({
          name: formData.universityName,
          type: "university",
          location: "Unknown", // Can be updated later
          website: formData.orgWebsite,
        });
      }

      await createProgram({
        university: formData.universityName || (orgs?.find(o => o._id === finalOrgId)?.name || "Unknown"),
        program_name: formData.programName || undefined,
        department: formData.department,
        degree_type: formData.degree_type,
        organization_id: finalOrgId as any,
        funding_type: formData.funding_type,
        application_opening_date: formData.application_opening_date ? new Date(formData.application_opening_date).getTime() : undefined,
        application_deadline: formData.deadline ? new Date(formData.deadline).getTime() : Date.now(),
        scholarship_deadline: formData.scholarship_deadline ? new Date(formData.scholarship_deadline).getTime() : undefined,
        website: formData.programWebsite,
        tier: formData.tier,
        preference_rank: formData.preference_rank ? parseInt(formData.preference_rank) : undefined,
        lor_count: formData.lor_count !== "" ? Math.max(0, parseInt(formData.lor_count) || 0) : undefined,
        has_biyearly_intake: formData.has_biyearly_intake,
        primary_intake_term: formData.has_biyearly_intake ? (formData.primary_intake_term || "Fall") : undefined,
        secondary_intake_term: formData.has_biyearly_intake ? (formData.secondary_intake_term || "Spring") : undefined,
        secondary_intake_deadline: formData.has_biyearly_intake && formData.secondary_intake_deadline ? new Date(formData.secondary_intake_deadline).getTime() : undefined,
        secondary_opening_date: formData.has_biyearly_intake && formData.secondary_opening_date ? new Date(formData.secondary_opening_date).getTime() : undefined,
        target_intake: formData.has_biyearly_intake ? formData.target_intake : undefined,
      });

      setOpen(false);
      setFormData({
        universityName: "",
        orgId: "",
        programName: "",
        department: "",
        degree_type: "MS",
        funding_type: "self_funded",
        deadline: "",
        scholarship_deadline: "",
        application_opening_date: "",
        orgWebsite: "",
        programWebsite: "",
        tier: "match",
        preference_rank: "",
        lor_count: "",
        has_biyearly_intake: false,
        primary_intake_term: "Fall",
        secondary_intake_term: "Spring",
        secondary_intake_deadline: "",
        secondary_opening_date: "",
        target_intake: "primary",
      });
    } catch (error: any) {
      alert("Failed to add program: " + error.message);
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
        title="Add Program to Shortlist"
        className="max-w-md"
      >
        <div className="space-y-4">
          
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">University / Organization</label>
            {!isCreatingOrg ? (
              <div className="flex gap-2">
                <Select 
                  value={formData.orgId} 
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData({ ...formData, orgId: val });
                  }}
                  className="flex-1"
                >
                  <option value="">Select an organization...</option>
                  {orgs?.filter(o => o.type === "university").map(o => (
                    <option key={o._id} value={o._id}>{o.name}</option>
                  ))}
                </Select>
                <Button variant="outline" onClick={() => setIsCreatingOrg(true)}>New</Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <Input 
                    placeholder="University Name" 
                    value={formData.universityName}
                    onChange={(e) => setFormData({ ...formData, universityName: e.target.value })}
                    className="flex-1"
                  />
                  <Button variant="outline" onClick={() => setIsCreatingOrg(false)}>Cancel</Button>
                </div>
                <Input 
                  placeholder="University Website (e.g. https://mit.edu)" 
                  value={formData.orgWebsite}
                  onChange={(e) => setFormData({ ...formData, orgWebsite: e.target.value })}
                  type="url"
                  className="mt-1"
                />
              </div>
            )}
          </div>

          <div>
            <label className="text-sm font-medium">Program Name <span className="text-muted-foreground font-normal">(Optional)</span></label>
            <Input 
              placeholder="e.g. Master of Science in Computer Science" 
              value={formData.programName}
              onChange={(e) => setFormData({ ...formData, programName: e.target.value })}
              className="mt-1"
            />
          </div>

          <div>
            <label className="text-sm font-medium">Department / Field</label>
            <Input 
              placeholder="e.g. Aerospace Engineering" 
              value={formData.department}
              onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Degree Type</label>
              <Input 
                placeholder="e.g. MS, PhD, MFA"
                value={formData.degree_type}
                onChange={(e) => setFormData({ ...formData, degree_type: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Tier</label>
              <Select 
                value={formData.tier}
                onChange={(e) => setFormData({ ...formData, tier: e.target.value as any })}
                className="w-full mt-1"
              >
                <option value="reach">Reach</option>
                <option value="match">Match</option>
                <option value="safety">Safety</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Funding Type</label>
              <Select 
                value={formData.funding_type}
                onChange={(e) => setFormData({ ...formData, funding_type: e.target.value as any })}
                className="w-full mt-1"
              >
                <option value="self_funded">Self Funded</option>
                <option value="funded_assistantship">Assistantship / Funded</option>
                <option value="mixed_unclear">Mixed / Unclear</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-sm font-medium">Opening Date (Opt)</label>
              <Input 
                type="date"
                value={formData.application_opening_date}
                onChange={(e) => setFormData({ ...formData, application_opening_date: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Regular Deadline</label>
              <Input 
                type="date"
                value={formData.deadline}
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Scholarship (Opt)</label>
              <Input 
                type="date"
                value={formData.scholarship_deadline}
                onChange={(e) => setFormData({ ...formData, scholarship_deadline: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>

          {/* Biyearly Intake Section */}
          <div className="border border-border/60 rounded-lg p-3 bg-secondary/10 space-y-3">
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formData.has_biyearly_intake}
                onChange={(e) => setFormData({ ...formData, has_biyearly_intake: e.target.checked })}
                className="rounded border-border text-academia focus:ring-academia"
              />
              <span>Biyearly Intake (e.g. Fall & Spring)</span>
            </label>

            {formData.has_biyearly_intake && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground">Primary Cycle</label>
                    <Input
                      value={formData.primary_intake_term}
                      onChange={(e) => setFormData({ ...formData, primary_intake_term: e.target.value })}
                      placeholder="Fall"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Secondary Cycle</label>
                    <Input
                      value={formData.secondary_intake_term}
                      onChange={(e) => setFormData({ ...formData, secondary_intake_term: e.target.value })}
                      placeholder="Spring"
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground">Secondary Deadline</label>
                    <Input
                      type="date"
                      value={formData.secondary_intake_deadline}
                      onChange={(e) => setFormData({ ...formData, secondary_intake_deadline: e.target.value })}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Secondary Opening (Opt)</label>
                    <Input
                      type="date"
                      value={formData.secondary_opening_date}
                      onChange={(e) => setFormData({ ...formData, secondary_opening_date: e.target.value })}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Target Evaluation</label>
                    <Select
                      value={formData.target_intake}
                      onChange={(e) => setFormData({ ...formData, target_intake: e.target.value as any })}
                      className="mt-1 h-8 text-xs w-full bg-background"
                    >
                      <option value="primary">Primary ({formData.primary_intake_term || "Fall"})</option>
                      <option value="secondary">Secondary ({formData.secondary_intake_term || "Spring"})</option>
                      <option value="both">Evaluate Both Cycles</option>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Program Website</label>
              <Input 
                type="url"
                placeholder="https://..." 
                value={formData.programWebsite}
                onChange={(e) => setFormData({ ...formData, programWebsite: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Preference Rank</label>
              <Input 
                type="number"
                min="1"
                placeholder="e.g. 1" 
                value={formData.preference_rank}
                onChange={(e) => setFormData({ ...formData, preference_rank: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">LORs Required <span className="text-muted-foreground font-normal">(0 if institute requires none)</span></label>
            <Input 
              type="number"
              min="0"
              max="10"
              placeholder="e.g. 0 or 3" 
              value={formData.lor_count}
              onChange={(e) => setFormData({ ...formData, lor_count: e.target.value })}
              className="mt-1"
            />
          </div>

        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? "Adding..." : "Add Program"}
          </Button>
        </div>
      </Dialog>
    </>
  );
}

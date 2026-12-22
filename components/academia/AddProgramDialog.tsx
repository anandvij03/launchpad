"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/form";
import { Plus, CheckCircle2, X } from "lucide-react";
import { UniversityNameField } from "./UniversityNameField";
import { CatalogProgramField } from "./CatalogProgramField";
import {
  ExtractedProgramFields,
  IngestMode,
  SmartIngestPanel,
} from "@/components/shared/SmartIngestPanel";
import { useFeedback } from "@/components/ui/feedback";

export function AddProgramDialog({ children }: { children: React.ReactNode }) {
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  const [ingestMode, setIngestMode] = useState<IngestMode>("manual");
  const [extractNotice, setExtractNotice] = useState<string | null>(null);
  const [extractedLocation, setExtractedLocation] = useState("");
  const [extractedRankingNote, setExtractedRankingNote] = useState("");
  const [rorId, setRorId] = useState("");
  const [catalogSelection, setCatalogSelection] = useState(false);
  const orgs = useWorkspaceQuery(api.organizations.list);
  const createOrg = useWorkspaceMutation(api.organizations.create);
  const createProgram = useWorkspaceMutation(api.programs.create);

  const [formData, setFormData] = useState({
    universityName: "",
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

  const universities = orgs?.filter(org => org.type === "university") ?? [];
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const name = formData.universityName.trim();
      const matches = universities.filter(org => org.name.trim().toLowerCase() === name.toLowerCase());
      const existing = matches.length === 1 ? matches[0] : undefined;
      let finalOrgId = existing?._id;

      if (!finalOrgId) {
        if (!name) {
          toast.error("Please enter a University Name");
          setIsSubmitting(false);
          return;
        }
        finalOrgId = await createOrg({
          name,
          type: "university",
          location: extractedLocation.trim() || "Unknown",
          website: formData.orgWebsite,
        });
      }

      await createProgram({
        university: existing?.name ?? name,
        program_name: formData.programName || undefined,
        department: formData.department,
        degree_type: formData.degree_type,
        organization_id: finalOrgId,
        ranking_note: extractedRankingNote.trim() || undefined,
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
      setIngestMode("manual");
      setExtractNotice(null);
      setExtractedLocation("");
      setExtractedRankingNote("");
      setRorId("");
      setCatalogSelection(false);
      setFormData({
        universityName: "",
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
      toast.error("Failed to add program: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExtractedProgram = (data: ExtractedProgramFields) => {
    setRorId("");
    setCatalogSelection(false);
    if (data.location) setExtractedLocation(data.location);
    if (data.ranking_note) setExtractedRankingNote(data.ranking_note);
    setFormData((prev) => ({
      ...prev,
      universityName: data.university || prev.universityName,
      orgWebsite: data.university_website || prev.orgWebsite,
      programName: data.program_name || prev.programName,
      department: data.department || prev.department,
      degree_type: data.degree_type || prev.degree_type,
      funding_type: data.funding_type || prev.funding_type,
      application_opening_date:
        data.application_opening_iso || prev.application_opening_date,
      deadline: data.application_deadline_iso || prev.deadline,
      scholarship_deadline:
        data.scholarship_deadline_iso || prev.scholarship_deadline,
      programWebsite: data.program_website || prev.programWebsite,
      tier: data.tier || prev.tier,
      lor_count:
        data.lor_count !== null && data.lor_count !== undefined
          ? String(data.lor_count)
          : prev.lor_count,
    }));
    setExtractNotice(
      data.university
        ? `Auto-filled program details for "${data.university}". Review and adjust fields below before saving.`
        : "Auto-filled extracted program fields below. Verify before adding."
    );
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
        description="Paste a program webpage link/text, drop a screenshot, or fill manually."
        className="max-w-lg"
      >
        <div className="space-y-4">
          <SmartIngestPanel
            targetMode="program"
            mode={ingestMode}
            onModeChange={setIngestMode}
            onExtractedProgram={handleExtractedProgram}
          />

          {ingestMode === "manual" && (
            <>
              {extractNotice && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400 flex items-start justify-between gap-2">
                  <span className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{extractNotice}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setExtractNotice(null)}
                    className="text-emerald-300/80 hover:text-emerald-200"
                    aria-label="Dismiss notice"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
          
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">University / Organization</label>
            <UniversityNameField
              value={formData.universityName}
              onChange={(universityName) => {
                setRorId("");
                setFormData(prev => ({ ...prev, universityName, orgWebsite: "",
                  ...(catalogSelection && { programName: "", programWebsite: "" }) }));
                setCatalogSelection(false);
              }}
              onSelect={(universityName, orgWebsite, id) => {
                setRorId(id);
                setFormData(prev => ({ ...prev, universityName, orgWebsite }));
              }}
            />
            {formData.universityName.trim() && (
                <Input 
                  placeholder="University Website (e.g. https://mit.edu)" 
                  value={formData.orgWebsite}
                  onChange={(e) => { setRorId(""); setFormData({ ...formData, orgWebsite: e.target.value }); }}
                  type="url"
                  className="mt-1"
                />
            )}
          </div>

          <CatalogProgramField key={rorId} id={rorId} value={formData.programName}
            onChange={programName => setFormData(prev => ({ ...prev, programName }))}
            onSelect={degree => {
              setCatalogSelection(true);
              setFormData(prev => ({ ...prev, programName: degree.title, programWebsite: degree.url }));
            }} />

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
            </>
          )}

        </div>
        {ingestMode === "manual" && (
          <div className="flex justify-end gap-2 mt-6">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={isSubmitting || orgs === undefined}>
              {isSubmitting ? "Adding..." : "Add Program"}
            </Button>
          </div>
        )}
      </Dialog>
    </>
  );
}

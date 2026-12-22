"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Building, Calendar, Users, Target, BookOpen, ExternalLink, Activity, Check, X, HelpCircle, DollarSign, Award, Plus, Trash2, ClipboardCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/form";
import { cn, formatDate, toSafeExternalUrl, toDateInputValue, fromDateInputValue } from "@/lib/utils";
import { useNow } from "@/lib/hooks";
import { useFeedback } from "@/components/ui/feedback";
import { ProgramSoPCard } from "@/components/academia/ProgramSoPCard";
import { LinkedContactsCard } from "@/components/shared/LinkedContactsCard";
import { ProgramFundingCard } from "@/components/academia/ProgramFundingCard";
import { ProgramLORCard } from "@/components/academia/ProgramLORCard";

export default function ProgramDetailPage() {
  const { confirm } = useFeedback();
  const now = useNow();
  const params = useParams();
  const router = useRouter();
  const programId = params.id as Id<"programs">;

  const programDetails = useWorkspaceQuery(api.programs.getWithDetails, { id: programId });
  const createGradApp = useWorkspaceMutation(api.gradApplications.create);
  const updateGradStatus = useWorkspaceMutation(api.gradApplications.updateStatus);
  const updateTier = useWorkspaceMutation(api.programs.updateTier);
  const addDecisionLogEntry = useWorkspaceMutation(api.programs.addDecisionLogEntry);
  const editDecisionLogEntry = useWorkspaceMutation(api.programs.editDecisionLogEntry);
  const deleteDecisionLogEntry = useWorkspaceMutation(api.programs.deleteDecisionLogEntry);
  const updateProgram = useWorkspaceMutation(api.programs.update);
  const removeProgram = useWorkspaceMutation(api.programs.remove);
  const updateRequirements = useWorkspaceMutation(api.programs.updateRequirements);
  const updateOrg = useWorkspaceMutation(api.organizations.update);

  const [newLogAction, setNewLogAction] = useState<"note" | "tier_changed" | "added" | "dropped">("note");
  const [newLogReason, setNewLogReason] = useState("");
  const [editingLogIndex, setEditingLogIndex] = useState<number | null>(null);
  const [editLogAction, setEditLogAction] = useState<"note" | "tier_changed" | "added" | "dropped">("note");
  const [editLogReason, setEditLogReason] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  
  // Checklist state (cloned from DB when editing/viewing)
  const [newRequirementLabel, setNewRequirementLabel] = useState("");

  const [editForm, setEditForm] = useState<Partial<{
    program_name: string;
    department: string;
    degree_type: string;
    preference_rank: number;
    funding_type: "funded_assistantship" | "self_funded" | "mixed_unclear";
    application_deadline: number;
    scholarship_deadline?: number;
    application_opening_date?: number;
    rolling_admissions?: boolean;
    has_biyearly_intake?: boolean;
    primary_intake_term?: string;
    secondary_intake_term?: string;
    secondary_intake_deadline?: number;
    secondary_scholarship_deadline?: number;
    secondary_opening_date?: number;
    target_intake?: "primary" | "secondary" | "both";
    progWebsite: string;
    orgName: string;
    orgLocation: string;
    orgQsRanking?: number;
    orgWebsite: string;
    portal_url: string;
    portal_username: string;
    requirements: {
      gre_required: "yes" | "no" | "maybe" | "optional" | boolean;
      toefl_required: "yes" | "no" | "maybe" | "optional" | boolean;
      min_gre_verbal?: string;
      min_gre_quant?: string;
      min_gre_writing?: string;
      min_toefl_score?: string;
      min_ielts_score?: string;
      gmat_required?: "yes" | "no" | "maybe" | "optional" | boolean;
      min_gmat_score?: string;
      gate_required?: "yes" | "no" | "maybe" | "optional" | boolean;
      min_gate_score?: string;
      additional_exams?: Array<{ id?: string; name: string; required: "yes" | "no" | "maybe" | "optional" | "recommended"; min_score?: string; notes?: string }>;
      lor_count: number;
      sop_required?: boolean;
      personal_statement_required: boolean;
      writing_sample_required: boolean;
      foreign_language_required?: boolean;
    };
    application_fee: {
      amount: number;
      currency: string;
    };
    course_fee: {
      amount: number;
      currency: string;
    };
  }>>({});

  const handleStartPipeline = async () => {
    if (!programDetails) return;
    await createGradApp({ program_id: programDetails._id });
  };

  if (programDetails === undefined) return <div className="p-8">Loading...</div>;
  if (programDetails === null) return <div className="p-8">Program not found.</div>;

  const { organization, advisors, decision_log, gradApp } = programDetails;

  const handleAddLog = async () => {
    if (!newLogReason.trim()) return;
    await addDecisionLogEntry({
      id: programId,
      action: newLogAction,
      reason: newLogReason,
    });
    setNewLogReason("");
    setNewLogAction("note");
  };

  const handleDelete = async () => {
    if (
      await confirm({
        title: "Delete this program?",
        description: "This will also delete its associated application pipeline data.",
        confirmLabel: "Delete Program",
        destructive: true,
      })
    ) {
      await removeProgram({ id: programId });
      router.push("/academia");
    }
  };

  const handleSave = async () => {
    // Update program
    const progFields: any = {};
    if (editForm.program_name !== undefined) progFields.program_name = editForm.program_name;
    if (editForm.department !== undefined) progFields.department = editForm.department;
    if (editForm.degree_type !== undefined) progFields.degree_type = editForm.degree_type;
    if (editForm.preference_rank !== undefined) progFields.preference_rank = editForm.preference_rank;
    if (editForm.funding_type !== undefined) progFields.funding_type = editForm.funding_type;
    if (editForm.application_deadline !== undefined) progFields.application_deadline = editForm.application_deadline;
    if (editForm.scholarship_deadline !== undefined) progFields.scholarship_deadline = editForm.scholarship_deadline;
    if (editForm.application_opening_date !== undefined) progFields.application_opening_date = editForm.application_opening_date;
    if (editForm.rolling_admissions !== undefined) progFields.rolling_admissions = editForm.rolling_admissions;
    if (editForm.has_biyearly_intake !== undefined) progFields.has_biyearly_intake = editForm.has_biyearly_intake;
    if (editForm.primary_intake_term !== undefined) progFields.primary_intake_term = editForm.primary_intake_term;
    if (editForm.secondary_intake_term !== undefined) progFields.secondary_intake_term = editForm.secondary_intake_term;
    if (editForm.secondary_intake_deadline !== undefined) progFields.secondary_intake_deadline = editForm.secondary_intake_deadline;
    if (editForm.secondary_scholarship_deadline !== undefined) progFields.secondary_scholarship_deadline = editForm.secondary_scholarship_deadline;
    if (editForm.secondary_opening_date !== undefined) progFields.secondary_opening_date = editForm.secondary_opening_date;
    if (editForm.target_intake !== undefined) progFields.target_intake = editForm.target_intake;
    if (editForm.progWebsite !== undefined) progFields.website = editForm.progWebsite;
    if (editForm.portal_url !== undefined) progFields.portal_url = editForm.portal_url;
    if (editForm.portal_username !== undefined) progFields.portal_username = editForm.portal_username;
    if (editForm.requirements !== undefined) progFields.requirements = editForm.requirements;
    if (editForm.application_fee !== undefined) progFields.application_fee = editForm.application_fee;
    if (editForm.course_fee !== undefined) progFields.course_fee = editForm.course_fee;
    
    if (Object.keys(progFields).length > 0) {
      await updateProgram({ id: programId, ...progFields });
    }

    // Update organization
    if (organization) {
      const orgFields: any = {};
      if (editForm.orgName !== undefined) orgFields.name = editForm.orgName;
      if (editForm.orgLocation !== undefined) orgFields.location = editForm.orgLocation;
      if (editForm.orgQsRanking !== undefined) orgFields.qs_ranking = editForm.orgQsRanking;
      if (editForm.orgWebsite !== undefined) orgFields.website = editForm.orgWebsite;

      if (Object.keys(orgFields).length > 0) {
        await updateOrg({ id: organization._id, ...orgFields });
      }
    }

    setIsEditing(false);
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.push('/academia')} className="shrink-0">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight flex flex-wrap items-center gap-2">
              {programDetails.university}
              <span className={cn(
                "px-2 py-0.5 rounded-full text-[10px] uppercase font-bold shrink-0",
                programDetails.degree_type === "PhD" ? "bg-academia/20 text-academia" : "bg-primary/20 text-primary"
              )}>
                {programDetails.degree_type}
              </span>
            </h1>
            {programDetails.program_name && (
              <p className="text-sm font-medium text-foreground mt-1">
                {programDetails.program_name}
              </p>
            )}
            <p className="text-sm text-muted-foreground flex flex-wrap items-center gap-2 mt-1">
              <BookOpen className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-[200px] sm:max-w-none">{programDetails.department}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 self-start sm:self-auto ml-14 sm:ml-0">
          <div className="flex flex-col items-start sm:items-end">
            <span className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Tier</span>
            <Select 
              value={programDetails.tier} 
              onChange={(e) => updateTier({ 
                id: programId, 
                tier: e.target.value as "reach" | "match" | "safety", 
                reason: "Tier updated from program details header" 
              })}
              className="h-8 text-sm bg-secondary/50 border-border/50 font-medium"
            >
              <option value="reach">Reach</option>
              <option value="match">Match</option>
              <option value="safety">Safety</option>
            </Select>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column */}
        <div className="md:col-span-2 flex flex-col gap-6">
          
          {/* Organization Details */}
          <section className="bg-card border border-border/50 rounded-xl p-6 relative">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Building className="h-5 w-5 text-academia" />
                Institution & Program Overview
              </h2>
              {isEditing ? (
                <div className="flex gap-2 items-center">
                  <Button variant="outline" size="sm" onClick={() => {
                    setIsEditing(false);
                    setEditForm({});
                  }}>Cancel</Button>
                  <Button size="sm" onClick={handleSave}>Save</Button>
                </div>
              ) : (
                <div className="flex gap-2 items-center">
                  <Button variant="outline" size="sm" onClick={() => {
                    setEditForm({
                      preference_rank: programDetails.preference_rank,
                      portal_url: programDetails.portal_url,
                      portal_username: programDetails.portal_username,
                      requirements: programDetails.requirements ? {
                        ...programDetails.requirements,
                        sop_required:
                          programDetails.requirements.sop_required ??
                          programDetails.requirements.writing_sample_required,
                        writing_sample_required:
                          programDetails.requirements.sop_required !== undefined
                            ? programDetails.requirements.writing_sample_required
                            : false,
                      } : {
                        gre_required: "no",
                        toefl_required: "no",
                        min_gre_verbal: "",
                        min_gre_quant: "",
                        min_gre_writing: "",
                        min_toefl_score: "",
                        min_ielts_score: "",
                        gmat_required: "no",
                        min_gmat_score: "",
                        gate_required: "no",
                        min_gate_score: "",
                        additional_exams: [],
                        lor_count: 0,
                        sop_required: false,
                        personal_statement_required: false,
                        writing_sample_required: false,
                        foreign_language_required: false,
                      },
                      application_fee: programDetails.application_fee ?? { amount: 0, currency: "USD" },
                      course_fee: programDetails.course_fee ?? { amount: 0, currency: "USD" },
                      has_biyearly_intake: programDetails.has_biyearly_intake ?? false,
                      primary_intake_term: programDetails.primary_intake_term ?? "Fall",
                      secondary_intake_term: programDetails.secondary_intake_term ?? "Spring",
                      secondary_intake_deadline: programDetails.secondary_intake_deadline,
                      secondary_scholarship_deadline: programDetails.secondary_scholarship_deadline,
                      secondary_opening_date: programDetails.secondary_opening_date,
                      target_intake: programDetails.target_intake ?? "primary",
                    });
                    setIsEditing(true);
                  }}>Edit Details</Button>
                  <Button variant="destructive" size="sm" onClick={handleDelete}>Delete Program</Button>
                </div>
              )}
            </div>

            {isEditing ? (
              <div className="space-y-6">
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Program Details</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium">Program Name</label>
                      <Input 
                        className="mt-1"
                        placeholder="e.g. Master of Science in Computer Science"
                        value={editForm.program_name ?? programDetails.program_name ?? ""} 
                        onChange={e => setEditForm({ ...editForm, program_name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Department / Field</label>
                      <Input 
                        className="mt-1"
                        value={editForm.department ?? programDetails.department} 
                        onChange={e => setEditForm({ ...editForm, department: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Degree Type</label>
                        <Input 
                          value={editForm.degree_type ?? programDetails.degree_type} 
                          onChange={(e) => setEditForm({ ...editForm, degree_type: e.target.value })}
                          className="mt-1"
                          placeholder="e.g. MS, PhD, MFA"
                        />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Funding Type</label>
                      <Select 
                        value={editForm.funding_type ?? programDetails.funding_type} 
                        onChange={(e) => setEditForm({ ...editForm, funding_type: e.target.value as any })}
                        className="mt-1 w-full bg-transparent border-input"
                      >
                        <option value="funded_assistantship">Funded (TA/RA)</option>
                        <option value="self_funded">Self Funded</option>
                        <option value="mixed_unclear">Mixed / Unclear</option>
                      </Select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Preference Rank</label>
                      <Input 
                        type="number"
                        min="1"
                        className="mt-1"
                        value={editForm.preference_rank ?? programDetails.preference_rank ?? ""} 
                        onChange={e => setEditForm({ ...editForm, preference_rank: e.target.value ? parseInt(e.target.value) : undefined })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-2">
                        Rolling Admissions
                        <input 
                          type="checkbox" 
                          className="rounded border-input text-academia focus:ring-academia"
                          checked={editForm.rolling_admissions ?? programDetails.rolling_admissions ?? false}
                          onChange={e => setEditForm({ ...editForm, rolling_admissions: e.target.checked })}
                        />
                      </label>
                      <div className="text-xs text-muted-foreground mt-1">Check if applications are evaluated as they arrive.</div>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Opening Date (Optional)</label>
                      <Input 
                        type="date"
                        className="mt-1"
                        value={toDateInputValue(
                          editForm.application_opening_date ?? programDetails.application_opening_date
                        )}
                        onChange={e => setEditForm({
                          ...editForm,
                          application_opening_date: fromDateInputValue(e.target.value) ?? undefined,
                        })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Application Deadline</label>
                      <Input 
                        type="date"
                        className="mt-1"
                        value={toDateInputValue(
                          editForm.application_deadline ?? programDetails.application_deadline
                        )}
                        onChange={e => setEditForm({
                          ...editForm,
                          application_deadline: fromDateInputValue(e.target.value) ?? undefined,
                        })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-1">
                        Scholarship Deadline <span className="text-xs text-muted-foreground font-normal">(Optional)</span>
                      </label>
                      <Input 
                        type="date"
                        className="mt-1"
                        value={toDateInputValue(
                          editForm.scholarship_deadline ?? programDetails.scholarship_deadline
                        )}
                        onChange={e => setEditForm({
                          ...editForm,
                          scholarship_deadline: fromDateInputValue(e.target.value) ?? undefined,
                        })}
                      />
                    </div>

                    {/* Biyearly Intake Controls */}
                    <div className="col-span-2 border border-border/60 rounded-lg p-3.5 bg-secondary/10 space-y-3">
                      <label className="flex items-center gap-2 text-sm font-medium cursor-pointer select-none">
                        <input 
                          type="checkbox" 
                          className="rounded border-input text-academia focus:ring-academia"
                          checked={editForm.has_biyearly_intake ?? programDetails.has_biyearly_intake ?? false}
                          onChange={e => setEditForm({ ...editForm, has_biyearly_intake: e.target.checked })}
                        />
                        <span>Biyearly / Dual Intake (e.g. Fall & Spring)</span>
                      </label>
                      <div className="text-xs text-muted-foreground">Enable if this program admits students for multiple terms per academic year.</div>

                      {(editForm.has_biyearly_intake ?? programDetails.has_biyearly_intake) && (
                        <div className="space-y-3 pt-2">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-muted-foreground">Primary Cycle (e.g. Fall)</label>
                              <Input 
                                className="mt-1 h-8 text-xs"
                                placeholder="Fall"
                                value={editForm.primary_intake_term ?? programDetails.primary_intake_term ?? "Fall"}
                                onChange={e => setEditForm({ ...editForm, primary_intake_term: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Secondary Cycle (e.g. Spring)</label>
                              <Input 
                                className="mt-1 h-8 text-xs"
                                placeholder="Spring"
                                value={editForm.secondary_intake_term ?? programDetails.secondary_intake_term ?? "Spring"}
                                onChange={e => setEditForm({ ...editForm, secondary_intake_term: e.target.value })}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div>
                              <label className="text-xs text-muted-foreground">Secondary Deadline</label>
                              <Input 
                                type="date"
                                className="mt-1 h-8 text-xs"
                                value={toDateInputValue(
                                  editForm.secondary_intake_deadline ?? programDetails.secondary_intake_deadline
                                )}
                                onChange={e => setEditForm({
                                  ...editForm,
                                  secondary_intake_deadline: fromDateInputValue(e.target.value) ?? undefined,
                                })}
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Secondary Scholarship (Opt)</label>
                              <Input 
                                type="date"
                                className="mt-1 h-8 text-xs"
                                value={toDateInputValue(
                                  editForm.secondary_scholarship_deadline ?? programDetails.secondary_scholarship_deadline
                                )}
                                onChange={e => setEditForm({
                                  ...editForm,
                                  secondary_scholarship_deadline: fromDateInputValue(e.target.value) ?? undefined,
                                })}
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Secondary Opening (Opt)</label>
                              <Input 
                                type="date"
                                className="mt-1 h-8 text-xs"
                                value={toDateInputValue(
                                  editForm.secondary_opening_date ?? programDetails.secondary_opening_date
                                )}
                                onChange={e => setEditForm({
                                  ...editForm,
                                  secondary_opening_date: fromDateInputValue(e.target.value) ?? undefined,
                                })}
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Target Evaluation</label>
                              <Select 
                                className="mt-1 h-8 text-xs w-full bg-background border-input"
                                value={editForm.target_intake ?? programDetails.target_intake ?? "primary"}
                                onChange={e => setEditForm({ ...editForm, target_intake: e.target.value as any })}
                              >
                                <option value="primary">Primary ({editForm.primary_intake_term ?? programDetails.primary_intake_term ?? "Fall"})</option>
                                <option value="secondary">Secondary ({editForm.secondary_intake_term ?? programDetails.secondary_intake_term ?? "Spring"})</option>
                                <option value="both">Evaluate Both Cycles</option>
                              </Select>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="text-sm font-medium">Program Website</label>
                      <Input 
                        type="url"
                        className="mt-1"
                        value={editForm.progWebsite ?? programDetails.website ?? ""} 
                        onChange={e => setEditForm({ ...editForm, progWebsite: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Application Portal URL</label>
                      <Input 
                        type="url"
                        className="mt-1"
                        value={editForm.portal_url ?? programDetails.portal_url ?? ""} 
                        onChange={e => setEditForm({ ...editForm, portal_url: e.target.value })}
                        placeholder="e.g. https://apply.grad.edu"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Portal Username</label>
                      <Input 
                        className="mt-1"
                        value={editForm.portal_username ?? programDetails.portal_username ?? ""} 
                        onChange={e => setEditForm({ ...editForm, portal_username: e.target.value })}
                        placeholder="Username or Email"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Institution Details</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium">University Name</label>
                      <Input 
                        className="mt-1"
                        value={editForm.orgName ?? organization?.name ?? ""} 
                        onChange={e => setEditForm({ ...editForm, orgName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Location</label>
                      <Input 
                        className="mt-1"
                        value={editForm.orgLocation ?? organization?.location ?? ""} 
                        onChange={e => setEditForm({ ...editForm, orgLocation: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">QS Ranking (Optional)</label>
                      <Input 
                        type="number"
                        className="mt-1"
                        value={editForm.orgQsRanking ?? organization?.qs_ranking ?? ""} 
                        onChange={e => setEditForm({ ...editForm, orgQsRanking: e.target.value ? parseInt(e.target.value) : undefined })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">University Website</label>
                      <Input 
                        type="url"
                        className="mt-1"
                        value={editForm.orgWebsite ?? organization?.website ?? ""} 
                        onChange={e => setEditForm({ ...editForm, orgWebsite: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Application Requirements</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label className="text-sm font-medium">GRE Required</label>
                      <Select 
                        value={String(editForm.requirements?.gre_required ?? "no")}
                        onChange={e => setEditForm({
                          ...editForm,
                          requirements: { ...editForm.requirements!, gre_required: e.target.value as any }
                        })}
                        className="mt-1 w-full bg-transparent border-input"
                      >
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                        <option value="maybe">Maybe / Optional</option>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Min GRE Scores</label>
                      <div className="flex gap-2 mt-1">
                        <Input 
                          value={editForm.requirements?.min_gre_verbal ?? ""} 
                          onChange={e => setEditForm({
                            ...editForm,
                            requirements: { ...editForm.requirements!, min_gre_verbal: e.target.value }
                          })}
                          placeholder="Verbal"
                        />
                        <Input 
                          value={editForm.requirements?.min_gre_quant ?? ""} 
                          onChange={e => setEditForm({
                            ...editForm,
                            requirements: { ...editForm.requirements!, min_gre_quant: e.target.value }
                          })}
                          placeholder="Quant"
                        />
                        <Input 
                          value={editForm.requirements?.min_gre_writing ?? ""} 
                          onChange={e => setEditForm({
                            ...editForm,
                            requirements: { ...editForm.requirements!, min_gre_writing: e.target.value }
                          })}
                          placeholder="AWA"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium">TOEFL/IELTS Required</label>
                      <Select 
                        value={String(editForm.requirements?.toefl_required ?? "no")}
                        onChange={e => setEditForm({
                          ...editForm,
                          requirements: { ...editForm.requirements!, toefl_required: e.target.value as any }
                        })}
                        className="mt-1 w-full bg-transparent border-input"
                      >
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                        <option value="maybe">Maybe / Optional</option>
                      </Select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Min TOEFL Score</label>
                      <Input 
                        className="mt-1"
                        value={editForm.requirements?.min_toefl_score ?? ""} 
                        onChange={e => setEditForm({
                          ...editForm,
                          requirements: { ...editForm.requirements!, min_toefl_score: e.target.value }
                        })}
                        placeholder="e.g. 100"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Min IELTS Score</label>
                      <Input 
                        className="mt-1"
                        value={editForm.requirements?.min_ielts_score ?? ""} 
                        onChange={e => setEditForm({
                          ...editForm,
                          requirements: { ...editForm.requirements!, min_ielts_score: e.target.value }
                        })}
                        placeholder="e.g. 7.5"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">GMAT Required</label>
                      <Select 
                        value={String(editForm.requirements?.gmat_required ?? "no")}
                        onChange={e => setEditForm({
                          ...editForm,
                          requirements: { ...editForm.requirements!, gmat_required: e.target.value as any }
                        })}
                        className="mt-1 w-full bg-transparent border-input"
                      >
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                        <option value="maybe">Maybe / Optional</option>
                      </Select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Min GMAT Score</label>
                      <Input 
                        className="mt-1"
                        value={editForm.requirements?.min_gmat_score ?? ""} 
                        onChange={e => setEditForm({
                          ...editForm,
                          requirements: { ...editForm.requirements!, min_gmat_score: e.target.value }
                        })}
                        placeholder="e.g. 680"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">GATE Required</label>
                      <Select 
                        value={String(editForm.requirements?.gate_required ?? "no")}
                        onChange={e => setEditForm({
                          ...editForm,
                          requirements: { ...editForm.requirements!, gate_required: e.target.value as any }
                        })}
                        className="mt-1 w-full bg-transparent border-input"
                      >
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                        <option value="maybe">Maybe / Optional</option>
                      </Select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Min GATE Score / Cutoff</label>
                      <Input 
                        className="mt-1"
                        value={editForm.requirements?.min_gate_score ?? ""} 
                        onChange={e => setEditForm({
                          ...editForm,
                          requirements: { ...editForm.requirements!, min_gate_score: e.target.value }
                        })}
                        placeholder="e.g. 750 / AIR < 200"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-2">
                        Personal Statement
                        <input 
                          type="checkbox" 
                          className="rounded border-input text-academia focus:ring-academia"
                          checked={editForm.requirements?.personal_statement_required ?? false}
                          onChange={e => setEditForm({
                            ...editForm,
                            requirements: { ...editForm.requirements!, personal_statement_required: e.target.checked }
                          })}
                        />
                      </label>
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-2">
                        Statement of Purpose
                        <input 
                          type="checkbox" 
                          className="rounded border-input text-academia focus:ring-academia"
                          checked={editForm.requirements?.sop_required ?? editForm.requirements?.writing_sample_required ?? false}
                          onChange={e => setEditForm({
                            ...editForm,
                            requirements: { ...editForm.requirements!, sop_required: e.target.checked }
                          })}
                        />
                      </label>
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-2">
                        Writing Sample
                        <input 
                          type="checkbox" 
                          className="rounded border-input text-academia focus:ring-academia"
                          checked={editForm.requirements?.sop_required !== undefined ? (editForm.requirements?.writing_sample_required ?? false) : false}
                          onChange={e => setEditForm({
                            ...editForm,
                            requirements: {
                              ...editForm.requirements!,
                              sop_required: editForm.requirements?.sop_required ?? editForm.requirements?.writing_sample_required ?? false,
                              writing_sample_required: e.target.checked,
                            }
                          })}
                        />
                      </label>
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-2">
                        Foreign Language
                        <input 
                          type="checkbox" 
                          className="rounded border-input text-academia focus:ring-academia"
                          checked={editForm.requirements?.foreign_language_required ?? false}
                          onChange={e => setEditForm({
                            ...editForm,
                            requirements: { ...editForm.requirements!, foreign_language_required: e.target.checked }
                          })}
                        />
                      </label>
                    </div>
                    <div>
                      <label className="text-sm font-medium">LOR Count</label>
                      <Input 
                        type="number"
                        min={0}
                        max={10}
                        className="mt-1 w-24"
                        value={editForm.requirements?.lor_count ?? 0} 
                        onChange={e => {
                          const val = e.target.value === "" ? 0 : parseInt(e.target.value, 10);
                          setEditForm({
                            ...editForm,
                            requirements: { ...editForm.requirements!, lor_count: isNaN(val) ? 0 : Math.max(0, val) }
                          });
                        }}
                      />
                      <span className="text-[10px] text-muted-foreground block mt-0.5">0 if none required</span>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Application Fee</label>
                      <div className="flex gap-2 mt-1">
                        <Input 
                          type="number"
                          min={0}
                          className="w-24"
                          value={editForm.application_fee?.amount ?? 0} 
                          onChange={e => setEditForm({
                            ...editForm,
                            application_fee: { ...editForm.application_fee!, amount: parseFloat(e.target.value) || 0 }
                          })}
                        />
                        <Select 
                          value={editForm.application_fee?.currency ?? "USD"}
                          onChange={e => setEditForm({
                            ...editForm,
                            application_fee: { ...editForm.application_fee!, currency: e.target.value }
                          })}
                          className="flex-1 bg-transparent border-input"
                        >
                          <option value="USD">USD ($)</option>
                          <option value="EUR">EUR (€)</option>
                          <option value="CHF">CHF</option>
                          <option value="GBP">GBP (£)</option>
                          <option value="CAD">CAD ($)</option>
                          <option value="SEK">SEK (kr)</option>
                          <option value="SGD">SGD (S$)</option>
                          <option value="CNY">CNY (¥)</option>
                          <option value="JPY">JPY (¥)</option>
                          <option value="AUD">AUD ($)</option>
                          <option value="INR">INR (₹)</option>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Course Fee</label>
                      <div className="flex gap-2 mt-1">
                        <Input 
                          type="number"
                          min={0}
                          className="w-24"
                          value={editForm.course_fee?.amount ?? 0} 
                          onChange={e => setEditForm({
                            ...editForm,
                            course_fee: { ...editForm.course_fee!, amount: parseFloat(e.target.value) || 0 }
                          })}
                        />
                        <Select 
                          value={editForm.course_fee?.currency ?? "USD"}
                          onChange={e => setEditForm({
                            ...editForm,
                            course_fee: { ...editForm.course_fee!, currency: e.target.value }
                          })}
                          className="flex-1 bg-transparent border-input"
                        >
                          <option value="USD">USD ($)</option>
                          <option value="EUR">EUR (€)</option>
                          <option value="CHF">CHF</option>
                          <option value="GBP">GBP (£)</option>
                          <option value="CAD">CAD ($)</option>
                          <option value="SEK">SEK (kr)</option>
                          <option value="SGD">SGD (S$)</option>
                          <option value="CNY">CNY (¥)</option>
                          <option value="JPY">JPY (¥)</option>
                          <option value="AUD">AUD ($)</option>
                          <option value="INR">INR (₹)</option>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {/* Additional Examinations */}
                  <div className="border border-border/50 rounded-lg p-3 bg-secondary/10 space-y-3 mt-4">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-academia" /> Additional Examinations / Entrance Tests
                      </label>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-xs h-7"
                        onClick={() => {
                          const current = editForm.requirements?.additional_exams || [];
                          setEditForm({
                            ...editForm,
                            requirements: {
                              ...editForm.requirements!,
                              additional_exams: [
                                ...current,
                                { name: "", required: "yes", min_score: "", notes: "" }
                              ]
                            }
                          });
                        }}
                      >
                        <Plus className="w-3 h-3 mr-1" /> Add Exam
                      </Button>
                    </div>
                    {(!editForm.requirements?.additional_exams || editForm.requirements.additional_exams.length === 0) ? (
                      <p className="text-xs text-muted-foreground italic">No additional examinations specified (e.g. Subject GRE, university entrance exams).</p>
                    ) : (
                      <div className="space-y-2">
                        {editForm.requirements.additional_exams.map((exam, idx) => (
                          <div key={idx} className="flex flex-col sm:flex-row items-start sm:items-center gap-2 p-2 bg-background border border-border/50 rounded-md">
                            <Input
                              placeholder="Exam Name (e.g. GRE Math Subject)"
                              value={exam.name}
                              onChange={e => {
                                const list = [...editForm.requirements!.additional_exams!];
                                list[idx] = { ...list[idx], name: e.target.value };
                                setEditForm({ ...editForm, requirements: { ...editForm.requirements!, additional_exams: list } });
                              }}
                              className="h-8 text-xs flex-1"
                            />
                            <Select
                              value={exam.required}
                              onChange={e => {
                                const list = [...editForm.requirements!.additional_exams!];
                                list[idx] = { ...list[idx], required: e.target.value as any };
                                setEditForm({ ...editForm, requirements: { ...editForm.requirements!, additional_exams: list } });
                              }}
                              className="h-8 text-xs w-28 bg-transparent"
                            >
                              <option value="yes">Required</option>
                              <option value="optional">Optional</option>
                              <option value="recommended">Recommended</option>
                              <option value="maybe">Maybe</option>
                              <option value="no">Not Req</option>
                            </Select>
                            <Input
                              placeholder="Min Score"
                              value={exam.min_score ?? ""}
                              onChange={e => {
                                const list = [...editForm.requirements!.additional_exams!];
                                list[idx] = { ...list[idx], min_score: e.target.value };
                                setEditForm({ ...editForm, requirements: { ...editForm.requirements!, additional_exams: list } });
                              }}
                              className="h-8 text-xs w-24"
                            />
                            <Input
                              placeholder="Notes"
                              value={exam.notes ?? ""}
                              onChange={e => {
                                const list = [...editForm.requirements!.additional_exams!];
                                list[idx] = { ...list[idx], notes: e.target.value };
                                setEditForm({ ...editForm, requirements: { ...editForm.requirements!, additional_exams: list } });
                              }}
                              className="h-8 text-xs flex-1"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10 shrink-0"
                              onClick={() => {
                                const list = editForm.requirements!.additional_exams!.filter((_, i) => i !== idx);
                                setEditForm({ ...editForm, requirements: { ...editForm.requirements!, additional_exams: list } });
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

              </div>
            ) : (
              <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm">
                <div>
                  <span className="text-muted-foreground block text-xs uppercase tracking-wider mb-1">Location</span> 
                  {organization?.location || "Unknown"}
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs uppercase tracking-wider mb-1">QS Ranking</span> 
                  {organization?.qs_ranking ? `#${organization.qs_ranking}` : "Not ranked"}
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs uppercase tracking-wider mb-1">Preference Rank</span> 
                  {programDetails.preference_rank || "Not ranked"}
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs uppercase tracking-wider mb-1">Funding Type</span> 
                  <span className="capitalize">{programDetails.funding_type.replace("_", " ")}</span>
                </div>
                <div>
                  {(() => {
                    const isBiyearly = !!programDetails.has_biyearly_intake;
                    const targetIntake = programDetails.target_intake || "primary";
                    const isSecondary = isBiyearly && targetIntake === "secondary";
                    const isBoth = isBiyearly && targetIntake === "both";

                    const activeAppDeadline = isSecondary
                      ? (programDetails.secondary_intake_deadline || programDetails.application_deadline)
                      : programDetails.application_deadline;

                    const activeSchDeadline = isSecondary
                      ? programDetails.secondary_scholarship_deadline
                      : programDetails.scholarship_deadline;

                    const targetTerm = isSecondary
                      ? (programDetails.secondary_intake_term || "Spring")
                      : isBoth
                        ? `${programDetails.primary_intake_term || "Fall"} & ${programDetails.secondary_intake_term || "Spring"}`
                        : (programDetails.primary_intake_term || "Fall");

                    return (
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-muted-foreground block text-xs uppercase tracking-wider">
                            {isBiyearly ? "Target Intake Deadline" : (activeSchDeadline ? "Scholarship Deadline" : "Deadline")}
                          </span>
                          {isBiyearly && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-academia/15 text-academia border border-academia/25">
                              {isBoth ? "Dual Target" : `${targetTerm} Target`}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col">
                          {isBoth ? (
                            <div className="space-y-1 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="text-muted-foreground">{programDetails.primary_intake_term || "Fall"}:</span>
                                <span className="font-semibold text-foreground">{formatDate(programDetails.application_deadline)}</span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-muted-foreground">{programDetails.secondary_intake_term || "Spring"}:</span>
                                <span className="font-semibold text-foreground">
                                  {programDetails.secondary_intake_deadline ? formatDate(programDetails.secondary_intake_deadline) : "TBD"}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <>
                              <span className="font-medium text-academia">
                                {activeSchDeadline 
                                  ? `${formatDate(activeSchDeadline)} (Scholarship)`
                                  : formatDate(activeAppDeadline)
                                }
                                {programDetails.rolling_admissions && !activeSchDeadline && " (Rolling)"}
                              </span>
                              {activeSchDeadline && (
                                <span className="text-xs text-muted-foreground mt-0.5">
                                  App Deadline: {formatDate(activeAppDeadline)}
                                  {programDetails.rolling_admissions && " (Rolling)"}
                                </span>
                              )}
                              {isBiyearly && (
                                <div className="text-[11px] text-muted-foreground/80 mt-1 pt-1 border-t border-border/40 flex items-center justify-between">
                                  <span>Alt ({isSecondary ? (programDetails.primary_intake_term || "Fall") : (programDetails.secondary_intake_term || "Spring")}):</span>
                                  <span>
                                    {isSecondary 
                                      ? formatDate(programDetails.application_deadline) 
                                      : (programDetails.secondary_intake_deadline ? formatDate(programDetails.secondary_intake_deadline) : "TBD")}
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
                {(() => {
                  const isBiyearly = !!programDetails.has_biyearly_intake;
                  const targetIntake = programDetails.target_intake || "primary";
                  const isSecondary = isBiyearly && targetIntake === "secondary";
                  const isBoth = isBiyearly && targetIntake === "both";

                  const activeOpening = isSecondary
                    ? (programDetails.secondary_opening_date || programDetails.application_opening_date)
                    : programDetails.application_opening_date;

                  if (!programDetails.application_opening_date && !programDetails.secondary_opening_date) {
                    return null;
                  }

                  const targetTerm = isSecondary
                    ? (programDetails.secondary_intake_term || "Spring")
                    : isBoth
                      ? `${programDetails.primary_intake_term || "Fall"} & ${programDetails.secondary_intake_term || "Spring"}`
                      : (programDetails.primary_intake_term || "Fall");

                  const isOpened = activeOpening ? now > activeOpening : false;

                  return (
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-muted-foreground block text-xs uppercase tracking-wider">
                          Opening Date
                        </span>
                        {isBiyearly && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-academia/15 text-academia border border-academia/25">
                            {isBoth ? "Dual Target" : `${targetTerm} Target`}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 items-start">
                        {isBoth ? (
                          <div className="space-y-1 text-xs w-full">
                            <div className="flex items-center justify-between">
                              <span className="text-muted-foreground">{programDetails.primary_intake_term || "Fall"}:</span>
                              <span className="font-semibold text-foreground">
                                {programDetails.application_opening_date ? formatDate(programDetails.application_opening_date) : "TBD"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted-foreground">{programDetails.secondary_intake_term || "Spring"}:</span>
                              <span className="font-semibold text-foreground">
                                {programDetails.secondary_opening_date ? formatDate(programDetails.secondary_opening_date) : "TBD"}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <>
                            <span className="font-medium">
                              {activeOpening ? formatDate(activeOpening) : "TBD / Check Portal"}
                            </span>
                            {isOpened && (
                              <span className={cn(
                                "text-[10px] font-medium px-1.5 py-0.5 rounded w-fit",
                                programDetails.rolling_admissions ? "text-red-500 bg-red-500/10" : "text-green-600 bg-green-500/10"
                              )}>
                                {programDetails.rolling_admissions ? "Rolling Apps Open!" : "Applications Open!"}
                              </span>
                            )}
                            {isBiyearly && (
                              <div className="text-[11px] text-muted-foreground/80 mt-1 pt-1 border-t border-border/40 w-full flex items-center justify-between">
                                <span>Alt ({isSecondary ? (programDetails.primary_intake_term || "Fall") : (programDetails.secondary_intake_term || "Spring")}):</span>
                                <span>
                                  {isSecondary
                                    ? (programDetails.application_opening_date ? formatDate(programDetails.application_opening_date) : "TBD")
                                    : (programDetails.secondary_opening_date ? formatDate(programDetails.secondary_opening_date) : "TBD")}
                                </span>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Intake Cycles & Evaluation Section */}
                <div className="col-span-2 p-3.5 rounded-lg border border-border/60 bg-secondary/15 space-y-2.5 my-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "px-2 py-0.5 rounded-md text-xs font-semibold flex items-center gap-1",
                        programDetails.has_biyearly_intake
                          ? "bg-academia/20 text-academia border border-academia/30"
                          : "bg-secondary text-muted-foreground"
                      )}>
                        <Calendar className="w-3.5 h-3.5" />
                        {programDetails.has_biyearly_intake ? "Biyearly Intake Available" : "Single Intake Cycle"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {programDetails.has_biyearly_intake 
                          ? `(${programDetails.primary_intake_term || "Fall"} & ${programDetails.secondary_intake_term || "Spring"})`
                          : `(${programDetails.primary_intake_term || "Fall Only"})`
                        }
                      </span>
                    </div>

                    {programDetails.has_biyearly_intake && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-muted-foreground font-medium">Evaluating:</span>
                        <div className="inline-flex rounded-md border border-border/70 p-0.5 bg-background shadow-xs">
                          <button
                            onClick={async () => {
                              await updateProgram({ id: programId, target_intake: "primary" });
                            }}
                            className={cn(
                              "px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer",
                              (programDetails.target_intake ?? "primary") === "primary"
                                ? "bg-academia text-white font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {programDetails.primary_intake_term || "Fall"}
                          </button>
                          <button
                            onClick={async () => {
                              await updateProgram({ id: programId, target_intake: "secondary" });
                            }}
                            className={cn(
                              "px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer",
                              programDetails.target_intake === "secondary"
                                ? "bg-academia text-white font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {programDetails.secondary_intake_term || "Spring"}
                          </button>
                          <button
                            onClick={async () => {
                              await updateProgram({ id: programId, target_intake: "both" });
                            }}
                            className={cn(
                              "px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer",
                              programDetails.target_intake === "both"
                                ? "bg-academia text-white font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            Both Cycles
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {programDetails.has_biyearly_intake && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                      <div className={cn(
                        "p-2.5 rounded-md border transition-all",
                        (programDetails.target_intake ?? "primary") === "primary" || programDetails.target_intake === "both"
                          ? "border-academia/50 bg-background/90 shadow-2xs"
                          : "border-border/40 bg-background/40 opacity-70"
                      )}>
                        <div className="font-semibold text-foreground flex items-center justify-between">
                          <span>Primary: {programDetails.primary_intake_term || "Fall"}</span>
                          {((programDetails.target_intake ?? "primary") === "primary" || programDetails.target_intake === "both") && (
                            <span className="text-[10px] text-academia font-semibold uppercase tracking-wider px-1 rounded bg-academia/10">Active Target</span>
                          )}
                        </div>
                        <div className="text-muted-foreground mt-1.5 space-y-1">
                          {programDetails.application_opening_date && (
                            <div className="flex justify-between">
                              <span>Opens:</span>
                              <span className="font-medium text-foreground">{formatDate(programDetails.application_opening_date)}</span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span>Deadline:</span>
                            <span className="font-medium text-foreground">{formatDate(programDetails.application_deadline)}</span>
                          </div>
                          {programDetails.scholarship_deadline && (
                            <div className="flex justify-between">
                              <span>Scholarship:</span>
                              <span className="font-medium text-foreground">{formatDate(programDetails.scholarship_deadline)}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className={cn(
                        "p-2.5 rounded-md border transition-all",
                        programDetails.target_intake === "secondary" || programDetails.target_intake === "both"
                          ? "border-academia/50 bg-background/90 shadow-2xs"
                          : "border-border/40 bg-background/40 opacity-70"
                      )}>
                        <div className="font-semibold text-foreground flex items-center justify-between">
                          <span>Secondary: {programDetails.secondary_intake_term || "Spring"}</span>
                          {(programDetails.target_intake === "secondary" || programDetails.target_intake === "both") && (
                            <span className="text-[10px] text-academia font-semibold uppercase tracking-wider px-1 rounded bg-academia/10">Active Target</span>
                          )}
                        </div>
                        <div className="text-muted-foreground mt-1.5 space-y-1">
                          {programDetails.secondary_opening_date && (
                            <div className="flex justify-between">
                              <span>Opens:</span>
                              <span className="font-medium text-foreground">{formatDate(programDetails.secondary_opening_date)}</span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span>Deadline:</span>
                            <span className="font-medium text-foreground">
                              {programDetails.secondary_intake_deadline ? formatDate(programDetails.secondary_intake_deadline) : "TBD / Check Portal"}
                            </span>
                          </div>
                          {programDetails.secondary_scholarship_deadline && (
                            <div className="flex justify-between">
                              <span>Scholarship:</span>
                              <span className="font-medium text-foreground">{formatDate(programDetails.secondary_scholarship_deadline)}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                {toSafeExternalUrl(programDetails.website) && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground block text-xs uppercase tracking-wider mb-1">Program Website</span>
                    <a href={toSafeExternalUrl(programDetails.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                      {programDetails.website} <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
                {toSafeExternalUrl(programDetails.portal_url) && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground block text-xs uppercase tracking-wider mb-1">Application Portal</span>
                    <a href={toSafeExternalUrl(programDetails.portal_url)} target="_blank" rel="noopener noreferrer" className="text-academia font-medium hover:underline flex items-center gap-1">
                      Continue Application <ExternalLink className="h-3 w-3" />
                    </a>
                    {programDetails.portal_username && (
                      <span className="text-xs text-muted-foreground mt-1 block">Username: {programDetails.portal_username}</span>
                    )}
                  </div>
                )}
                {toSafeExternalUrl(organization?.website) && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground block text-xs uppercase tracking-wider mb-1">University Website</span>
                    <a href={toSafeExternalUrl(organization?.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                      {organization?.website} <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
                
                {programDetails.requirements && (
                  <div className="col-span-2 mt-4 pt-4 border-t border-border/50">
                    <span className="text-muted-foreground block text-xs uppercase tracking-wider mb-2">Application Requirements</span>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {programDetails.application_fee && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1">
                          <DollarSign className="w-3 h-3" />
                          App Fee: {programDetails.application_fee.amount} {programDetails.application_fee.currency}
                        </span>
                      )}
                      {programDetails.course_fee && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1">
                          <DollarSign className="w-3 h-3" />
                          Course Fee: {programDetails.course_fee.amount} {programDetails.course_fee.currency}
                        </span>
                      )}
                      {programDetails.requirements.gre_required && (
                        <div className="flex gap-2">
                          <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1">
                            GRE: 
                            {programDetails.requirements.gre_required === "yes" || programDetails.requirements.gre_required === true ? <Check className="w-3 h-3 text-green-500" /> : 
                             programDetails.requirements.gre_required === "maybe" || programDetails.requirements.gre_required === "optional" ? <HelpCircle className="w-3 h-3 text-yellow-500" /> : 
                             <X className="w-3 h-3 text-red-500" />}
                          </span>
                          {programDetails.requirements.min_gre_verbal && (
                            <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">V: {programDetails.requirements.min_gre_verbal}</span>
                          )}
                          {programDetails.requirements.min_gre_quant && (
                            <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Q: {programDetails.requirements.min_gre_quant}</span>
                          )}
                          {programDetails.requirements.min_gre_writing && (
                            <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">AWA: {programDetails.requirements.min_gre_writing}</span>
                          )}
                        </div>
                      )}
                      {programDetails.requirements.toefl_required && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1">
                          TOEFL/IELTS: 
                          {programDetails.requirements.toefl_required === "yes" || programDetails.requirements.toefl_required === true ? <Check className="w-3 h-3 text-green-500" /> : 
                           programDetails.requirements.toefl_required === "maybe" || programDetails.requirements.toefl_required === "optional" ? <HelpCircle className="w-3 h-3 text-yellow-500" /> : 
                           <X className="w-3 h-3 text-red-500" />}
                        </span>
                      )}
                      {programDetails.requirements.min_toefl_score && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Min TOEFL: {programDetails.requirements.min_toefl_score}</span>
                      )}
                      {programDetails.requirements.min_ielts_score && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Min IELTS: {programDetails.requirements.min_ielts_score}</span>
                      )}
                      {programDetails.requirements.gmat_required && (
                        <div className="flex gap-2">
                          <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1">
                            GMAT: 
                            {programDetails.requirements.gmat_required === "yes" || programDetails.requirements.gmat_required === true ? <Check className="w-3 h-3 text-green-500" /> : 
                             programDetails.requirements.gmat_required === "maybe" || programDetails.requirements.gmat_required === "optional" ? <HelpCircle className="w-3 h-3 text-yellow-500" /> : 
                             <X className="w-3 h-3 text-red-500" />}
                          </span>
                          {programDetails.requirements.min_gmat_score && (
                            <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Min GMAT: {programDetails.requirements.min_gmat_score}</span>
                          )}
                        </div>
                      )}
                      {programDetails.requirements.gate_required && (
                        <div className="flex gap-2">
                          <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1">
                            GATE: 
                            {programDetails.requirements.gate_required === "yes" || programDetails.requirements.gate_required === true ? <Check className="w-3 h-3 text-green-500" /> : 
                             programDetails.requirements.gate_required === "maybe" || programDetails.requirements.gate_required === "optional" ? <HelpCircle className="w-3 h-3 text-yellow-500" /> : 
                             <X className="w-3 h-3 text-red-500" />}
                          </span>
                          {programDetails.requirements.min_gate_score && (
                            <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Cutoff: {programDetails.requirements.min_gate_score}</span>
                          )}
                        </div>
                      )}
                      {programDetails.requirements.additional_exams && programDetails.requirements.additional_exams.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {programDetails.requirements.additional_exams.map((exam, idx) => (
                            <span key={idx} className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1">
                              <Award className="w-3 h-3 text-academia" />
                              {exam.name}: 
                              {exam.required === "yes" ? <Check className="w-3 h-3 text-green-500" /> :
                               exam.required === "recommended" ? <span className="text-amber-500 text-[10px] font-semibold">REC</span> :
                               exam.required === "optional" || exam.required === "maybe" ? <HelpCircle className="w-3 h-3 text-yellow-500" /> :
                               <X className="w-3 h-3 text-red-500" />}
                              {exam.min_score && <span className="text-muted-foreground ml-1">({exam.min_score})</span>}
                            </span>
                          ))}
                        </div>
                      )}
                      {programDetails.requirements.personal_statement_required && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Personal Statement <Check className="w-3 h-3 inline text-green-500 ml-1" /></span>
                      )}
                      {(programDetails.requirements.sop_required ?? programDetails.requirements.writing_sample_required) && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Statement of Purpose <Check className="w-3 h-3 inline text-green-500 ml-1" /></span>
                      )}
                      {programDetails.requirements.sop_required !== undefined && programDetails.requirements.writing_sample_required && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Writing Sample <Check className="w-3 h-3 inline text-green-500 ml-1" /></span>
                      )}
                      {programDetails.requirements.foreign_language_required && (
                        <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">Foreign Language <Check className="w-3 h-3 inline text-green-500 ml-1" /></span>
                      )}
                      {programDetails.requirements.lor_count !== undefined && (
                        programDetails.requirements.lor_count === 0 ? (
                          <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded-md text-xs font-medium">
                            0 Recommendations (None Required)
                          </span>
                        ) : (
                          <span className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs font-medium">
                            {programDetails.requirements.lor_count} Recommendations
                          </span>
                        )
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs h-7 text-academia hover:text-academia/80 px-2 flex items-center gap-1"
                        onClick={() => router.push('/academia/tests')}
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" /> Tests & Exams Hub
                      </Button>
                    </div>
                  </div>
                )}

              </div>
            )}
          </section>

          {/* Advisors / Contacts */}
          <LinkedContactsCard 
            targetId={programId} 
            targetType="program" 
            organizationId={organization?._id as Id<"organizations">} 
            contacts={advisors || []} 
            theme="academia" 
            textToScore={(programDetails as any).requirements_notes || programDetails.program_name} 
          />

          {/* Letter of Recommendation (LOR) Tracker */}
          <ProgramLORCard programId={programId} programDetails={programDetails} />

          {/* Requirements & Progress Checklist */}
          <section className="bg-card border border-border/50 rounded-xl p-6">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4">
              <BookOpen className="h-5 w-5 text-academia" />
              Requirements & Progress
            </h2>
            
            <div className="space-y-2 mb-4">
              {(programDetails.requirements_checklist || []).map((req: any, idx: number) => (
                <div key={idx} className="flex items-start gap-3 p-3 bg-secondary/10 border border-border/50 rounded-md">
                  <input 
                    type="checkbox" 
                    checked={req.done}
                    onChange={async (e) => {
                      const newChecklist = [...(programDetails.requirements_checklist || [])];
                      newChecklist[idx].done = e.target.checked;
                      await updateRequirements({ id: programId, requirements_checklist: newChecklist });
                    }}
                    className="mt-1 rounded border-input text-academia focus:ring-academia"
                  />
                  <div className="flex-1">
                    <p className={cn("text-sm font-medium", req.done && "line-through text-muted-foreground")}>{req.label}</p>
                    {isEditing ? (
                      <Input
                        value={req.notes || ""}
                        onChange={(e) => {
                          const newChecklist = [...(programDetails.requirements_checklist || [])];
                          newChecklist[idx].notes = e.target.value;
                          updateRequirements({ id: programId, requirements_checklist: newChecklist });
                        }}
                        className="h-7 text-xs mt-1 bg-background"
                        placeholder="Add notes (e.g. Received 2/3 LORs)"
                      />
                    ) : (
                      req.notes && <p className="text-xs text-muted-foreground mt-0.5">{req.notes}</p>
                    )}
                  </div>
                  {isEditing && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="text-red-500 h-6 px-2"
                      onClick={async () => {
                        const newChecklist = [...(programDetails.requirements_checklist || [])];
                        newChecklist.splice(idx, 1);
                        await updateRequirements({ id: programId, requirements_checklist: newChecklist });
                      }}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              ))}
              
              {(programDetails.requirements_checklist || []).length === 0 && (
                <p className="text-sm text-muted-foreground italic">No requirements tracked yet.</p>
              )}
            </div>

            {isEditing && (
              <div className="flex gap-2">
                <Input 
                  placeholder="New Requirement (e.g. GRE > 320, 3 LORs)" 
                  value={newRequirementLabel}
                  onChange={e => setNewRequirementLabel(e.target.value)}
                  className="flex-1"
                />
                <Button 
                  onClick={async () => {
                    if (!newRequirementLabel.trim()) return;
                    const newChecklist = [...(programDetails.requirements_checklist || []), { label: newRequirementLabel.trim(), done: false, notes: "" }];
                    await updateRequirements({ id: programId, requirements_checklist: newChecklist });
                    setNewRequirementLabel("");
                  }}
                  className="bg-academia hover:bg-academia/90 text-white"
                >
                  Add Requirement
                </Button>
              </div>
            )}
            {!isEditing && (
              <p className="text-xs text-muted-foreground mt-2">Click "Edit Details" to manage requirements.</p>
            )}
          </section>

          {/* SOP & Documents */}
          <ProgramSoPCard programId={programId} programDetails={programDetails} />

          {/* Funding & Scholarships */}
          <ProgramFundingCard programId={programId} programDetails={programDetails} />

          {/* Application Pipeline Status */}
          <section className="bg-card border border-border/50 rounded-xl p-6">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4">
              <Target className="h-5 w-5 text-academia" />
              Application Pipeline
            </h2>
            <div className="text-sm text-muted-foreground bg-muted/30 p-4 rounded-md border border-border/50 space-y-3">
              {gradApp ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                        Current Stage
                      </span>
                      <Select
                        value={gradApp.status}
                        onChange={(e) =>
                          updateGradStatus({
                            id: gradApp._id,
                            status: e.target.value as any,
                          })
                        }
                        className="h-8 text-xs bg-background border-border/60 font-medium w-60"
                      >
                        <option value="shortlisted">Shortlisted</option>
                        <option value="requirements_mapped">Requirements Mapped</option>
                        <option value="application_started">Application Started</option>
                        <option value="materials_complete">Materials Complete</option>
                        <option value="submitted">Submitted</option>
                        <option value="interview_additional_requested">Interview / Additional Requested</option>
                        <option value="decision_received">Decision Received</option>
                      </Select>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {(gradApp.status === "submitted" ||
                        gradApp.status === "interview_additional_requested" ||
                        gradApp.status === "decision_received") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push('/status?track=academia')}
                          className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 text-xs"
                        >
                          Open Status Tracker
                        </Button>
                      )}
                      <Button variant="secondary" size="sm" onClick={() => router.push('/academia')}>
                        Open Pipeline
                      </Button>
                    </div>
                  </div>
                  {(gradApp.submitted_at || gradApp.decision_at || gradApp.outcome || gradApp.funding_offer_notes) && (
                    <div className="pt-2.5 border-t border-border/40 flex flex-wrap gap-4 text-xs">
                      {gradApp.submitted_at && (
                        <span>
                          Submitted: <strong className="text-foreground">{formatDate(gradApp.submitted_at)}</strong>
                        </span>
                      )}
                      {gradApp.decision_at && (
                        <span>
                          Decision Date: <strong className="text-foreground">{formatDate(gradApp.decision_at)}</strong>
                        </span>
                      )}
                      {gradApp.outcome && (
                        <span>
                          Outcome: <strong className="text-emerald-600 dark:text-emerald-400 uppercase">{gradApp.outcome.replace(/_/g, " ")}</strong>
                        </span>
                      )}
                      {gradApp.funding_offer_notes && (
                        <span className="w-full text-foreground/90">
                          Notes: {gradApp.funding_offer_notes}
                        </span>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-between">
                  <p>No active application pipeline started yet.</p>
                  <Button variant="default" size="sm" onClick={handleStartPipeline} className="bg-academia hover:bg-academia/90 text-white">
                    Start Pipeline
                  </Button>
                </div>
              )}
            </div>
          </section>

        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-6">
          {/* Decision Log */}
          <section className="bg-card border border-border/50 rounded-xl p-6 flex flex-col h-full">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4">
              <Activity className="h-5 w-5 text-academia" />
              Decision Log
            </h2>
            <div className="flex-1 overflow-y-auto mb-4 space-y-4">
              {decision_log.map((log, i) => (
                <div key={i} className="border-l-2 border-primary/20 pl-3 pb-2 relative group">
                  <div className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-academia"></div>
                  {editingLogIndex === i ? (
                    <div className="flex flex-col gap-2 mt-1">
                      <Select 
                        value={editLogAction} 
                        onChange={(e) => setEditLogAction(e.target.value as any)}
                        className="h-8 text-xs bg-secondary/50 border-border/50"
                      >
                        <option value="note">Add Note</option>
                        <option value="tier_changed">Tier Changed</option>
                        <option value="dropped">Dropped from Shortlist</option>
                      </Select>
                      <Input 
                        value={editLogReason}
                        onChange={(e) => setEditLogReason(e.target.value)}
                        className="text-sm h-8"
                      />
                      <div className="flex gap-2 justify-end">
                        <Button variant="ghost" size="sm" className="h-6 text-xs px-2" onClick={() => setEditingLogIndex(null)}>Cancel</Button>
                        <Button size="sm" className="h-6 text-xs px-2" onClick={async () => {
                          if (editLogReason.trim()) {
                            await editDecisionLogEntry({ id: programId, logIndex: i, action: editLogAction, reason: editLogReason.trim() });
                            setEditingLogIndex(null);
                          }
                        }}>Save</Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-xs text-muted-foreground flex justify-between">
                        <span className="uppercase font-bold tracking-wider">{log.action.replace("_", " ")}</span>
                        <div className="flex items-center gap-2">
                          <span>{formatDate(log.date)}</span>
                          <button onClick={() => {
                            setEditingLogIndex(i);
                            setEditLogAction(log.action as any);
                            setEditLogReason(log.reason);
                          }} className="text-xs text-primary hover:underline opacity-0 group-hover:opacity-100 transition-opacity">Edit</button>
                          <button onClick={async () => {
                            if (await confirm({ title: "Delete this log entry?", confirmLabel: "Delete", destructive: true })) {
                              await deleteDecisionLogEntry({ id: programId, logIndex: i });
                            }
                          }} className="text-xs text-red-500 hover:underline opacity-0 group-hover:opacity-100 transition-opacity">Delete</button>
                        </div>
                      </div>
                      <div className="text-sm mt-1">{log.reason}</div>
                    </>
                  )}
                </div>
              ))}
            </div>
            
            <div className="mt-auto pt-4 border-t border-border/50">
              <div className="flex flex-col gap-2">
                <Select 
                  value={newLogAction} 
                  onChange={(e) => setNewLogAction(e.target.value as any)}
                  className="h-8 text-xs bg-secondary/50 border-border/50"
                >
                  <option value="note">Add Note</option>
                  <option value="tier_changed">Tier Changed</option>
                  <option value="dropped">Dropped from Shortlist</option>
                </Select>
                <div className="flex gap-2">
                  <Input 
                    placeholder="Log a thought or reason..." 
                    value={newLogReason}
                    onChange={(e) => setNewLogReason(e.target.value)}
                    className="text-sm"
                    onKeyDown={(e) => e.key === "Enter" && handleAddLog()}
                  />
                  <Button size="sm" onClick={handleAddLog}>Log</Button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

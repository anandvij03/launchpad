"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceAction, useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Building, Calendar, Mail, FileText, CheckSquare, Edit, Trash2, Check, X, CheckCircle2, Clock, Sparkles, ClipboardCheck, ExternalLink, Briefcase } from "lucide-react";
import { DocumentManager } from "@/components/documents/DocumentManager";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { formatDate, cn, formatUserErrorMessage, toSafeExternalUrl, toDateInputValue, fromDateInputValue } from "@/lib/utils";
import { getAiNotConfiguredCopy } from "@/components/shared/AiNotConfiguredNotice";
import { LinkedContactsCard } from "@/components/shared/LinkedContactsCard";
import { useFeedback } from "@/components/ui/feedback";

export default function ApplicationDetailPage() {
  const { toast, confirm } = useFeedback();
  const params = useParams();
  const router = useRouter();
  const oppId = params.id as Id<"opportunities">;
  
  const appDetails = useWorkspaceQuery(api.opportunities.getWithAppDetails, { id: oppId }) as any;
  const updateOpp = useWorkspaceMutation(api.opportunities.update);
  const updateOrg = useWorkspaceMutation(api.organizations.update);
  const updateAppStatus = useWorkspaceMutation(api.applications.updateStatus);
  const updateTracking = useWorkspaceMutation(api.applications.updateTracking);
  const calculateScore = useWorkspaceAction(api.ai.scoreFit);
  const aiStatus = useWorkspaceQuery(api.aiSettings.getAiAccessStatus);
  const deleteOpp = useWorkspaceMutation(api.opportunities.remove);
  const acceptDraft = useWorkspaceMutation(api.opportunities.acceptDraft);
  const discardDraft = useWorkspaceMutation(api.opportunities.discardDraft);
  
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [isScoring, setIsScoring] = useState(false);

  // Tracking dialog state
  const [trackingDialogOpen, setTrackingDialogOpen] = useState(false);
  const [trackingForm, setTrackingForm] = useState({
    status: "preparing_materials" as any,
    applied_at: "",
    oa_date: "",
    follow_up_date: "",
    follow_up_notes: "",
    decision_date: "",
    portal_url: "",
  });

  const handleOpenTrackingDialog = () => {
    if (!appDetails) return;
    setTrackingForm({
      status: appDetails.status,
      applied_at: toDateInputValue(appDetails.applied_at || appDetails.submitted_at),
      oa_date: toDateInputValue(appDetails.oa_date),
      follow_up_date: toDateInputValue(appDetails.follow_up_date),
      follow_up_notes: appDetails.follow_up_notes || "",
      decision_date: toDateInputValue(appDetails.decision_date),
      portal_url: appDetails.portal_url || appDetails.opportunity?.website || "",
    });
    setTrackingDialogOpen(true);
  };

  const handleSaveTracking = async () => {
    if (!appDetails?.application_id) return;
    const appliedTs = fromDateInputValue(trackingForm.applied_at);
    await updateTracking({
      id: appDetails.application_id,
      status: trackingForm.status,
      applied_at: appliedTs,
      submitted_at: appliedTs,
      oa_date: fromDateInputValue(trackingForm.oa_date),
      follow_up_date: fromDateInputValue(trackingForm.follow_up_date),
      follow_up_notes: trackingForm.follow_up_notes || null,
      decision_date: fromDateInputValue(trackingForm.decision_date),
      portal_url: trackingForm.portal_url || null,
    });
    setTrackingDialogOpen(false);
  };

  const handleQuickStatusChange = async (newStatus: string) => {
    if (appDetails?.application_id) {
      await updateAppStatus({
        id: appDetails.application_id,
        status: newStatus as any,
      });
    }
  };

  const handleScoreFit = async () => {
    if (aiStatus && !aiStatus.ai_configured) {
      toast.info(getAiNotConfiguredCopy(aiStatus, "fit scoring").description);
      return;
    }
    if (!appDetails?.opportunity) return;
    setIsScoring(true);
    try {
      await calculateScore({
        textToScore: appDetails.opportunity.jd_text,
        opportunityId: appDetails.opportunity._id,
      });
    } catch (e: any) {
      toast.error(formatUserErrorMessage(e, "Failed to calculate fit score."));
    } finally {
      setIsScoring(false);
    }
  };

  const handleDelete = async () => {
    if (
      await confirm({
        title: "Delete this opportunity?",
        description: "This will delete the opportunity and its associated application. This action cannot be undone.",
        confirmLabel: "Delete Opportunity",
        destructive: true,
      })
    ) {
      await deleteOpp({ id: oppId });
      router.push('/industry');
    }
  };

  const handleAccept = async () => {
    if (!appDetails?.opportunity) return;
    await acceptDraft({ id: appDetails.opportunity._id });
  };

  const handleDiscard = async () => {
    if (!appDetails?.opportunity) return;
    if (
      await confirm({
        title: "Discard this draft?",
        confirmLabel: "Discard",
        destructive: true,
      })
    ) {
      await discardDraft({ id: appDetails.opportunity._id });
      router.push('/industry');
    }
  };

  const handleSave = async () => {
    if (!appDetails?.opportunity) return;
    
    // Update opportunity
    const oppFields: any = {};
    if (editForm.title !== undefined) oppFields.title = editForm.title;
    if (editForm.jd_text !== undefined) oppFields.jd_text = editForm.jd_text;
    if (editForm.application_deadline !== undefined) oppFields.application_deadline = editForm.application_deadline;
    if (editForm.posted_date !== undefined) oppFields.posted_date = editForm.posted_date;
    if (editForm.department !== undefined) oppFields.department = editForm.department;
    if (editForm.website !== undefined) oppFields.website = editForm.website;
    if (editForm.type !== undefined) oppFields.type = editForm.type;
    if (editForm.source !== undefined) oppFields.source = editForm.source;
    
    if (Object.keys(oppFields).length > 0) {
      await updateOpp({ id: appDetails.opportunity._id, ...oppFields });
    }

    // Update organization
    if (appDetails.organization) {
      const orgFields: any = {};
      if (editForm.orgName !== undefined) orgFields.name = editForm.orgName;
      if (editForm.orgType !== undefined) orgFields.type = editForm.orgType;
      if (editForm.orgLocation !== undefined) orgFields.location = editForm.orgLocation;
      if (editForm.orgWebsite !== undefined) orgFields.website = editForm.orgWebsite;
      if (editForm.orgQsRanking !== undefined) orgFields.qs_ranking = editForm.orgQsRanking;

      if (Object.keys(orgFields).length > 0) {
        await updateOrg({ id: appDetails.organization._id, ...orgFields });
      }
    }

    setIsEditing(false);
  };

  if (appDetails === undefined) return <div className="p-8">Loading...</div>;
  if (appDetails === null) return <div className="p-8">Application not found.</div>;

  const { opportunity, organization } = appDetails;

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.push('/industry')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">{opportunity?.title || "Untitled Role"}</h1>
            <p className="text-sm text-muted-foreground flex items-center gap-2 mt-1 flex-wrap">
              <Building className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-[150px] sm:max-w-none">{organization?.name || "Unknown Org"}</span>
              <span className="text-border mx-1">|</span>
              <span className="capitalize whitespace-nowrap">{appDetails.status.replace(/_/g, " ")}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {appDetails.status === "draft" ? (
            <>
              <Button variant="outline" size="sm" className="border-destructive/30 text-destructive hover:bg-destructive/10" onClick={handleDiscard}>
                <X className="h-4 w-4 mr-2" />
                Discard Draft
              </Button>
              <Button size="sm" onClick={handleAccept}>
                <Check className="h-4 w-4 mr-2" />
                Accept Draft
              </Button>
            </>
          ) : (
            <Button variant="destructive" size="sm" onClick={handleDelete}>
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6 max-w-5xl mx-auto w-full grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="col-span-1 md:col-span-2 flex flex-col gap-6">
          {/* Post-Application Tracking & Status Card */}
          {appDetails.application_id && (
            <section className="bg-card border border-border/50 rounded-xl p-4 md:p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-5 w-5 text-blue-500" />
                  <h2 className="text-lg font-semibold">Application Tracker</h2>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={appDetails.status}
                    onChange={(e) => handleQuickStatusChange(e.target.value)}
                    className={cn(
                      "px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer bg-background transition-colors focus:outline-none",
                      appDetails.status === "offer_or_accepted" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" :
                      appDetails.status === "oa_or_initial_chat" || appDetails.status === "interview_or_proposal" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30" :
                      appDetails.status === "submitted_or_outreach" ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30" :
                      appDetails.status === "rejected" || appDetails.status === "withdrawn" || appDetails.status === "ghosted" ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30" :
                      "bg-secondary/70 text-muted-foreground border-border/50"
                    )}
                  >
                    <option value="preparing_materials">Preparing Materials</option>
                    <option value="submitted_or_outreach">Submitted / Outreach</option>
                    <option value="oa_or_initial_chat">OA / Initial Chat</option>
                    <option value="interview_or_proposal">Interview / Proposal</option>
                    <option value="offer_or_accepted">Offer / Accepted</option>
                    <option value="rejected">Rejected</option>
                    <option value="withdrawn">Withdrawn</option>
                    <option value="ghosted">Ghosted</option>
                  </select>
                  <Button variant="outline" size="sm" onClick={handleOpenTrackingDialog} className="h-8 text-xs">
                    <Edit className="h-3.5 w-3.5 mr-1" /> Edit Milestones
                  </Button>
                </div>
              </div>

              {/* Salient Post-Application Milestones Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {/* Submission Date */}
                <div className="p-3 rounded-lg bg-secondary/30 border border-border/40">
                  <span className="text-[11px] text-muted-foreground font-medium block">
                    {appDetails.status === "preparing_materials" ? "Target Submission Deadline" : "Submission Date"}
                  </span>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold text-foreground">
                    {appDetails.status === "preparing_materials" ? (
                      appDetails.opportunity?.application_deadline ? (
                        <>
                          <Calendar className="h-3.5 w-3.5 text-amber-500" />
                          <span>Due: {formatDate(appDetails.opportunity.application_deadline)}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground font-normal">Rolling / Not set</span>
                      )
                    ) : (
                      (appDetails.applied_at || appDetails.submitted_at) ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-blue-500" />
                          <span>Submitted: {formatDate(appDetails.applied_at || appDetails.submitted_at)}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground font-normal">Marked Submitted</span>
                      )
                    )}
                  </div>
                </div>

                {/* Next Follow-up Check */}
                <div className="p-3 rounded-lg bg-secondary/30 border border-border/40">
                  <span className="text-[11px] text-muted-foreground font-medium block">Next Follow-up Check</span>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold text-foreground">
                    {appDetails.follow_up_date ? (
                      <>
                        <Clock className="h-3.5 w-3.5 text-cyan-500" />
                        <span>{formatDate(appDetails.follow_up_date)}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground font-normal">None scheduled</span>
                    )}
                  </div>
                  {appDetails.follow_up_notes && (
                    <p className="text-[11px] text-muted-foreground mt-1 line-clamp-1 italic">
                      "{appDetails.follow_up_notes}"
                    </p>
                  )}
                </div>

                {/* Expected Decision / Offer */}
                <div className="p-3 rounded-lg bg-secondary/30 border border-border/40">
                  <span className="text-[11px] text-muted-foreground font-medium block">Expected Decision / Offer</span>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold text-foreground">
                    {appDetails.decision_date ? (
                      <>
                        <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                        <span>{formatDate(appDetails.decision_date)}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground font-normal">Not estimated</span>
                    )}
                  </div>
                </div>

                {/* Online Assessment */}
                {appDetails.oa_date && (
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 sm:col-span-2 lg:col-span-1">
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium block">Online Assessment (OA)</span>
                    <div className="mt-1 flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                      <ClipboardCheck className="h-3.5 w-3.5 text-amber-500" />
                      <span>Due: {formatDate(appDetails.oa_date)}</span>
                    </div>
                  </div>
                )}

                {/* Candidate Portal Access */}
                {toSafeExternalUrl(appDetails.portal_url || appDetails.opportunity?.website) && (
                  <div className="p-3 rounded-lg bg-secondary/30 border border-border/40 sm:col-span-2 lg:col-span-2 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-muted-foreground font-medium block">Candidate Portal</span>
                      <span className="text-xs font-semibold text-foreground">
                        {organization?.name || "Company"} Application Portal
                      </span>
                    </div>
                    <a
                      href={toSafeExternalUrl(appDetails.portal_url || appDetails.opportunity?.website)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-medium border border-blue-500/20 transition-colors"
                    >
                      <span>Check Portal</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </div>
            </section>
          )}

          <section className="bg-card border border-border/50 rounded-xl p-4 md:p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <FileText className="h-5 w-5 text-industry" />
                Notes & Details
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setIsEditing(!isEditing)}>
                <Edit className="h-4 w-4 mr-2" />
                {isEditing ? "Cancel" : "Edit Details"}
              </Button>
            </div>
            
            {isEditing ? (
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Opportunity Title</label>
                  <Input 
                    className="mt-1"
                    value={editForm.title ?? opportunity?.title ?? ""} 
                    onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Job Description / Notes</label>
                  <Textarea 
                    className="min-h-[200px] mt-1" 
                    value={editForm.jd_text ?? opportunity?.jd_text ?? ""} 
                    onChange={e => setEditForm({ ...editForm, jd_text: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Type</label>
                    <select 
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors mt-1"
                      value={editForm.type ?? opportunity?.type ?? "internship"} 
                      onChange={e => setEditForm({ ...editForm, type: e.target.value })}
                    >
                      <option value="internship">Internship</option>
                      <option value="job">Job</option>
                      <option value="capstone">Capstone</option>
                      <option value="undergrad_thesis">Undergrad Thesis</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Source</label>
                    <select 
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors mt-1"
                      value={editForm.source ?? opportunity?.source ?? "manual_other"} 
                      onChange={e => setEditForm({ ...editForm, source: e.target.value })}
                    >
                      <option value="career_page">Career Page</option>
                      <option value="linkedin">LinkedIn</option>
                      <option value="professor_outreach">Professor Outreach</option>
                      <option value="iaeste_daad_program">IAESTE / DAAD</option>
                      <option value="cold_email">Cold Email</option>
                      <option value="manual_other">Other / Manual</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Program Department</label>
                    <Input 
                      className="mt-1"
                      placeholder="e.g. Computer Science"
                      value={editForm.department ?? opportunity?.department ?? ""} 
                      onChange={e => setEditForm({ ...editForm, department: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Opportunity Link / Website</label>
                    <Input 
                      className="mt-1"
                      type="url"
                      placeholder="https://..."
                      value={editForm.website ?? opportunity?.website ?? ""} 
                      onChange={e => setEditForm({ ...editForm, website: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Opening / Posted Date</label>
                    <Input 
                      type="date" 
                      className="mt-1"
                      value={toDateInputValue(editForm.posted_date ?? opportunity?.posted_date)}
                      onChange={e => setEditForm({
                        ...editForm,
                        posted_date: fromDateInputValue(e.target.value) ?? undefined,
                      })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Application Deadline</label>
                    <Input 
                      type="date" 
                      className="mt-1"
                      value={toDateInputValue(editForm.application_deadline ?? opportunity?.application_deadline)}
                      onChange={e => setEditForm({
                        ...editForm,
                        application_deadline: fromDateInputValue(e.target.value) ?? undefined,
                      })}
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <Button onClick={handleSave}>Save Changes</Button>
                </div>
              </div>
            ) : (
              <>
                <div className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {opportunity?.jd_text || "No notes provided."}
                </div>
                
                {opportunity?.department && (
                  <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">Department:</span> {opportunity.department}
                  </div>
                )}
                {opportunity?.posted_date && (
                  <div className="mt-2 flex items-center gap-2 text-sm">
                    <Calendar className="h-4 w-4 text-primary" />
                    Opening Date: {formatDate(opportunity.posted_date)}
                  </div>
                )}
                {opportunity?.application_deadline && (
                  <div className="mt-2 flex items-center gap-2 text-sm">
                    <Calendar className="h-4 w-4 text-primary" />
                    Deadline: {formatDate(opportunity.application_deadline)}
                  </div>
                )}
                {toSafeExternalUrl(opportunity?.website) && (
                  <div className="mt-2 text-sm">
                    <span className="text-muted-foreground font-medium">Link: </span>
                    <a href={toSafeExternalUrl(opportunity?.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      {opportunity.website}
                    </a>
                  </div>
                )}
                <div className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
                  <div><span className="text-muted-foreground">Type:</span> <span className="capitalize">{opportunity?.type?.replace(/_/g, " ")}</span></div>
                  <div><span className="text-muted-foreground">Source:</span> <span className="capitalize">{opportunity?.source?.replace(/_/g, " ")}</span></div>
                </div>
              </>
            )}

            {/* Organization Metadata Box */}
            <div className="mt-6 bg-muted/30 p-4 rounded-md border border-border/50">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Building className="h-4 w-4 text-muted-foreground" />
                  Organization Details
                </h3>
              </div>
              
              {isEditing ? (
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Organization Name</label>
                    <Input 
                      className="mt-1"
                      value={editForm.orgName ?? organization?.name ?? ""} 
                      onChange={e => setEditForm({ ...editForm, orgName: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium">Type</label>
                      <select 
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors mt-1"
                        value={editForm.orgType ?? organization?.type ?? "company"} 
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
                        value={editForm.orgLocation ?? organization?.location ?? ""} 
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
                        value={editForm.orgWebsite ?? organization?.website ?? ""} 
                        onChange={e => setEditForm({ ...editForm, orgWebsite: e.target.value })}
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
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-y-2 text-sm">
                  <div><span className="text-muted-foreground">Type:</span> <span className="capitalize">{organization?.type}</span></div>
                  <div><span className="text-muted-foreground">Location:</span> {organization?.location}</div>
                  {organization?.qs_ranking && (
                    <div><span className="text-muted-foreground">QS Ranking:</span> #{organization?.qs_ranking}</div>
                  )}
                  {toSafeExternalUrl(organization?.website) && (
                    <div className="col-span-2">
                      <span className="text-muted-foreground">Website:</span>{" "}
                      <a href={toSafeExternalUrl(organization?.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{organization?.website}</a>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* AI Fit Score Box */}
            <div className="mt-4 flex items-center justify-between bg-muted/30 p-4 rounded-md border border-border/50">
              <div>
                <h3 className="font-semibold flex items-center gap-2">
                  AI Fit Score
                  {opportunity?.fit_score !== undefined && (
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${opportunity.fit_score >= 80 ? 'bg-green-100 text-green-800' : opportunity.fit_score >= 50 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>
                      {opportunity.fit_score}/100
                    </span>
                  )}
                </h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {opportunity?.fit_score === undefined && "Not scored yet."}
                </p>
                {opportunity?.fit_rationale && (
                  <p className="text-sm mt-2 italic border-l-2 pl-2 border-primary/50">
                    "{opportunity.fit_rationale}"
                  </p>
                )}
              </div>
              <Button variant="secondary" onClick={handleScoreFit} disabled={isScoring}>
                {isScoring ? "Scoring..." : "Calculate Fit"}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground mt-3 pt-2 border-t border-border/40">
              AI Fit Score is an advisory sorting aid generated via OpenRouter from your profile keywords and this posting—not a hiring or admission probability.
            </p>
          </section>

          {/* Key Researchers & Contacts */}
          <LinkedContactsCard 
            targetId={opportunity?._id as Id<"opportunities">} 
            targetType="opportunity" 
            organizationId={organization?._id as Id<"organizations">} 
            contacts={appDetails.contacts || []} 
            theme="industry" 
            textToScore={opportunity?.jd_text || opportunity?.title} 
          />

          <section className="bg-card border border-border/50 rounded-xl p-6">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4">
              <CheckSquare className="h-5 w-5 text-industry" />
              Checklist & Things To Do
            </h2>
            <div className="text-sm text-muted-foreground">
              {appDetails.checklist && appDetails.checklist.length > 0 ? (
                <ul className="space-y-2">
                  {appDetails.checklist.map((item: any, i: number) => (
                    <li key={i} className="flex items-center gap-2">
                      <input type="checkbox" checked={item.done} readOnly />
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No checklist items yet. (Feature scaffolding)</p>
              )}
            </div>
          </section>

          <section className="bg-card border border-border/50 rounded-xl p-6">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4">
              <Mail className="h-5 w-5 text-industry" />
              Outreach & Mails
            </h2>
            <div className="text-sm text-muted-foreground">
              {appDetails.outreach_log.length > 0 ? (
                <div className="space-y-4">
                  {appDetails.outreach_log.map((log: any, i: number) => (
                    <div key={i} className="border-l-2 border-border pl-4">
                      <p className="font-medium">{formatDate(log.date)} - {log.channel}</p>
                      <p className="text-muted-foreground mt-1">{log.summary}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p>No outreach logged.</p>
              )}
            </div>
          </section>
        </div>

        <div className="col-span-1 flex flex-col gap-6">
          <section className="bg-card border border-border/50 rounded-xl p-6">
            <h2 className="text-lg font-semibold mb-4">Application Documents</h2>
            <DocumentManager targetType="opportunity" targetId={opportunity?._id} />
          </section>
          
          <section className="bg-card border border-border/50 rounded-xl p-6">
            <h2 className="text-lg font-semibold mb-4">Recommendations (LORs)</h2>
            <div className="text-sm text-muted-foreground">
              {appDetails.lor_status && appDetails.lor_status.length > 0 ? (
                <ul className="space-y-2">
                  {appDetails.lor_status.map((lor: any, i: number) => (
                    <li key={i}>
                      <span className="font-medium">{lor.recommender_id}</span>: {lor.status}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No recommendations tracked for this application.</p>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Edit Post-Application Tracking Dialog */}
      <Dialog
        open={trackingDialogOpen}
        onClose={() => setTrackingDialogOpen(false)}
        title="Edit Application Milestones & Tracking"
        className="sm:max-w-[520px]"
      >
        <div className="space-y-4 py-3">
          <div className="p-3 rounded-lg bg-secondary/30 border border-border/50">
            <h4 className="font-semibold text-sm text-foreground">{opportunity?.title}</h4>
            <p className="text-xs text-muted-foreground mt-0.5">{organization?.name}</p>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div className="col-span-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pipeline Status</label>
              <select
                value={trackingForm.status}
                onChange={(e) => {
                  const newStatus = e.target.value as any;
                  setTrackingForm({
                    ...trackingForm,
                    status: newStatus,
                    applied_at: newStatus !== "preparing_materials" && !trackingForm.applied_at ? toDateInputValue(Date.now()) : trackingForm.applied_at,
                  });
                }}
                className="flex h-9 w-full rounded-md border border-input bg-secondary/50 px-3 py-1 text-sm shadow-sm transition-colors mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="preparing_materials">Preparing Materials</option>
                <option value="submitted_or_outreach">Submitted / Outreach</option>
                <option value="oa_or_initial_chat">OA / Initial Chat</option>
                <option value="interview_or_proposal">Interview / Proposal</option>
                <option value="offer_or_accepted">Offer / Accepted</option>
                <option value="rejected">Rejected</option>
                <option value="withdrawn">Withdrawn</option>
                <option value="ghosted">Ghosted</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium">Applied Date</label>
              <Input
                type="date"
                value={trackingForm.applied_at}
                onChange={(e) => setTrackingForm({ ...trackingForm, applied_at: e.target.value })}
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium">Online Assessment (OA) Due</label>
              <Input
                type="date"
                value={trackingForm.oa_date}
                onChange={(e) => setTrackingForm({ ...trackingForm, oa_date: e.target.value })}
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium">Next Follow-up Check Date</label>
              <Input
                type="date"
                value={trackingForm.follow_up_date}
                onChange={(e) => setTrackingForm({ ...trackingForm, follow_up_date: e.target.value })}
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium">Expected Decision / Offer Date</label>
              <Input
                type="date"
                value={trackingForm.decision_date}
                onChange={(e) => setTrackingForm({ ...trackingForm, decision_date: e.target.value })}
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div className="col-span-2">
              <label className="text-xs font-medium">Follow-up / Portal Check Note</label>
              <Input
                value={trackingForm.follow_up_notes}
                onChange={(e) => setTrackingForm({ ...trackingForm, follow_up_notes: e.target.value })}
                placeholder="e.g. Check Workday candidate portal or follow up with recruiter"
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div className="col-span-2">
              <label className="text-xs font-medium">Application / Candidate Portal Link</label>
              <Input
                type="url"
                value={trackingForm.portal_url}
                onChange={(e) => setTrackingForm({ ...trackingForm, portal_url: e.target.value })}
                placeholder="https://company.wd1.myworkdayjobs.com/..."
                className="mt-1 h-9 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border/40">
          <Button variant="outline" onClick={() => setTrackingDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleSaveTracking}>Save Tracking Details</Button>
        </div>
      </Dialog>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Building, Calendar, Mail, FileText, CheckSquare, Edit, Trash2, Check, X } from "lucide-react";
import { DocumentManager } from "@/components/documents/DocumentManager";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";
import { LinkedContactsCard } from "@/components/shared/LinkedContactsCard";

export default function ApplicationDetailPage() {
  const params = useParams();
  const router = useRouter();
  const oppId = params.id as Id<"opportunities">;
  
  const appDetails = useQuery(api.opportunities.getWithAppDetails, { id: oppId });
  const updateOpp = useMutation(api.opportunities.update);
  const updateOrg = useMutation(api.organizations.update);
  const calculateScore = useAction(api.ai.scoreFit);
  const deleteOpp = useMutation(api.opportunities.remove);
  const acceptDraft = useMutation(api.opportunities.acceptDraft);
  const discardDraft = useMutation(api.opportunities.discardDraft);
  
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [isScoring, setIsScoring] = useState(false);

  const handleScoreFit = async () => {
    if (!appDetails?.opportunity) return;
    setIsScoring(true);
    try {
      await calculateScore({
        textToScore: appDetails.opportunity.jd_text,
        opportunityId: appDetails.opportunity._id,
      });
    } catch (e: any) {
      alert(e.message || "Failed to calculate score.");
    } finally {
      setIsScoring(false);
    }
  };

  const handleDelete = async () => {
    if (confirm("Are you sure you want to delete this opportunity and its associated application? This action cannot be undone.")) {
      await deleteOpp({ id: oppId });
      router.push('/8thsemapplications');
    }
  };

  const handleAccept = async () => {
    if (!appDetails?.opportunity) return;
    await acceptDraft({ id: appDetails.opportunity._id });
  };

  const handleDiscard = async () => {
    if (!appDetails?.opportunity) return;
    if (confirm("Are you sure you want to discard this draft?")) {
      await discardDraft({ id: appDetails.opportunity._id });
      router.push('/8thsemapplications');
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
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.push('/8thsemapplications')}>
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
                      value={
                        editForm.posted_date 
                          ? new Date(editForm.posted_date).toISOString().split('T')[0]
                          : opportunity?.posted_date 
                            ? new Date(opportunity.posted_date).toISOString().split('T')[0]
                            : ""
                      }
                      onChange={e => setEditForm({ ...editForm, posted_date: e.target.value ? new Date(e.target.value).getTime() : undefined })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Application Deadline</label>
                    <Input 
                      type="date" 
                      className="mt-1"
                      value={
                        editForm.application_deadline 
                          ? new Date(editForm.application_deadline).toISOString().split('T')[0]
                          : opportunity?.application_deadline 
                            ? new Date(opportunity.application_deadline).toISOString().split('T')[0]
                            : ""
                      }
                      onChange={e => setEditForm({ ...editForm, application_deadline: e.target.value ? new Date(e.target.value).getTime() : undefined })}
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
                {opportunity?.website && (
                  <div className="mt-2 text-sm">
                    <span className="text-muted-foreground font-medium">Link: </span>
                    <a href={opportunity.website} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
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
                  {organization?.website && (
                    <div className="col-span-2">
                      <span className="text-muted-foreground">Website:</span>{" "}
                      <a href={organization?.website} target="_blank" className="text-primary hover:underline">{organization?.website}</a>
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
                  {appDetails.checklist.map((item, i) => (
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
                  {appDetails.outreach_log.map((log, i) => (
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
                  {appDetails.lor_status.map((lor, i) => (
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
    </div>
  );
}

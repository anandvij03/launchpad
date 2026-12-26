"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceAction, useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "@/components/ui/dialog";
import { Users, Link as LinkIcon, Plus, Trash2, ExternalLink, Star } from "lucide-react";
import { cn, formatUserErrorMessage, toSafeExternalUrl } from "@/lib/utils";
import { getAiNotConfiguredCopy } from "@/components/shared/AiNotConfiguredNotice";
import { useFeedback } from "@/components/ui/feedback";

interface LinkedContactsCardProps {
  targetId: Id<"programs"> | Id<"opportunities">;
  targetType: "program" | "opportunity";
  organizationId: Id<"organizations">;
  contacts: any[]; // The persons array
  theme?: "academia" | "industry"; // For button coloring
  textToScore?: string; // JD text or program description for AI fit scoring
}

export function LinkedContactsCard({ targetId, targetType, organizationId, contacts, theme = "academia", textToScore }: LinkedContactsCardProps) {
  const { toast, confirm } = useFeedback();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [editingContactId, setEditingContactId] = useState<Id<"persons"> | null>(null);

  const [form, setForm] = useState<any>({
    name: "",
    role: "other",
    email: "",
    linkedin_url: "",
    profile_url: "",
    relationship_type: "cold",
    notes: "",
    research_areas: "", // comma separated
  });

  const allPersons = useWorkspaceQuery(api.persons.listWithOrg) || [];
  
  // Filter persons that belong to the same organization, but aren't already linked
  const availableToLink = allPersons.filter(p => 
    p.organization_id === organizationId && 
    !contacts.find(c => c._id === p._id)
  );

  const createPerson = useWorkspaceMutation(api.persons.create);
  const updatePerson = useWorkspaceMutation(api.persons.update);
  const linkToTarget = useWorkspaceMutation(api.persons.linkToTarget);
  const unlinkFromTarget = useWorkspaceMutation(api.persons.unlinkFromTarget);
  const toggleStar = useWorkspaceMutation(api.persons.toggleStar);
  const scoreFit = useWorkspaceAction(api.ai.scoreFit);
  const aiStatus = useWorkspaceQuery(api.aiSettings.getAiAccessStatus);

  const [isScoring, setIsScoring] = useState<Record<string, boolean>>({});

  const handleCreate = async () => {
    if (!form.name || !form.email) return;

    const researchAreas = form.research_areas
      ? form.research_areas.split(",").map((s: string) => s.trim()).filter(Boolean)
      : undefined;

    const args: any = {
      name: form.name,
      role: form.role,
      email: form.email,
      organization_id: organizationId,
      relationship_type: form.relationship_type,
      notes: form.notes || "",
    };
    if (form.linkedin_url) args.linkedin_url = form.linkedin_url;
    if (form.profile_url) args.profile_url = form.profile_url;
    
    if (targetType === "program") {
      args.linked_program_ids = [targetId];
    } else {
      args.linked_opportunity_ids = [targetId];
    }

    const newId = await createPerson(args);
    
    if (researchAreas && researchAreas.length > 0 && form.role === "professor_pi") {
      await updatePerson({ id: newId, research_areas: researchAreas });
    }

    setForm({
      name: "", role: "other", email: "", linkedin_url: "", profile_url: "", relationship_type: "cold", notes: "", research_areas: ""
    });
    setIsAddOpen(false);
  };

  const handleUpdate = async (id: Id<"persons">) => {
    const researchAreas = form.research_areas
      ? form.research_areas.split(",").map((s: string) => s.trim()).filter(Boolean)
      : undefined;

    await updatePerson({
      id,
      name: form.name,
      role: form.role,
      email: form.email,
      linkedin_url: form.linkedin_url || undefined,
      profile_url: form.profile_url || undefined,
      relationship_type: form.relationship_type,
      notes: form.notes,
      research_areas: researchAreas,
    });
    
    setEditingContactId(null);
  };

  const startEditing = (contact: any) => {
    setForm({
      name: contact.name,
      role: contact.role,
      email: contact.email,
      linkedin_url: contact.linkedin_url || "",
      profile_url: contact.profile_url || "",
      relationship_type: contact.relationship_type,
      notes: contact.notes || "",
      research_areas: contact.research_areas ? contact.research_areas.join(", ") : "",
    });
    setEditingContactId(contact._id);
  };

  const handleLink = async (personId: Id<"persons">) => {
    await linkToTarget({ id: personId, targetId, targetType });
    setIsLinkOpen(false);
  };

  const handleUnlink = async (personId: Id<"persons">) => {
    if (await confirm({ title: "Unlink this contact from this record?", confirmLabel: "Unlink", destructive: true })) {
      await unlinkFromTarget({ id: personId, targetId, targetType });
    }
  };

  const handleScore = async (personId: Id<"persons">) => {
    if (aiStatus && !aiStatus.ai_configured) {
      toast.info(getAiNotConfiguredCopy(aiStatus, "fit scoring").description);
      return;
    }
    if (!textToScore) {
      toast.info("No text available to score fit against (missing JD or program description).");
      return;
    }
    
    setIsScoring(prev => ({ ...prev, [personId]: true }));
    try {
      await scoreFit({
        textToScore,
        personId,
      });
    } catch (e: any) {
      toast.error(formatUserErrorMessage(e, "Failed to calculate fit score."));
    } finally {
      setIsScoring(prev => ({ ...prev, [personId]: false }));
    }
  };

  const themeClass = theme === "academia" ? "bg-academia" : "bg-industry";
  const hoverClass = theme === "academia" ? "hover:bg-academia/90" : "hover:bg-industry/90";

  return (
    <section className="bg-card border border-border/50 rounded-xl p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Users className={cn("h-5 w-5", theme === "academia" ? "text-academia" : "text-industry")} />
          Key Researchers & Contacts
        </h2>
        
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsLinkOpen(true)}>
            <LinkIcon className="w-4 h-4 mr-2" />
            Link Existing
          </Button>
          <Dialog open={isLinkOpen} onClose={() => setIsLinkOpen(false)} title="Link Existing Contact">
            <div className="space-y-4 pt-2">
              {availableToLink.length === 0 ? (
                <p className="text-sm text-muted-foreground">No available contacts found for this organization.</p>
              ) : (
                <div className="space-y-2">
                  {availableToLink.map(p => (
                    <div key={p._id} className="flex items-center justify-between p-3 border rounded-md">
                      <div>
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground capitalize">{p.role.replace("_", " ")}</p>
                      </div>
                      <Button size="sm" onClick={() => handleLink(p._id)}>Link</Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Dialog>

          <Button size="sm" className={cn("text-white", themeClass, hoverClass)} onClick={() => {
            setForm({ name: "", role: "other", email: "", linkedin_url: "", profile_url: "", relationship_type: "cold", notes: "", research_areas: "" });
            setIsAddOpen(true);
          }}>
            <Plus className="w-4 h-4 mr-2" />
            Add New
          </Button>
          <Dialog open={isAddOpen} onClose={() => setIsAddOpen(false)} title="Add New Contact" className="max-w-md">
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">Name</label>
                <Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Dr. Jane Smith" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Role</label>
                  <select 
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors"
                    value={form.role} 
                    onChange={e => setForm({...form, role: e.target.value})}
                  >
                    <option value="recruiter">Recruiter</option>
                    <option value="professor_pi">Professor/PI</option>
                    <option value="alumnus">Alumnus</option>
                    <option value="hr_contact">HR Contact</option>
                    <option value="recommender">Recommender</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Relationship</label>
                  <select 
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors"
                    value={form.relationship_type} 
                    onChange={e => setForm({...form, relationship_type: e.target.value})}
                  >
                    <option value="cold">Cold</option>
                    <option value="warm_intro">Warm Intro</option>
                    <option value="met_in_person">Met in Person</option>
                    <option value="existing_mentor">Existing Mentor</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Email</label>
                <Input value={form.email} onChange={e => setForm({...form, email: e.target.value})} placeholder="jane@example.com" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">LinkedIn URL (Optional)</label>
                <Input value={form.linkedin_url} onChange={e => setForm({...form, linkedin_url: e.target.value})} placeholder="https://linkedin.com/in/..." />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Profile URL (Optional)</label>
                <Input value={form.profile_url} onChange={e => setForm({...form, profile_url: e.target.value})} placeholder="https://..." />
              </div>
              
              {form.role === "professor_pi" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Research Areas (comma separated)</label>
                  <Input value={form.research_areas} onChange={e => setForm({...form, research_areas: e.target.value})} placeholder="Machine Learning, NLP" />
                </div>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium">Notes</label>
                <Textarea value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} placeholder="Met at NeurIPS 2023..." className="h-20" />
              </div>
              <Button className={cn("w-full text-white", themeClass, hoverClass)} onClick={handleCreate}>Save Contact</Button>
            </div>
          </Dialog>
        </div>
      </div>
      
      {contacts.length === 0 ? (
        <div className="text-sm text-muted-foreground bg-muted/30 p-4 rounded-md border border-border/50 text-center">
          No contacts linked yet. Add a contact to evaluate fit and track outreach.
        </div>
      ) : (
        <div className="space-y-4">
          {contacts.map(contact => (
            <div key={contact._id} className="p-4 border border-border/50 rounded-md bg-secondary/10">
              {editingContactId === contact._id ? (
                // Edit Mode
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Name</label>
                      <Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="h-8 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Email</label>
                      <Input value={form.email} onChange={e => setForm({...form, email: e.target.value})} className="h-8 text-sm" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Role</label>
                      <select 
                        className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors"
                        value={form.role} 
                        onChange={e => setForm({...form, role: e.target.value})}
                      >
                        <option value="recruiter">Recruiter</option>
                        <option value="professor_pi">Professor/PI</option>
                        <option value="alumnus">Alumnus</option>
                        <option value="hr_contact">HR Contact</option>
                        <option value="recommender">Recommender</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Relationship</label>
                      <select 
                        className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors"
                        value={form.relationship_type} 
                        onChange={e => setForm({...form, relationship_type: e.target.value})}
                      >
                        <option value="cold">Cold</option>
                        <option value="warm_intro">Warm Intro</option>
                        <option value="met_in_person">Met in Person</option>
                        <option value="existing_mentor">Existing Mentor</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">LinkedIn URL</label>
                      <Input value={form.linkedin_url} onChange={e => setForm({...form, linkedin_url: e.target.value})} className="h-8 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Profile URL</label>
                      <Input value={form.profile_url} onChange={e => setForm({...form, profile_url: e.target.value})} className="h-8 text-sm" />
                    </div>
                  </div>
                  
                  {form.role === "professor_pi" && (
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Research Areas (comma separated)</label>
                      <Input value={form.research_areas} onChange={e => setForm({...form, research_areas: e.target.value})} className="h-8 text-sm" />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-medium">Notes</label>
                    <Textarea value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} className="h-16 text-sm" />
                  </div>
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" size="sm" onClick={() => setEditingContactId(null)}>Cancel</Button>
                    <Button size="sm" onClick={() => handleUpdate(contact._id)}>Save</Button>
                  </div>
                </div>
              ) : (
                // View Mode
                <div className="flex flex-col md:flex-row justify-between items-start gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-lg">{contact.name}</h3>
                      <button
                        onClick={() => toggleStar({ id: contact._id })}
                        className={cn("transition-colors p-0.5", contact.is_starred ? "text-yellow-500" : "text-muted-foreground hover:text-yellow-500")}
                        title={contact.is_starred ? "Unstar" : "Star"}
                      >
                        <Star className="h-4 w-4" fill={contact.is_starred ? "currentColor" : "none"} />
                      </button>
                      {toSafeExternalUrl(contact.linkedin_url) && (
                        <a href={toSafeExternalUrl(contact.linkedin_url)} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline text-xs">
                          LinkedIn
                        </a>
                      )}
                      {toSafeExternalUrl(contact.profile_url) && (
                        <a 
                          href={toSafeExternalUrl(contact.profile_url)} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="inline-flex items-center justify-center whitespace-nowrap rounded text-xs font-medium transition-colors bg-green-500/15 text-green-700 hover:bg-green-500/25 dark:text-green-400 dark:hover:bg-green-500/30 px-2 py-0.5" 
                          title="Profile Website"
                        >
                          <ExternalLink className="h-3 w-3 mr-1" />
                          Website
                        </a>
                      )}
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-muted-foreground">
                      <span className="capitalize font-medium text-foreground">{contact.role.replace("_", " ")}</span>
                      <span>{contact.email}</span>
                      <span className="capitalize border border-border/50 px-1.5 rounded-sm text-xs">{contact.relationship_type.replace(/_/g, " ")}</span>
                    </div>

                    {contact.research_areas && contact.research_areas.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-3">
                        {contact.research_areas.map((ra: string, idx: number) => (
                          <span key={idx} className="bg-secondary text-[10px] px-2 py-0.5 rounded-full text-secondary-foreground border border-border/50">
                            {ra}
                          </span>
                        ))}
                      </div>
                    )}
                    
                    {contact.notes && (
                      <div className="mt-3 text-sm bg-background/50 p-2 rounded border border-border/30 whitespace-pre-wrap">
                        {contact.notes}
                      </div>
                    )}
                    
                    {/* Fit Score Display */}
                    <div className="mt-4 flex flex-col gap-1 border-t border-border/30 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">AI Fit Evaluation</span>
                        {contact.fit_score !== undefined ? (
                          <span className={cn(
                            "px-2 py-0.5 rounded-full text-xs font-bold",
                            contact.fit_score >= 80 ? 'bg-green-100 text-green-800' : contact.fit_score >= 50 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'
                          )}>
                            Score: {contact.fit_score}/100
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground italic">Not evaluated</span>
                        )}
                      </div>
                      
                      {contact.fit_rationale && (
                        <p className="text-sm italic border-l-2 pl-2 border-primary/50 mt-1">
                          "{contact.fit_rationale}"
                        </p>
                      )}
                      <p className="text-[11px] text-muted-foreground/80 mt-1">
                        AI evaluations are advisory sorting aids processed via OpenRouter.
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex md:flex-col gap-2 shrink-0">
                    <Button 
                      variant="secondary" 
                      size="sm" 
                      onClick={() => handleScore(contact._id)}
                      disabled={isScoring[contact._id] || !textToScore}
                      title={!textToScore ? "No text available to score against" : "Evaluate fit using AI"}
                    >
                      {isScoring[contact._id] ? "Scoring..." : "Calculate Fit"}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => startEditing(contact)}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-600 hover:bg-red-500/10" onClick={() => handleUnlink(contact._id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

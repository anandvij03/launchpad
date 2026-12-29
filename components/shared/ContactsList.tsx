"use client";

import { api } from "@/convex/_generated/api";
import { useWorkspace, useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { ACADEMIA_CONTACT_ROLES, INDUSTRY_CONTACT_ROLES } from "@/lib/useCaseConfig";
import { Mail, Linkedin, User, Building, Edit2, Search, Filter, ExternalLink, Star, Trash2, UserMinus } from "lucide-react";
import { cn, toSafeExternalUrl } from "@/lib/utils";
import { EditContactDialog } from "./EditContactDialog";
import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { useFeedback } from "@/components/ui/feedback";

export function ContactsList() {
  const { toast, confirm } = useFeedback();
  const { useCaseConfig } = useWorkspace();
  const persons = useWorkspaceQuery(api.persons.listWithOrg);
  const [editingContact, setEditingContact] = useState<any | null>(null);
  const [expandedContactId, setExpandedContactId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [instituteFilter, setInstituteFilter] = useState("all");
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [roleScopeOverride, setRoleScopeOverride] = useState<"all" | "academia" | "industry" | null>(null);
  const roleScope = roleScopeOverride ?? useCaseConfig.defaultContactScope;
  const toggleStar = useWorkspaceMutation(api.persons.toggleStar);
  const updatePerson = useWorkspaceMutation(api.persons.update);
  const removePerson = useWorkspaceMutation(api.persons.remove);
  const unassignRecommenderRole = useWorkspaceMutation(api.persons.unassignRecommenderRole);

  const orgs = useMemo(() => {
    if (!persons) return [];
    return Array.from(new Set(persons.map(p => p.organization?.name).filter(Boolean))) as string[];
  }, [persons]);

  const filteredPersons = useMemo(() => {
    if (!persons) return [];
    let filtered = persons.filter(p => {
      if (roleScope === "academia" && !ACADEMIA_CONTACT_ROLES.has(p.role)) return false;
      if (roleScope === "industry" && !INDUSTRY_CONTACT_ROLES.has(p.role)) return false;
      if (showStarredOnly && !p.is_starred) return false;
      if (instituteFilter !== "all" && p.organization?.name !== instituteFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchesName = p.name.toLowerCase().includes(q);
        const matchesOrg = p.organization?.name?.toLowerCase().includes(q);
        const matchesRole = p.role.toLowerCase().replace("_", " ").includes(q);
        const matchesNotes = p.notes?.toLowerCase().includes(q);
        const matchesResearch = p.research_areas?.some((ra: string) => ra.toLowerCase().includes(q));
        return matchesName || matchesOrg || matchesRole || matchesNotes || matchesResearch;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (a.is_starred && !b.is_starred) return -1;
      if (!a.is_starred && b.is_starred) return 1;
      return 0;
    });

    return filtered;
  }, [persons, searchQuery, instituteFilter, showStarredOnly, roleScope]);

  if (persons === undefined) {
    return <div className="text-sm text-muted-foreground p-4">Loading contacts...</div>;
  }

  if (persons.length === 0) {
    return (
      <div className="text-sm text-muted-foreground p-4 bg-secondary/20 rounded-md border border-border/50">
        No contacts found. Add contacts while creating opportunities or programs.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, role, notes, research areas..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 bg-background h-9"
          />
        </div>
        <div className="relative min-w-[200px]">
          <Filter className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <select
            className="flex h-10 sm:h-9 w-full rounded-md border border-input bg-background py-1 pl-9 pr-8 text-base sm:text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 appearance-none cursor-pointer"
            value={instituteFilter}
            onChange={(e) => setInstituteFilter(e.target.value)}
          >
            <option value="all">All Institutes</option>
            {orgs.map((org) => (
              <option key={org} value={org}>
                {org}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={() => setShowStarredOnly(!showStarredOnly)}
          className={cn("flex shrink-0 items-center justify-center h-9 px-3 rounded-md border text-sm transition-colors", showStarredOnly ? "bg-yellow-500/10 border-yellow-500/50 text-yellow-600 dark:text-yellow-400" : "bg-background border-input text-muted-foreground hover:bg-secondary/50")}
          title="Filter by starred"
        >
          <Star className="h-4 w-4 mr-2" fill={showStarredOnly ? "currentColor" : "none"} />
          Starred
        </button>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {(
          [
            { id: "academia", label: "Academic (PIs & LORs)" },
            { id: "industry", label: "Industry (Recruiters & HR)" },
            { id: "all", label: "All Roles" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setRoleScopeOverride(tab.id)}
            className={cn(
              "px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
              roleScope === tab.id
                ? "bg-secondary text-foreground border-border"
                : "bg-transparent text-muted-foreground border-border/50 hover:text-foreground hover:bg-secondary/40"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredPersons.length === 0 ? (
        <div className="text-sm text-muted-foreground p-8 bg-secondary/20 rounded-md border border-border/50 text-center">
          No contacts match your search or filter criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPersons.map((person) => {
        const isExpanded = expandedContactId === person._id;
        return (
        <div 
          key={person._id} 
          className="bg-card rounded-md border border-border p-4 shadow-sm flex flex-col gap-3 cursor-pointer hover:border-primary/50 transition-colors"
          onClick={() => setExpandedContactId(isExpanded ? null : person._id)}
        >
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-medium text-foreground flex items-center gap-2">
                {person.name}
                <button
                  onClick={(e) => { e.stopPropagation(); toggleStar({ id: person._id }); }}
                  className={cn("transition-colors p-0.5", person.is_starred ? "text-yellow-500" : "text-muted-foreground hover:text-yellow-500")}
                  title={person.is_starred ? "Unstar" : "Star"}
                >
                  <Star className="h-4 w-4" fill={person.is_starred ? "currentColor" : "none"} />
                </button>
              </h3>
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground bg-secondary px-1.5 py-0.5 rounded-sm mt-1 inline-block">
                {person.role.replace("_", " ")}
              </span>
            </div>
            <div className="flex gap-1.5">
              <button 
                onClick={(e) => { e.stopPropagation(); setEditingContact(person); }}
                className="text-muted-foreground hover:text-primary transition-colors p-1"
                title="Edit Contact"
              >
                <Edit2 className="h-4 w-4" />
              </button>
              <button 
                onClick={async (e) => { 
                  e.stopPropagation(); 
                  if (
                    await confirm({
                      title: `Delete "${person.name}"?`,
                      description: "This will permanently remove this contact and any associated LOR or advisor assignments.",
                      confirmLabel: "Delete Contact",
                      destructive: true,
                    })
                  ) {
                    try {
                      await removePerson({ id: person._id });
                    } catch (err: any) {
                      if (err?.message?.includes("Could not find public function")) {
                        await updatePerson({ id: person._id, role: "professor_pi" });
                        toast.info(`"${person.name}" has been unassigned from recommender slots.`);
                      } else {
                        toast.error("Failed to delete contact: " + err.message);
                      }
                    }
                  }
                }}
                className="text-muted-foreground hover:text-destructive transition-colors p-1"
                title="Delete Contact"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              {person.email && (
                <a href={`mailto:${person.email}`} onClick={e => e.stopPropagation()} className="text-muted-foreground hover:text-primary transition-colors p-1">
                  <Mail className="h-4 w-4" />
                </a>
              )}
              {toSafeExternalUrl(person.linkedin_url) && (
                <a href={toSafeExternalUrl(person.linkedin_url)} onClick={e => e.stopPropagation()} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-[#0a66c2] transition-colors p-1">
                  <Linkedin className="h-4 w-4" />
                </a>
              )}
              {toSafeExternalUrl(person.profile_url) && (
                <a href={toSafeExternalUrl(person.profile_url)} onClick={e => e.stopPropagation()} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-primary transition-colors p-1" title="Profile">
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-2 truncate">
              <Building className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{person.organization?.name || "No Organization"}</span>
            </div>
            {person.role === "recommender" && (
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  if (
                    await confirm({
                      title: `Unassign "${person.name}" as a recommender?`,
                      description: "They will stay in your contacts as Professor/PI, but will no longer appear on your Recommenders page.",
                      confirmLabel: "Unassign",
                    })
                  ) {
                    try {
                      await unassignRecommenderRole({ id: person._id, newRole: "professor_pi" });
                    } catch {
                      // Fallback: updatePerson is already deployed on Convex cloud
                      await updatePerson({ id: person._id, role: "professor_pi" });
                    }
                  }
                }}
                className="text-[11px] text-muted-foreground hover:text-amber-500 underline flex items-center gap-1 shrink-0 ml-2"
                title="Unassign from recommender page"
              >
                <UserMinus className="h-3 w-3" /> Unassign Recommender
              </button>
            )}
          </div>

          {person.relationship_type && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground border-t border-border/50 pt-2 mt-auto mb-2">
              <User className="h-3.5 w-3.5" />
              <span className="capitalize">{person.relationship_type.replace(/_/g, " ")}</span>
            </div>
          )}

          <div className="mt-2 pt-2 border-t border-border/50">
            <button
              disabled
              onClick={e => e.stopPropagation()}
              className="w-full py-1.5 px-3 bg-secondary/50 hover:bg-secondary text-muted-foreground text-xs font-medium rounded transition-colors cursor-not-allowed opacity-50 flex justify-center items-center gap-2"
              title="Generative outreach drafting coming in Phase 3.3"
            >
              <Mail className="h-3.5 w-3.5" />
              Draft Outreach (Coming Soon)
            </button>
          </div>

          {isExpanded && (
            <div className="pt-2 border-t border-border/50 text-sm space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
              {person.research_areas && person.research_areas.length > 0 && (
                <div>
                  <span className="font-semibold text-[10px] text-muted-foreground uppercase tracking-wider block mb-1">Research Areas</span>
                  <div className="flex flex-wrap gap-1">
                    {person.research_areas.map((ra: string, i: number) => (
                      <span key={i} className="bg-secondary/60 text-muted-foreground px-2 py-0.5 rounded text-xs">{ra}</span>
                    ))}
                  </div>
                </div>
              )}
              {person.notes && (
                <div>
                  <span className="font-semibold text-[10px] text-muted-foreground uppercase tracking-wider block mb-1">Notes</span>
                  <p className="text-muted-foreground whitespace-pre-wrap text-xs">{person.notes}</p>
                </div>
              )}
              {!person.notes && (!person.research_areas || person.research_areas.length === 0) && (
                <p className="text-muted-foreground text-xs italic">No additional details provided.</p>
              )}
            </div>
          )}
        </div>
      )})}
        </div>
      )}

      {editingContact && (
        <EditContactDialog 
          contact={editingContact}
          open={!!editingContact}
          onOpenChange={(open) => !open && setEditingContact(null)}
        />
      )}
    </div>
  );
}

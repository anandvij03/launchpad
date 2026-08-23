"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Users, Mail, Building, Plus, Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AddContactDialog } from "@/components/shared/AddContactDialog";
import { EditContactDialog } from "@/components/shared/EditContactDialog";

export default function RecommendersPage() {
  const persons = useQuery(api.persons.listWithOrg);
  const gradApps = useQuery(api.gradApplications.getPipeline);
  const updateApp = useMutation(api.gradApplications.update);

  const [editingRecommender, setEditingRecommender] = useState<any>(null);

  if (persons === undefined || gradApps === undefined) {
    return <div className="p-8 text-center animate-pulse">Loading recommenders...</div>;
  }

  const recommenders = persons.filter((p) => p.role === "recommender");

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/academia" className="text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
          </div>
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Users className="h-4 w-4 text-academia" /> Recommender Management
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/contacts">
            <Button variant="outline" size="sm">Contacts Graph</Button>
          </Link>
          <AddContactDialog defaultRole="recommender">
            <Button size="sm" className="bg-academia text-white hover:bg-academia/90">
              <Plus className="h-4 w-4 mr-2" /> Add Recommender
            </Button>
          </AddContactDialog>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        {recommenders.length === 0 ? (
          <div className="text-center p-12 border border-border/50 border-dashed rounded-xl bg-card">
            <Users className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
            <h3 className="text-lg font-medium">No recommenders found</h3>
            <p className="text-sm text-muted-foreground mt-1 mb-4">You haven't marked any contacts as recommenders yet.</p>
            <AddContactDialog defaultRole="recommender">
              <Button className="bg-academia text-white hover:bg-academia/90">Add Recommender</Button>
            </AddContactDialog>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {recommenders.map((recommender) => {
              // Find all applications where this recommender is part of the lor_status array
              const assignedApps = gradApps.filter(app => 
                app.lor_status?.some((lor: any) => lor.recommender_id === recommender._id)
              );

              return (
                <div key={recommender._id} className="bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm">
                  <div className="p-5 border-b border-border/50 bg-secondary/5">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-semibold">{recommender.name}</h3>
                          <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground" onClick={() => setEditingRecommender(recommender)}>
                            <Pencil className="h-3 w-3" />
                          </Button>
                        </div>
                        <p className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                          <Building className="h-3.5 w-3.5" /> 
                          {recommender.organization?.name || "No Organization"}
                        </p>
                        <p className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                          <Mail className="h-3.5 w-3.5" /> 
                          <a href={`mailto:${recommender.email}`} className="text-academia hover:underline">{recommender.email}</a>
                        </p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium border capitalize
                        ${recommender.relationship_type === "existing_mentor" ? "bg-green-500/10 text-green-500 border-green-500/20" : 
                          recommender.relationship_type === "cold" ? "bg-red-500/10 text-red-500 border-red-500/20" : 
                          "bg-blue-500/10 text-blue-500 border-blue-500/20"}`}
                      >
                        {recommender.relationship_type.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                  
                  <div className="p-5">
                    <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex justify-between items-center">
                      Assigned Letters ({assignedApps.length})
                    </h4>
                    
                    {assignedApps.length === 0 ? (
                      <p className="text-sm text-muted-foreground italic bg-secondary/10 p-3 rounded-md border border-border/50">
                        Not assigned to any program applications yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {assignedApps.map((app) => {
                          const lor = app.lor_status?.find((l: any) => l.recommender_id === recommender._id);
                          if (!lor) return null;
                          
                          const handleStatusChange = async (newStatus: any) => {
                            const newLorStatus = app.lor_status?.map((l: any) => 
                              l.recommender_id === recommender._id ? { ...l, status: newStatus } : l
                            );
                            await updateApp({ id: app._id, lor_status: newLorStatus });
                          };

                          return (
                            <div key={app._id} className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-3 bg-secondary/10 rounded-md border border-border/50">
                              <div>
                                <div className="font-medium text-sm">
                                  {app.program?.university}
                                </div>
                                <div className="text-xs text-muted-foreground truncate w-48 sm:w-64 xl:w-auto">
                                  {app.program?.program_name || app.program?.department}
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <select 
                                  value={lor.status}
                                  onChange={(e) => handleStatusChange(e.target.value)}
                                  className={`text-xs h-7 rounded border px-2 pr-6 appearance-none font-medium focus:ring-1 focus:ring-academia outline-none
                                    ${lor.status === "submitted" ? "bg-green-500/10 text-green-500 border-green-500/30" :
                                      lor.status === "in_progress" ? "bg-yellow-500/10 text-yellow-500 border-yellow-500/30" :
                                      lor.status === "requested" ? "bg-blue-500/10 text-blue-500 border-blue-500/30" :
                                      "bg-secondary text-muted-foreground border-border/50"
                                    }`}
                                >
                                  <option value="not_requested">Not Requested</option>
                                  <option value="requested">Requested</option>
                                  <option value="in_progress">In Progress</option>
                                  <option value="submitted">Submitted</option>
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        
        {editingRecommender && (
          <EditContactDialog
            contact={editingRecommender}
            open={!!editingRecommender}
            onOpenChange={(open) => !open && setEditingRecommender(null)}
          />
        )}
      </main>
    </div>
  );
}

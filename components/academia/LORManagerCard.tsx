"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Users, Mail, Plus } from "lucide-react";

export function LORManagerCard() {
  const persons = useWorkspaceQuery(api.persons.listWithOrg);
  const createPerson = useWorkspaceMutation(api.persons.create);
  const [newRecommenderName, setNewRecommenderName] = useState("");
  const [newRecommenderEmail, setNewRecommenderEmail] = useState("");
  
  // Actually, we need to pick a default org. In a real app we might have a generic "None" org, 
  // but for simplicity let's just pick the first org or require one. 
  // Let's assume there is at least one org or handle gracefully.
  const orgs = useWorkspaceQuery(api.organizations.list);

  if (persons === undefined || orgs === undefined) {
    return <div className="animate-pulse h-[300px] bg-secondary/10 rounded-xl" />;
  }

  const recommenders = persons.filter(p => p.role === "recommender");

  const handleAdd = async () => {
    if (!newRecommenderName || !newRecommenderEmail) return;
    const defaultOrg = orgs[0]?._id;
    if (!defaultOrg) return; // Fallback in real usage: create an org

    await createPerson({
      name: newRecommenderName,
      email: newRecommenderEmail,
      role: "recommender",
      organization_id: defaultOrg,
      relationship_type: "cold",
      notes: "Added from Requirements Hub",
    });
    setNewRecommenderName("");
    setNewRecommenderEmail("");
  };

  return (
    <Card className="bg-card border-border/50 shadow-sm flex flex-col h-full">
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="text-lg flex items-center gap-2">
          <Users className="h-5 w-5 text-academia" />
          Recommendation Letters (LORs)
        </CardTitle>
        <CardDescription>Manage your pool of recommenders</CardDescription>
      </CardHeader>
      
      <CardContent className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        {recommenders.length === 0 ? (
          <p className="text-sm text-muted-foreground italic text-center py-4">No recommenders added yet.</p>
        ) : (
          <div className="space-y-3">
            {recommenders.map(rec => (
              <div key={rec._id} className="p-3 bg-secondary/10 border border-border/50 rounded-md">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-medium text-sm">{rec.name}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Mail className="h-3 w-3" /> {rec.email}
                    </p>
                  </div>
                  {/* Status pills or counts could go here later if we aggregate gradApps */}
                  <div className="bg-academia/10 text-academia px-2 py-0.5 rounded text-xs font-medium">
                    Available
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-auto pt-4 border-t border-border/50">
          <p className="text-xs font-medium mb-2 text-muted-foreground">Add New Recommender</p>
          <div className="flex flex-col gap-2">
            <Input 
              placeholder="Full Name" 
              value={newRecommenderName}
              onChange={e => setNewRecommenderName(e.target.value)}
              className="h-8 text-sm"
            />
            <div className="flex gap-2">
              <Input 
                placeholder="Email Address" 
                value={newRecommenderEmail}
                onChange={e => setNewRecommenderEmail(e.target.value)}
                className="h-8 text-sm flex-1"
              />
              <Button size="sm" className="h-8 bg-academia hover:bg-academia/90 text-white" onClick={handleAdd}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

"use client";

import { useMemo, useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatUserErrorMessage } from "@/lib/utils";
import { Users, Mail, Plus } from "lucide-react";

export function LORManagerCard() {
  const persons = useWorkspaceQuery(api.persons.listWithOrg);
  const orgs = useWorkspaceQuery(api.organizations.list);
  const pipeline = useWorkspaceQuery(api.gradApplications.getPipeline);
  const createPerson = useWorkspaceMutation(api.persons.create);
  const [newRecommenderName, setNewRecommenderName] = useState("");
  const [newRecommenderEmail, setNewRecommenderEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const assignmentCountByRec = useMemo(() => {
    const counts = new Map<string, number>();
    if (!pipeline) return counts;
    for (const app of pipeline) {
      if (app.program.status === "dropped") continue;
      for (const lor of app.lor_status || []) {
        const key = String(lor.recommender_id);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return counts;
  }, [pipeline]);

  if (persons === undefined || orgs === undefined) {
    return <div className="animate-pulse h-[300px] bg-secondary/10 rounded-xl" />;
  }

  const recommenders = persons.filter((p) => p.role === "recommender");
  const defaultOrg = orgs[0]?._id;

  const handleAdd = async () => {
    setError(null);
    const name = newRecommenderName.trim();
    const email = newRecommenderEmail.trim();
    if (!name || !email) {
      setError("Enter both a name and email address.");
      return;
    }
    if (!defaultOrg) {
      setError("Add at least one organization or program first before adding recommenders here.");
      return;
    }

    setIsAdding(true);
    try {
      await createPerson({
        name,
        email,
        role: "recommender",
        organization_id: defaultOrg,
        relationship_type: "cold",
        notes: "Added from Requirements Hub",
      });
      setNewRecommenderName("");
      setNewRecommenderEmail("");
    } catch (err) {
      setError(formatUserErrorMessage(err));
    } finally {
      setIsAdding(false);
    }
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
            {recommenders.map((rec) => {
              const assignedCount = assignmentCountByRec.get(String(rec._id)) || 0;
              return (
                <div key={rec._id} className="p-3 bg-secondary/10 border border-border/50 rounded-md">
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{rec.name}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                        <Mail className="h-3 w-3 shrink-0" /> {rec.email}
                      </p>
                    </div>
                    <div className="bg-academia/10 text-academia px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap shrink-0">
                      {assignedCount === 0
                        ? "Unassigned"
                        : `${assignedCount} ${assignedCount === 1 ? "program" : "programs"}`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-auto pt-4 border-t border-border/50">
          <p className="text-xs font-medium mb-2 text-muted-foreground">Add New Recommender</p>
          <div className="flex flex-col gap-2">
            <Input
              placeholder="Full Name"
              value={newRecommenderName}
              onChange={(e) => setNewRecommenderName(e.target.value)}
              disabled={isAdding || !defaultOrg}
              className="h-8 text-sm"
            />
            <div className="flex gap-2">
              <Input
                placeholder="Email Address"
                value={newRecommenderEmail}
                onChange={(e) => setNewRecommenderEmail(e.target.value)}
                disabled={isAdding || !defaultOrg}
                className="h-8 text-sm flex-1"
              />
              <Button
                size="sm"
                className="h-8 bg-academia hover:bg-academia/90 text-white"
                disabled={isAdding || !defaultOrg}
                onClick={handleAdd}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {!defaultOrg && (
              <p className="text-[11px] text-muted-foreground">
                Add a program or organization first to link new recommenders.
              </p>
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

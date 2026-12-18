"use client";

import { useState, useMemo } from "react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Users, Mail, Plus, X, ExternalLink, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { cn, formatDate } from "@/lib/utils";

interface ProgramLORCardProps {
  programId: Id<"programs">;
  programDetails: any;
}

export function ProgramLORCard({ programId, programDetails }: ProgramLORCardProps) {
  const persons = useWorkspaceQuery(api.persons.listWithOrg);
  const gradApp = useWorkspaceQuery(api.gradApplications.getByProgram, { program_id: programId });

  const assignRecommender = useWorkspaceMutation(api.gradApplications.assignRecommender);
  const unassignRecommender = useWorkspaceMutation(api.gradApplications.unassignRecommender);
  const updateLorStatus = useWorkspaceMutation(api.gradApplications.updateLorStatus);

  const [selectedRecommenderId, setSelectedRecommenderId] = useState<string>("");
  const [isAssigning, setIsAssigning] = useState<boolean>(false);

  const recommenders = useMemo(() => {
    if (!persons) return [];
    return persons.filter((p) => p.role === "recommender");
  }, [persons]);

  const assignedLors = useMemo(() => gradApp?.lor_status || [], [gradApp?.lor_status]);
  const hasRequirements = programDetails?.requirements && typeof programDetails.requirements.lor_count === "number";
  const requiredCount = hasRequirements ? programDetails.requirements.lor_count : null;
  const isZeroRequired = requiredCount === 0;
  const assignedCount = assignedLors.length;
  const submittedCount = assignedLors.filter((l: any) => l.status === "submitted").length;

  // Recommenders not yet assigned to this program
  const availableRecommenders = useMemo(() => {
    const assignedIds = new Set(assignedLors.map((l: any) => l.recommender_id));
    return recommenders.filter((rec) => !assignedIds.has(rec._id));
  }, [recommenders, assignedLors]);

  const handleAssign = async () => {
    if (!selectedRecommenderId) return;
    setIsAssigning(true);
    try {
      await assignRecommender({
        program_id: programId,
        recommender_id: selectedRecommenderId as Id<"persons">,
      });
      setSelectedRecommenderId("");
    } finally {
      setIsAssigning(false);
    }
  };

  const isRequirementMet = isZeroRequired || (requiredCount !== null && requiredCount > 0 && assignedCount >= requiredCount);

  return (
    <section className="bg-card border border-border/50 rounded-xl p-6 relative">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Users className="h-5 w-5 text-academia" />
            Letters of Recommendation (LORs)
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isZeroRequired
              ? "This program requires 0 recommendation letters. You can still assign optional recommenders below."
              : "Assign recommenders and track submission status for this program"}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span
            className={cn(
              "px-2.5 py-1 rounded-full text-xs font-semibold border",
              isRequirementMet
                ? "bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/30"
                : assignedCount > 0
                ? "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/30"
                : "bg-secondary text-muted-foreground border-border/50"
            )}
          >
            {isZeroRequired
              ? assignedCount > 0
                ? `${assignedCount} Assigned (Optional - 0 required)`
                : "0 Required (None needed)"
              : `${assignedCount} / ${requiredCount ?? "?"} Letters Assigned`}
          </span>
          <Link href="/academia/recommenders">
            <Button variant="outline" size="sm" className="h-7 text-xs">
              Manage All <ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Assigned Recommenders List */}
      <div className="space-y-3 mb-4">
        {assignedLors.length === 0 ? (
          <div className={cn(
            "text-center py-6 text-sm rounded-lg border border-dashed",
            isZeroRequired 
              ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
              : "bg-secondary/10 border-border/50 text-muted-foreground"
          )}>
            {isZeroRequired ? (
              <>
                <p className="font-medium">No recommendation letters required for this program.</p>
                <p className="text-xs opacity-80 mt-1">If the institute accepts optional recommendations, you can still assign someone from your pool below.</p>
              </>
            ) : (
              <p>No recommenders assigned to this program yet.</p>
            )}
          </div>
        ) : (
          assignedLors.map((lor: any) => {
            const recommender = recommenders.find((r) => r._id === lor.recommender_id);
            if (!recommender) return null;

            return (
              <div
                key={lor.recommender_id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-background border border-border/50 rounded-lg hover:border-academia/30 transition-colors"
              >
                <div>
                  <div className="font-medium text-sm flex items-center gap-2">
                    {recommender.name}
                    <span className="text-xs text-muted-foreground">
                      ({recommender.organization?.name || "No Organization"})
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className="flex items-center gap-1">
                      <Mail className="h-3 w-3" />
                      <a href={`mailto:${recommender.email}`} className="text-academia hover:underline">
                        {recommender.email}
                      </a>
                    </span>
                    <span className="text-border">•</span>
                    {lor.added_to_portal_at ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        Added to portal ({formatDate(lor.added_to_portal_at)})
                      </span>
                    ) : (
                      <button
                        onClick={() => updateLorStatus({
                          program_id: programId,
                          recommender_id: recommender._id,
                          added_to_portal_at: Date.now(),
                        })}
                        className="text-amber-600 dark:text-amber-400 hover:underline"
                        title="Click to mark as added to university application portal today"
                      >
                        Pending portal invitation (Mark Added Today)
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <select
                    value={lor.status}
                    onChange={(e) =>
                      updateLorStatus({
                        program_id: programId,
                        recommender_id: recommender._id,
                        status: e.target.value as any,
                      })
                    }
                    className={`text-xs h-7 rounded border px-2 font-medium focus:ring-1 focus:ring-academia outline-none cursor-pointer
                      ${
                        lor.status === "submitted"
                          ? "bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/30"
                          : lor.status === "in_progress"
                          ? "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/30"
                          : lor.status === "requested"
                          ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                          : "bg-secondary text-muted-foreground border-border/50"
                      }`}
                  >
                    <option value="not_requested">Not Requested</option>
                    <option value="requested">Requested</option>
                    <option value="in_progress">In Progress</option>
                    <option value="submitted">Submitted</option>
                  </select>

                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                    onClick={() =>
                      unassignRecommender({
                        program_id: programId,
                        recommender_id: recommender._id,
                      })
                    }
                    title="Remove recommender from this program"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Assign Dropdown */}
      <div className="pt-3 border-t border-border/50 flex items-center gap-2">
        <select
          value={selectedRecommenderId}
          onChange={(e) => setSelectedRecommenderId(e.target.value)}
          className="flex-1 h-8 text-xs rounded-md border border-border/50 bg-background px-2 font-medium outline-none focus:ring-1 focus:ring-academia"
        >
          <option value="">-- Assign a recommender from pool --</option>
          {availableRecommenders.map((rec) => (
            <option key={rec._id} value={rec._id}>
              {rec.name} ({rec.organization?.name || "No Organization"})
            </option>
          ))}
        </select>
        <Button
          size="sm"
          onClick={handleAssign}
          disabled={!selectedRecommenderId || isAssigning}
          className="h-8 text-xs bg-academia text-white hover:bg-academia/90 shrink-0 flex items-center gap-1"
        >
          {isAssigning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Assign & Save
        </Button>
      </div>
    </section>
  );
}

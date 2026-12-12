"use client";

import { useState, useMemo } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Building, Calendar, ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Id } from "@/convex/_generated/dataModel";

type SortField = "opportunity" | "organization" | "deadline" | "preference";

function DraftSortIcon({
  field,
  sortField,
  sortDir,
}: {
  field: SortField;
  sortField: SortField;
  sortDir: "asc" | "desc";
}) {
  if (sortField !== field) return <ArrowUpDown className="ml-1 h-3 w-3 opacity-20" />;
  return sortDir === "asc" ? <ArrowUp className="ml-1 h-3 w-3" /> : <ArrowDown className="ml-1 h-3 w-3" />;
}

export function DraftQueue() {
  const router = useRouter();
  const drafts = useWorkspaceQuery(api.opportunities.listWithOrg, { status: "draft" });
  const updateOpportunity = useWorkspaceMutation(api.opportunities.update);

  const [sortField, setSortField] = useState<SortField>("preference");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [prefModalDraft, setPrefModalDraft] = useState<any>(null);
  const [tempPrefRank, setTempPrefRank] = useState("");

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const sortedDrafts = useMemo(() => {
    if (!drafts) return [];
    return [...drafts].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case "opportunity":
          comparison = a.title.localeCompare(b.title);
          break;
        case "organization":
          comparison = (a.organization?.name || "").localeCompare(b.organization?.name || "");
          break;
        case "deadline":
          comparison = (a.application_deadline || Infinity) - (b.application_deadline || Infinity);
          break;
        case "preference":
          comparison = (a.preference_rank || Infinity) - (b.preference_rank || Infinity);
          break;
      }
      return sortDir === "asc" ? comparison : -comparison;
    });
  }, [drafts, sortField, sortDir]);

  if (drafts === undefined) {
    return <div className="text-sm text-muted-foreground p-4">Loading drafts...</div>;
  }

  if (drafts.length === 0) {
    return (
      <div className="text-sm text-muted-foreground p-4 bg-secondary/20 rounded-md border border-border/50">
        Draft queue is empty. Paste a JD or add an opportunity to get started.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-md border border-border/50">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50 select-none">
            <tr>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors" onClick={() => handleSort("opportunity")}>
                <div className="flex items-center">Opportunity <DraftSortIcon field="opportunity" sortField={sortField} sortDir={sortDir} /></div>
              </th>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors" onClick={() => handleSort("organization")}>
                <div className="flex items-center">Organization <DraftSortIcon field="organization" sortField={sortField} sortDir={sortDir} /></div>
              </th>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors" onClick={() => handleSort("deadline")}>
                <div className="flex items-center">Deadline <DraftSortIcon field="deadline" sortField={sortField} sortDir={sortDir} /></div>
              </th>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors w-28" onClick={() => handleSort("preference")}>
                <div className="flex items-center">Preference <DraftSortIcon field="preference" sortField={sortField} sortDir={sortDir} /></div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50 bg-card">
            {sortedDrafts.map((draft) => (
              <tr 
                key={draft._id} 
                className="hover:bg-secondary/20 transition-colors group cursor-pointer" 
                onClick={() => router.push(`/industry/${draft._id}`)}
              >
                <td className="px-4 py-3">
                  <div className="font-medium text-foreground">{draft.title}</div>
                  <div className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                    {draft.jd_text ? draft.jd_text.substring(0, 80) + "..." : "No JD provided"}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5 text-foreground">
                    <Building className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{draft.organization?.name || "Unknown"}</span>
                  </div>
                  {draft.organization?.location && (
                    <div className="text-xs text-muted-foreground mt-0.5 ml-5">
                      {draft.organization.location}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {draft.application_deadline ? (
                    <div className="flex items-center gap-1.5 text-foreground">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{formatDate(draft.application_deadline)}</span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground italic text-xs">Not set</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div 
                    className="inline-flex items-center justify-center px-3 py-1 bg-secondary/50 hover:bg-secondary/80 rounded-md font-medium text-foreground min-w-[2.5rem] transition-colors"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTempPrefRank(draft.preference_rank?.toString() || "");
                      setPrefModalDraft(draft);
                    }}
                  >
                    {draft.preference_rank || "-"}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog 
        open={!!prefModalDraft} 
        onClose={() => setPrefModalDraft(null)}
        title="Set Preference Rank"
        description={`Set a numerical rank for ${prefModalDraft?.title}`}
      >
        <div className="flex flex-col gap-4">
          <Input 
            type="number"
            min="1"
            placeholder="e.g. 1"
            value={tempPrefRank}
            onChange={e => setTempPrefRank(e.target.value)}
            onKeyDown={async e => {
              if (e.key === "Enter" && prefModalDraft) {
                await updateOpportunity({ id: prefModalDraft._id, preference_rank: tempPrefRank ? parseInt(tempPrefRank) : undefined });
                setPrefModalDraft(null);
              }
            }}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPrefModalDraft(null)}>Cancel</Button>
            <Button onClick={async () => {
              if (prefModalDraft) {
                await updateOpportunity({ id: prefModalDraft._id, preference_rank: tempPrefRank ? parseInt(tempPrefRank) : undefined });
                setPrefModalDraft(null);
              }
            }}>Save Rank</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

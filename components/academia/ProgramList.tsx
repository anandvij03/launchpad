"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { ExternalLink, Search, ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn, formatDate, toSafeExternalUrl } from "@/lib/utils";

type SortField = "program" | "degree" | "deadline" | "tier" | "funding" | "preference";

function ProgramSortIcon({
  field,
  sortField,
  sortDir,
}: {
  field: SortField;
  sortField: SortField;
  sortDir: "asc" | "desc";
}) {
  if (sortField !== field) return <ArrowUpDown className="w-3 h-3 ml-1 opacity-20 inline" />;
  return sortDir === "asc" ? <ArrowUp className="w-3 h-3 ml-1 inline" /> : <ArrowDown className="w-3 h-3 ml-1 inline" />;
}

export function ProgramList() {
  const router = useRouter();
  const programs = useWorkspaceQuery(api.programs.listWithOrg);
  const updateProgram = useWorkspaceMutation(api.programs.update);

  const [searchTerm, setSearchTerm] = useState("");
  const [sortField, setSortField] = useState<SortField>("preference");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [prefModalProg, setPrefModalProg] = useState<any>(null);
  const [tempPrefRank, setTempPrefRank] = useState<string>("");

  const sortedPrograms = useMemo(() => {
    if (!programs || programs.length === 0) return [];
    const normalizedSearch = searchTerm.toLowerCase();
    const filtered = normalizedSearch
      ? programs.filter(
          (prog) =>
            prog.university.toLowerCase().includes(normalizedSearch) ||
            prog.department.toLowerCase().includes(normalizedSearch) ||
            (prog.program_name && prog.program_name.toLowerCase().includes(normalizedSearch)) ||
            (prog.organization?.location && prog.organization.location.toLowerCase().includes(normalizedSearch))
        )
      : programs;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === "preference") {
        const aRank = a.preference_rank ?? 999999;
        const bRank = b.preference_rank ?? 999999;
        cmp = aRank - bRank;
      } else if (sortField === "program") {
        cmp = a.university.localeCompare(b.university);
      } else if (sortField === "degree") {
        cmp = a.degree_type.localeCompare(b.degree_type);
      } else if (sortField === "deadline") {
        const aDeadline =
          a.has_biyearly_intake && a.target_intake === "secondary" && a.secondary_intake_deadline
            ? a.secondary_intake_deadline
            : a.application_deadline;
        const bDeadline =
          b.has_biyearly_intake && b.target_intake === "secondary" && b.secondary_intake_deadline
            ? b.secondary_intake_deadline
            : b.application_deadline;
        cmp = aDeadline - bDeadline;
      } else if (sortField === "tier") {
        const tierRank = { reach: 1, match: 2, safety: 3 };
        cmp = tierRank[a.tier as keyof typeof tierRank] - tierRank[b.tier as keyof typeof tierRank];
      } else if (sortField === "funding") {
        cmp = a.funding_type.localeCompare(b.funding_type);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [programs, searchTerm, sortField, sortDir]);

  if (programs === undefined) {
    return <div className="text-sm text-muted-foreground p-4">Loading programs...</div>;
  }

  if (programs.length === 0) {
    return (
      <div className="text-sm text-muted-foreground p-4 bg-secondary/20 rounded-md border border-border/50">
        No programs found. Add a program to start building your shortlist.
      </div>
    );
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative w-full max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input 
          type="text" 
          placeholder="Search universities, programs, or locations..." 
          className="pl-9"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>
      <div className="overflow-x-auto rounded-md border border-border/50">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50 select-none">
            <tr>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors" onClick={() => handleSort("program")}>
                <div className="flex items-center">Program <ProgramSortIcon field="program" sortField={sortField} sortDir={sortDir} /></div>
              </th>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors" onClick={() => handleSort("degree")}>
                <div className="flex items-center">Degree <ProgramSortIcon field="degree" sortField={sortField} sortDir={sortDir} /></div>
              </th>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors" onClick={() => handleSort("deadline")}>
                <div className="flex items-center">Deadline <ProgramSortIcon field="deadline" sortField={sortField} sortDir={sortDir} /></div>
              </th>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors" onClick={() => handleSort("tier")}>
                <div className="flex items-center">Tier <ProgramSortIcon field="tier" sortField={sortField} sortDir={sortDir} /></div>
              </th>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors" onClick={() => handleSort("funding")}>
                <div className="flex items-center">Funding <ProgramSortIcon field="funding" sortField={sortField} sortDir={sortDir} /></div>
              </th>
              <th className="px-4 py-3 font-medium cursor-pointer hover:bg-secondary/70 transition-colors w-28" onClick={() => handleSort("preference")}>
                <div className="flex items-center">Preference <ProgramSortIcon field="preference" sortField={sortField} sortDir={sortDir} /></div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {sortedPrograms.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground text-sm">
                  No programs match your search.
                </td>
              </tr>
            ) : (
              sortedPrograms.map((prog) => (
                <tr key={prog._id} className="bg-card hover:bg-secondary/20 transition-colors cursor-pointer" onClick={() => router.push(`/academia/${prog._id}`)}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground hover:underline">{prog.university}</div>
                    {prog.program_name && (
                      <div className="text-xs font-medium text-foreground mt-0.5">{prog.program_name}</div>
                    )}
                    <div className="text-xs text-muted-foreground mt-0.5">{prog.department}</div>
                    {toSafeExternalUrl(prog.website) && (
                      <a href={toSafeExternalUrl(prog.website)} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="inline-flex items-center gap-1 text-[10px] text-academia hover:underline mt-1">
                        <ExternalLink className="h-3 w-3" /> Website
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      "px-2 py-0.5 rounded-full text-xs font-medium",
                      prog.degree_type === "PhD" ? "bg-academia/20 text-academia" : "bg-primary/20 text-primary"
                    )}>
                      {prog.degree_type}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1 items-start">
                      {(() => {
                        if (!prog.has_biyearly_intake) {
                          return (
                            <span className="font-medium text-foreground">
                              {formatDate(prog.application_deadline)}
                            </span>
                          );
                        }

                        const target = prog.target_intake || "primary";
                        if (target === "both") {
                          return (
                            <>
                              <div className="flex flex-col text-xs leading-tight">
                                <span className="font-medium text-foreground">
                                  {prog.primary_intake_term || "Fall"}: {formatDate(prog.application_deadline)}
                                </span>
                                <span className="font-medium text-foreground/80">
                                  {prog.secondary_intake_term || "Spring"}: {prog.secondary_intake_deadline ? formatDate(prog.secondary_intake_deadline) : "TBD"}
                                </span>
                              </div>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded w-fit bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                                Dual Target
                              </span>
                            </>
                          );
                        }

                        if (target === "secondary") {
                          return (
                            <>
                              <span className="font-medium text-amber-600 dark:text-amber-400">
                                {prog.secondary_intake_deadline ? formatDate(prog.secondary_intake_deadline) : formatDate(prog.application_deadline)}
                              </span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded w-fit bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                Target: {prog.secondary_intake_term || "Spring"}
                              </span>
                            </>
                          );
                        }

                        // Default / Primary
                        return (
                          <>
                            <span className="font-medium text-foreground">
                              {formatDate(prog.application_deadline)}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded w-fit bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                              Target: {prog.primary_intake_term || "Fall"}
                            </span>
                          </>
                        );
                      })()}
                      {(() => {
                        const target = prog.target_intake || "primary";
                        const activeOpening = (prog.has_biyearly_intake && target === "secondary")
                          ? (prog.secondary_opening_date ?? prog.application_opening_date)
                          : prog.application_opening_date;

                        if (!activeOpening || Date.now() <= activeOpening) return null;

                        return (
                          <span className={cn(
                            "text-[10px] font-medium px-1.5 py-0.5 rounded w-fit border",
                            prog.rolling_admissions 
                              ? "text-purple-600 dark:text-purple-400 bg-purple-500/10 border-purple-500/20" 
                              : "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                          )}>
                            {prog.rolling_admissions ? "Rolling Apps Open!" : "Applications Open!"}
                          </span>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium capitalize">{prog.tier}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground capitalize">
                    {prog.funding_type.replace("_", " ")}
                  </td>
                  <td className="px-4 py-3">
                    <div 
                      className="inline-flex items-center justify-center px-3 py-1 bg-secondary/50 hover:bg-secondary/80 rounded-md font-medium text-foreground min-w-[2.5rem] transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTempPrefRank(prog.preference_rank?.toString() || "");
                        setPrefModalProg(prog);
                      }}
                    >
                      {prog.preference_rank || "-"}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Dialog 
        open={!!prefModalProg} 
        onClose={() => setPrefModalProg(null)}
        title="Set Preference Rank"
        description={`Set a numerical rank for ${prefModalProg?.university}`}
      >
        <div className="flex flex-col gap-4">
          <Input 
            type="number"
            min="1"
            placeholder="e.g. 1"
            value={tempPrefRank}
            onChange={e => setTempPrefRank(e.target.value)}
            onKeyDown={async e => {
              if (e.key === "Enter" && prefModalProg) {
                await updateProgram({ id: prefModalProg._id, preference_rank: tempPrefRank ? parseInt(tempPrefRank) : undefined });
                setPrefModalProg(null);
              }
            }}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPrefModalProg(null)}>Cancel</Button>
            <Button onClick={async () => {
              if (prefModalProg) {
                await updateProgram({ id: prefModalProg._id, preference_rank: tempPrefRank ? parseInt(tempPrefRank) : undefined });
                setPrefModalProg(null);
              }
            }}>Save Rank</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

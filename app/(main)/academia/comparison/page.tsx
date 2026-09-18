"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, X, Minus, HelpCircle } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";

export default function ProgramComparisonPage() {
  const router = useRouter();
  const programs = useQuery(api.programs.listWithOrg);

  if (programs === undefined) return <div className="p-8">Loading comparison matrix...</div>;
  if (programs.length === 0) return <div className="p-8">No programs added yet to compare.</div>;

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-6 py-4 flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.push('/academia')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-xl font-bold tracking-tight">Program Comparison Matrix</h1>
          <p className="text-sm text-muted-foreground">Compare criteria, deadlines, and requirements side-by-side</p>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-6">
        <div className="inline-block min-w-full rounded-lg border border-border/50 bg-card">
          <table className="w-full text-sm text-left">
            <thead className="bg-secondary/50 border-b border-border/50 sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="px-6 py-4 font-semibold text-foreground min-w-[200px] border-r border-border/50 bg-secondary/80">Criteria</th>
                {programs.map(prog => (
                  <th key={prog._id} className="px-6 py-4 font-semibold text-foreground min-w-[250px] border-r border-border/50 align-top">
                    <div className="text-base text-academia cursor-pointer hover:underline" onClick={() => router.push(`/academia/${prog._id}`)}>
                      {prog.university}
                    </div>
                    <div className="text-xs text-muted-foreground font-normal mt-1">{prog.department}</div>
                    <div className={cn(
                      "inline-block mt-2 px-2 py-0.5 rounded text-[10px] uppercase font-bold",
                      prog.tier === "reach" ? "bg-red-500/20 text-red-400" : 
                      prog.tier === "match" ? "bg-yellow-500/20 text-yellow-400" : "bg-green-500/20 text-green-400"
                    )}>
                      {prog.tier}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              
              {/* Core Details */}
              <tr className="bg-muted/30">
                <td colSpan={programs.length + 1} className="px-6 py-2 font-bold text-xs uppercase tracking-wider text-muted-foreground">
                  Core Details
                </td>
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Degree Type</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50">{prog.degree_type}</td>
                ))}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Funding</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50 capitalize">{prog.funding_type.replace("_", " ")}</td>
                ))}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Primary Deadline</td>
                {programs.map(prog => {
                  const isBiyearly = !!prog.has_biyearly_intake;
                  const isPrimaryTarget = !isBiyearly || (prog.target_intake ?? "primary") === "primary" || prog.target_intake === "both";
                  return (
                    <td key={prog._id} className="px-6 py-4 border-r border-border/50">
                      <div className="flex flex-col gap-1">
                        <span className={cn(
                          "font-medium",
                          isBiyearly && !isPrimaryTarget ? "text-muted-foreground" : "text-foreground"
                        )}>
                          {formatDate(prog.application_deadline)}
                        </span>
                        {prog.application_opening_date && (
                          <span className="text-[11px] text-muted-foreground">
                            Opens: {formatDate(prog.application_opening_date)}
                          </span>
                        )}
                        {isBiyearly && (
                          <span className={cn(
                            "text-[10px] font-semibold px-1.5 py-0.5 rounded w-fit border",
                            isPrimaryTarget
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : "bg-secondary text-muted-foreground border-border/40"
                          )}>
                            {prog.target_intake === "both" ? "Dual Target" : isPrimaryTarget ? "Target Cycle" : "Alternate Cycle"}
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Intake Cycles</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50">
                    {prog.has_biyearly_intake ? (
                      <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-academia/20 text-academia w-fit">
                          Biyearly Intake
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {prog.primary_intake_term || "Fall"} & {prog.secondary_intake_term || "Spring"}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Single ({prog.primary_intake_term || "Fall Only"})
                      </span>
                    )}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Secondary Intake Deadline</td>
                {programs.map(prog => {
                  if (!prog.has_biyearly_intake) {
                    return (
                      <td key={prog._id} className="px-6 py-4 border-r border-border/50">
                        <span className="text-xs text-muted-foreground italic">N/A (Single Intake)</span>
                      </td>
                    );
                  }
                  const isSecTarget = prog.target_intake === "secondary" || prog.target_intake === "both";
                  return (
                    <td key={prog._id} className="px-6 py-4 border-r border-border/50">
                      <div className="flex flex-col gap-1">
                        <span className={cn(
                          "text-xs font-medium",
                          isSecTarget ? "text-foreground font-semibold" : "text-muted-foreground"
                        )}>
                          {prog.secondary_intake_deadline ? formatDate(prog.secondary_intake_deadline) : "TBD / Check Portal"}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          ({prog.secondary_intake_term || "Spring Cycle"})
                        </span>
                        {prog.secondary_opening_date && (
                          <span className="text-[11px] text-muted-foreground">
                            Opens: {formatDate(prog.secondary_opening_date)}
                          </span>
                        )}
                        <span className={cn(
                          "text-[10px] font-semibold px-1.5 py-0.5 rounded w-fit border",
                          isSecTarget
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                            : "bg-secondary text-muted-foreground border-border/40"
                        )}>
                          {prog.target_intake === "both" ? "Dual Target" : isSecTarget ? "Target Cycle" : "Alternate Cycle"}
                        </span>
                      </div>
                    </td>
                  );
                })}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Target Intake Evaluation</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50">
                    {prog.has_biyearly_intake ? (
                      <span className={cn(
                        "text-xs font-medium px-2 py-0.5 rounded capitalize inline-block",
                        prog.target_intake === "secondary"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : prog.target_intake === "both"
                            ? "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      )}>
                        {prog.target_intake === "secondary"
                          ? `Target: ${prog.secondary_intake_term || "Spring"}`
                          : prog.target_intake === "both"
                            ? "Evaluating Both"
                            : `Target: ${prog.primary_intake_term || "Fall"}`
                        }
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {prog.primary_intake_term || "Fall"}
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Admission Requirements */}
              <tr className="bg-muted/30">
                <td colSpan={programs.length + 1} className="px-6 py-2 font-bold text-xs uppercase tracking-wider text-muted-foreground border-t border-border/50">
                  Admission Requirements
                </td>
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">GRE Required</td>
                {programs.map(prog => {
                  const req = prog.requirements?.gre_required;
                  const isYes = req === "yes" || req === true;
                  const isOpt = req === "maybe" || req === "optional";
                  const minScores = [
                    prog.requirements?.min_gre_verbal ? `V: ${prog.requirements.min_gre_verbal}` : null,
                    prog.requirements?.min_gre_quant ? `Q: ${prog.requirements.min_gre_quant}` : null,
                  ].filter(Boolean).join(", ");
                  return (
                    <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                      {isYes ? (
                        <div className="flex flex-col items-center gap-1">
                          <Check className="h-4 w-4 text-red-400 mx-auto" />
                          {minScores && <span className="text-[10px] text-muted-foreground">{minScores}</span>}
                        </div>
                      ) : isOpt ? (
                        <div className="flex flex-col items-center gap-1">
                          <HelpCircle className="h-4 w-4 text-yellow-400 mx-auto" />
                          <span className="text-[10px] text-yellow-500 font-medium">Optional</span>
                        </div>
                      ) : (
                        <X className="h-4 w-4 text-green-400 mx-auto" />
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">TOEFL / IELTS Required</td>
                {programs.map(prog => {
                  const req = prog.requirements?.toefl_required;
                  const isYes = req === "yes" || req === true;
                  const isOpt = req === "maybe" || req === "optional";
                  const minScore = prog.requirements?.min_toefl_score || prog.requirements?.min_ielts_score;
                  return (
                    <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                      {isYes ? (
                        <div className="flex flex-col items-center gap-1">
                          <Check className="h-4 w-4 text-red-400 mx-auto" />
                          {minScore && <span className="text-[10px] text-muted-foreground">{minScore}</span>}
                        </div>
                      ) : isOpt ? (
                        <div className="flex flex-col items-center gap-1">
                          <HelpCircle className="h-4 w-4 text-yellow-400 mx-auto" />
                          <span className="text-[10px] text-yellow-500 font-medium">Optional</span>
                        </div>
                      ) : (
                        <X className="h-4 w-4 text-green-400 mx-auto" />
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">GMAT Required</td>
                {programs.map(prog => {
                  const req = prog.requirements?.gmat_required;
                  const isYes = req === "yes" || req === true;
                  const isOpt = req === "maybe" || req === "optional";
                  const minScore = prog.requirements?.min_gmat_score;
                  return (
                    <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                      {isYes ? (
                        <div className="flex flex-col items-center gap-1">
                          <Check className="h-4 w-4 text-red-400 mx-auto" />
                          {minScore && <span className="text-[10px] text-muted-foreground">{minScore}</span>}
                        </div>
                      ) : isOpt ? (
                        <div className="flex flex-col items-center gap-1">
                          <HelpCircle className="h-4 w-4 text-yellow-400 mx-auto" />
                          <span className="text-[10px] text-yellow-500 font-medium">Optional</span>
                        </div>
                      ) : (
                        <X className="h-4 w-4 text-green-400 mx-auto" />
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">GATE Required</td>
                {programs.map(prog => {
                  const req = prog.requirements?.gate_required;
                  const isYes = req === "yes" || req === true;
                  const isOpt = req === "maybe" || req === "optional";
                  const minScore = prog.requirements?.min_gate_score;
                  return (
                    <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                      {isYes ? (
                        <div className="flex flex-col items-center gap-1">
                          <Check className="h-4 w-4 text-red-400 mx-auto" />
                          {minScore && <span className="text-[10px] text-muted-foreground">{minScore}</span>}
                        </div>
                      ) : isOpt ? (
                        <div className="flex flex-col items-center gap-1">
                          <HelpCircle className="h-4 w-4 text-yellow-400 mx-auto" />
                          <span className="text-[10px] text-yellow-500 font-medium">Optional</span>
                        </div>
                      ) : (
                        <X className="h-4 w-4 text-green-400 mx-auto" />
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Additional Exams</td>
                {programs.map(prog => {
                  const additional = prog.requirements?.additional_exams || [];
                  return (
                    <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                      {additional.length === 0 ? (
                        <Minus className="h-4 w-4 text-muted-foreground mx-auto" />
                      ) : (
                        <div className="flex flex-col gap-1 items-center">
                          {additional.map((ae: any, i: number) => (
                            <span key={i} className="text-xs bg-secondary px-1.5 py-0.5 rounded border border-border/50 truncate max-w-[140px]">
                              {ae.name} {ae.min_score ? `(${ae.min_score})` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">LOR Count</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                    {prog.requirements?.lor_count !== undefined
                      ? prog.requirements.lor_count === 0
                        ? <span className="text-emerald-600 dark:text-emerald-400 font-medium">0 (None)</span>
                        : prog.requirements.lor_count
                      : <span className="text-muted-foreground italic">Not set</span>}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">SOP Required</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                    <Check className="h-4 w-4 text-primary mx-auto" />
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Personal Statement</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                    {prog.requirements?.personal_statement_required ? <Check className="h-4 w-4 text-primary mx-auto" /> : <Minus className="h-4 w-4 text-muted-foreground mx-auto" />}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Statement of Purpose</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                    {prog.requirements?.writing_sample_required ? <Check className="h-4 w-4 text-primary mx-auto" /> : <Minus className="h-4 w-4 text-muted-foreground mx-auto" />}
                  </td>
                ))}
              </tr>

              {/* Links & Action */}
              <tr className="bg-muted/30">
                <td colSpan={programs.length + 1} className="px-6 py-2 font-bold text-xs uppercase tracking-wider text-muted-foreground border-t border-border/50">
                  Actions
                </td>
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">Details</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                    <Button variant="outline" size="sm" onClick={() => router.push(`/academia/${prog._id}`)}>View Profile</Button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

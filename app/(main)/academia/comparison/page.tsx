"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, X, Minus } from "lucide-react";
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
                <td className="px-6 py-4 font-medium border-r border-border/50">Deadline</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50">
                    {formatDate(prog.application_deadline)}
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
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                    {prog.requirements?.gre_required ? <Check className="h-4 w-4 text-red-400 mx-auto" /> : <X className="h-4 w-4 text-green-400 mx-auto" />}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-secondary/20 transition-colors">
                <td className="px-6 py-4 font-medium border-r border-border/50">TOEFL Required</td>
                {programs.map(prog => (
                  <td key={prog._id} className="px-6 py-4 border-r border-border/50 text-center">
                    {prog.requirements?.toefl_required ? <Check className="h-4 w-4 text-red-400 mx-auto" /> : <X className="h-4 w-4 text-green-400 mx-auto" />}
                  </td>
                ))}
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

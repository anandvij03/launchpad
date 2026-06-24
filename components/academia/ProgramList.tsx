"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { ExternalLink, Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn, formatDate } from "@/lib/utils";

export function ProgramList() {
  const router = useRouter();
  const programs = useQuery(api.programs.listWithOrg);

  const [searchTerm, setSearchTerm] = useState("");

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

  const filteredPrograms = programs.filter(prog => 
    prog.university.toLowerCase().includes(searchTerm.toLowerCase()) || 
    prog.department.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (prog.program_name && prog.program_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (prog.organization?.location && prog.organization.location.toLowerCase().includes(searchTerm.toLowerCase()))
  );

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
          <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
            <tr>
              <th className="px-4 py-3 font-medium">Program</th>
              <th className="px-4 py-3 font-medium">Degree</th>
              <th className="px-4 py-3 font-medium">Deadline</th>
              <th className="px-4 py-3 font-medium">Tier</th>
              <th className="px-4 py-3 font-medium">Funding</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {filteredPrograms.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground text-sm">
                  No programs match your search.
                </td>
              </tr>
            ) : (
              filteredPrograms.map((prog) => (
                <tr key={prog._id} className="bg-card hover:bg-secondary/20 transition-colors cursor-pointer" onClick={() => router.push(`/academia/${prog._id}`)}>
                  <td className="px-4 py-3">
                <div className="font-medium text-foreground hover:underline">{prog.university}</div>
                {prog.program_name && (
                  <div className="text-xs font-medium text-foreground mt-0.5">{prog.program_name}</div>
                )}
                <div className="text-xs text-muted-foreground mt-0.5">{prog.department}</div>
                {prog.website && (
                  <a href={prog.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[10px] text-academia hover:underline mt-1">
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
                <span className="font-medium text-foreground">{formatDate(prog.application_deadline)}</span>
              </td>
              <td className="px-4 py-3">
                <span className="font-medium capitalize">{prog.tier}</span>
              </td>
              <td className="px-4 py-3 text-xs text-muted-foreground capitalize">
                {prog.funding_type.replace("_", " ")}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
    </div>
  );
}

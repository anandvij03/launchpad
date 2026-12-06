"use client";

import { api } from "@/convex/_generated/api";
import { useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Plus, CheckCircle2, ArrowRight, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatDate, toDateInputValue, fromDateInputValue } from "@/lib/utils";
import { Dialog } from "@/components/ui/dialog";

export function TestPrepWidget() {
  const programs = useWorkspaceQuery(api.programs.listWithOrg) || [];
  const activePrograms = programs.filter(p => p.status !== "dropped");
  const grePrep = useWorkspaceQuery(api.testPreps.getByTestType, { test_type: "GRE" });
  const toeflPrep = useWorkspaceQuery(api.testPreps.getByTestType, { test_type: "TOEFL" });
  const ieltsPrep = useWorkspaceQuery(api.testPreps.getByTestType, { test_type: "IELTS" });

  return (
    <div className="bg-card border border-border/50 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
          Standardized Tests
        </h2>
        <Link
          href="/academia/tests"
          className="text-xs text-academia hover:underline flex items-center gap-1 font-medium"
        >
          View Tests & Cutoffs <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <TestCard testType="GRE" data={grePrep} programs={activePrograms} />
        <TestCard testType="TOEFL" data={toeflPrep} programs={activePrograms} />
        <TestCard testType="IELTS" data={ieltsPrep} programs={activePrograms} />
      </div>
    </div>
  );
}

function TestCard({ testType, data, programs }: { testType: "GRE" | "TOEFL" | "IELTS", data: any, programs: any[] }) {
  const saveTestPrep = useWorkspaceMutation(api.testPreps.saveTestPrep);
  const [isEditing, setIsEditing] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [targetDate, setTargetDate] = useState(toDateInputValue(data?.target_date));
  const [scoreTarget, setScoreTarget] = useState(data?.score_target || "");

  const handleSave = async () => {
    const parsedTarget = fromDateInputValue(targetDate);
    if (!parsedTarget || !scoreTarget) return;
    await saveTestPrep({
      test_type: testType,
      target_date: parsedTarget,
      score_target: scoreTarget,
    });
    setIsEditing(false);
  };

  const requiringPrograms = programs.filter(p => {
    if (testType === "GRE") {
      return p.requirements?.gre_required === "yes" || p.requirements?.gre_required === true;
    } else {
      return p.requirements?.toefl_required === "yes" || p.requirements?.toefl_required === true;
    }
  });

  const notRequiringPrograms = programs.filter(p => {
    if (testType === "GRE") {
      return p.requirements?.gre_required === "no" || p.requirements?.gre_required === false;
    } else {
      return p.requirements?.toefl_required === "no" || p.requirements?.toefl_required === false;
    }
  });

  const maybePrograms = programs.filter(p => {
    if (testType === "GRE") {
      return p.requirements?.gre_required === "maybe";
    } else {
      return p.requirements?.toefl_required === "maybe";
    }
  });

  const unknownPrograms = programs.filter(p => 
    !requiringPrograms.includes(p) && 
    !notRequiringPrograms.includes(p) && 
    !maybePrograms.includes(p)
  );

  return (
    <div className="border border-border/50 rounded-lg p-4 bg-background">
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center gap-2">
          <button 
            className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity"
            onClick={() => setIsStatsOpen(true)}
          >
            <h3 className="font-semibold text-academia underline decoration-academia/30 underline-offset-4">{testType}</h3>
            {data?.status === "completed" ? (
              <span className="text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle2 className="h-2.5 w-2.5" /> Done
              </span>
            ) : requiringPrograms.length > 0 ? (
              <span className="text-[10px] bg-academia/10 text-academia px-2 py-0.5 rounded-full">
                {requiringPrograms.length} required
              </span>
            ) : null}
          </button>
          
          <Dialog
            open={isStatsOpen}
            onClose={() => setIsStatsOpen(false)}
            title={`${testType} Requirements Summary`}
          >
            <div className="flex flex-col gap-6 max-h-[60vh] overflow-y-auto pr-2">
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="bg-secondary/20 p-2 rounded-md">
                  <div className="text-xl font-bold">{requiringPrograms.length}</div>
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Required</div>
                </div>
                <div className="bg-secondary/20 p-2 rounded-md">
                  <div className="text-xl font-bold">{notRequiringPrograms.length}</div>
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Not Req.</div>
                </div>
                <div className="bg-secondary/20 p-2 rounded-md">
                  <div className="text-xl font-bold">{maybePrograms.length}</div>
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Maybe</div>
                </div>
                <div className="bg-secondary/20 p-2 rounded-md">
                  <div className="text-xl font-bold">{unknownPrograms.length}</div>
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Unknown</div>
                </div>
              </div>

              {requiringPrograms.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-2">Required</h4>
                  <div className="flex flex-col gap-2">
                    {requiringPrograms.map(p => (
                      <div key={p._id} className="text-sm p-2 bg-secondary/10 rounded-md border border-border/50">
                        <p className="font-medium">{p.university}</p>
                        {p.program_name && <p className="text-xs text-muted-foreground">{p.program_name}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {notRequiringPrograms.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-2">Not Required</h4>
                  <div className="flex flex-col gap-2">
                    {notRequiringPrograms.map(p => (
                      <div key={p._id} className="text-sm p-2 bg-secondary/10 rounded-md border border-border/50">
                        <p className="font-medium">{p.university}</p>
                        {p.program_name && <p className="text-xs text-muted-foreground">{p.program_name}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {maybePrograms.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-2">Maybe / Optional</h4>
                  <div className="flex flex-col gap-2">
                    {maybePrograms.map(p => (
                      <div key={p._id} className="text-sm p-2 bg-secondary/10 rounded-md border border-border/50">
                        <p className="font-medium">{p.university}</p>
                        {p.program_name && <p className="text-xs text-muted-foreground">{p.program_name}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {unknownPrograms.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-2">Unknown (Not specified)</h4>
                  <div className="flex flex-col gap-2">
                    {unknownPrograms.map(p => (
                      <div key={p._id} className="text-sm p-2 bg-secondary/10 rounded-md border border-border/50 opacity-70">
                        <p className="font-medium">{p.university}</p>
                        {p.program_name && <p className="text-xs text-muted-foreground">{p.program_name}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Dialog>
        </div>
        {!isEditing && (
          <Button variant="ghost" size="sm" onClick={() => {
            setTargetDate(toDateInputValue(data?.target_date));
            setScoreTarget(data?.score_target || "");
            setIsEditing(true);
          }}>
            {data ? "Edit" : "Set Goal"}
          </Button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium">Target Date</label>
            <Input type="date" className="h-8 text-sm mt-1" value={targetDate} onChange={e => setTargetDate(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium">Target Score</label>
            <Input type="text" className="h-8 text-sm mt-1" placeholder="e.g. 330" value={scoreTarget} onChange={e => setScoreTarget(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button size="sm" className="w-full bg-academia text-white" onClick={handleSave}>Save</Button>
            <Button size="sm" variant="outline" className="w-full" onClick={() => setIsEditing(false)}>Cancel</Button>
          </div>
        </div>
      ) : data ? (
        <div className="space-y-2 text-sm">
          {data.status === "completed" && (
            <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-md mb-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Official Score</span>
                <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300">{data.actual_score || "Done"}</span>
              </div>
              {data.score_breakdown && (
                <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                  {data.score_breakdown}
                </div>
              )}
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">Target Date:</span>
            <span>{formatDate(data.target_date)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Target Score:</span>
            <span>{data.score_target}</span>
          </div>
          <div className="pt-2 border-t border-border/50 mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>{data.practice_log?.length || 0} sessions</span>
            <Link href="/academia/tests" className="text-academia hover:underline flex items-center gap-0.5 font-medium">
              Cutoffs <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="text-sm text-muted-foreground text-center py-4 space-y-1">
          <p>No goal set for {testType}</p>
          <Link href="/academia/tests" className="text-xs text-academia hover:underline inline-block font-medium">
            Configure in Tests Hub &rarr;
          </Link>
        </div>
      )}
    </div>
  );
}

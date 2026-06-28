"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function TestPrepWidget() {
  const programs = useQuery(api.programs.listWithOrg) || [];
  const activePrograms = programs.filter(p => p.status !== "dropped");
  const grePrep = useQuery(api.testPreps.getByTestType, { test_type: "GRE" });
  const toeflPrep = useQuery(api.testPreps.getByTestType, { test_type: "TOEFL" });
  const ieltsPrep = useQuery(api.testPreps.getByTestType, { test_type: "IELTS" });

  return (
    <div className="bg-card border border-border/50 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
          Standardized Tests
        </h2>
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
  const saveTestPrep = useMutation(api.testPreps.saveTestPrep);
  const [isEditing, setIsEditing] = useState(false);
  const [targetDate, setTargetDate] = useState(data?.target_date ? new Date(data.target_date).toISOString().split('T')[0] : "");
  const [scoreTarget, setScoreTarget] = useState(data?.score_target || "");

  const handleSave = async () => {
    if (!targetDate || !scoreTarget) return;
    await saveTestPrep({
      test_type: testType,
      target_date: new Date(targetDate).getTime(),
      score_target: scoreTarget,
    });
    setIsEditing(false);
  };

  const requiringPrograms = programs.filter(p => {
    if (testType === "GRE") {
      return p.requirements?.gre_required === "yes" || p.requirements?.gre_required === true;
    } else {
      // TOEFL and IELTS fall under English tests
      return p.requirements?.toefl_required === "yes" || p.requirements?.toefl_required === true;
    }
  });

  return (
    <div className="border border-border/50 rounded-lg p-4 bg-background">
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-academia">{testType}</h3>
          {requiringPrograms.length > 0 && (
            <Dialog>
              <DialogTrigger asChild>
                <button className="text-[10px] bg-academia/10 text-academia px-2 py-0.5 rounded-full hover:bg-academia/20 transition-colors">
                  {requiringPrograms.length} required
                </button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                  <DialogTitle>Programs Requiring {testType}</DialogTitle>
                </DialogHeader>
                <div className="mt-4 flex flex-col gap-2 max-h-[300px] overflow-y-auto">
                  {requiringPrograms.map(p => (
                    <div key={p._id} className="text-sm p-2 bg-secondary/10 rounded-md border border-border/50">
                      <p className="font-medium">{p.university}</p>
                      {p.program_name && <p className="text-xs text-muted-foreground">{p.program_name}</p>}
                    </div>
                  ))}
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
        {!isEditing && (
          <Button variant="ghost" size="sm" onClick={() => {
            setTargetDate(data?.target_date ? new Date(data.target_date).toISOString().split('T')[0] : "");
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
          <div className="flex justify-between">
            <span className="text-muted-foreground">Target Date:</span>
            <span>{formatDate(data.target_date)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Target Score:</span>
            <span>{data.score_target}</span>
          </div>
          {/* Practice Log can be expanded here later */}
          <div className="pt-2 border-t border-border/50 mt-2 text-xs text-muted-foreground text-center">
            {data.practice_log?.length || 0} practice sessions logged
          </div>
        </div>
      ) : (
        <div className="text-sm text-muted-foreground text-center py-4">
          No goal set for {testType}
        </div>
      )}
    </div>
  );
}

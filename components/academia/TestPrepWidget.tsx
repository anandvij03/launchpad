"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";

export function TestPrepWidget() {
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
        <TestCard testType="GRE" data={grePrep} />
        <TestCard testType="TOEFL" data={toeflPrep} />
        <TestCard testType="IELTS" data={ieltsPrep} />
      </div>
    </div>
  );
}

function TestCard({ testType, data }: { testType: "GRE" | "TOEFL" | "IELTS", data: any }) {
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

  return (
    <div className="border border-border/50 rounded-lg p-4 bg-background">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-semibold text-academia">{testType}</h3>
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

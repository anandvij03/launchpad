"use client";

import React from "react";
import { CheckCircle2, ShieldCheck, AlertTriangle, ArrowRight } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface SystemReadinessDialogProps {
  open: boolean;
  onClose: () => void;
  alertsCount: number;
  onReviewBottlenecks: () => void;
}

export function SystemReadinessDialog({
  open,
  onClose,
  alertsCount,
  onReviewBottlenecks,
}: SystemReadinessDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="System Readiness & Pipeline Health"
      description="Automated audit of application readiness, submission pacing, and testing bottlenecks."
      className="max-w-lg"
    >
      <div className="space-y-4 pt-1">
        {alertsCount === 0 ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500">
              <ShieldCheck className="w-6 h-6 shrink-0" />
              <div>
                <h4 className="font-bold text-sm text-foreground">All Application Tracks Clear</h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  No blockers, overdue milestones, or material preparation bottlenecks detected.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 bg-secondary/20 p-4 rounded-xl border border-border/40 text-xs text-muted-foreground">
              <h5 className="font-semibold text-foreground text-xs">Readiness Health Checklist:</h5>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>14-Day Submission Horizon:</strong> All programs approaching target deadlines have requirements mapped or submitted.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Standardized Tests (GRE/IELTS/TOEFL):</strong> Active test plans have diagnostic logs and mock exam scores.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Recommenders & LORs:</strong> Faculty submission invitations are on schedule without overdue follow-ups.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>8th Sem Industry Outreach:</strong> All outreach contacts and scheduled interviews have active next steps.
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <div>
                <h4 className="font-bold text-sm text-foreground">
                  {alertsCount} Actionable Bottleneck{alertsCount > 1 ? "s" : ""} Detected
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Items requiring immediate checklist completion, test booking, or overdue follow-ups.
                </p>
              </div>
            </div>

            <Button
              className="w-full text-xs"
              onClick={() => {
                onClose();
                onReviewBottlenecks();
              }}
            >
              Scroll to Bottlenecks Banner <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
            </Button>
          </div>
        )}

        <div className="pt-2 border-t border-border/40 flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose} className="text-xs">
            Close
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

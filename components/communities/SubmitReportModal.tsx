"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export function SubmitReportModal({
  trackerId,
  programId,
  programLabel,
  onClose,
}: {
  trackerId: Id<"community_trackers">;
  programId: Id<"community_programs">;
  programLabel: string;
  onClose: () => void;
}) {
  const submitReport = useMutation(api.communities.submitReport);
  const [reportType, setReportType] = useState<
    "interview_invite" | "coordinator_update" | "schedule_update"
  >("interview_invite");
  const [citizenship, setCitizenship] = useState<
    "domestic" | "international" | "unknown"
  >("unknown");
  const [interviewFormat, setInterviewFormat] = useState<
    "" | "virtual" | "in_person" | "hybrid"
  >("");
  const [interviewRound, setInterviewRound] = useState<
    "" | "round_1" | "final_single"
  >("");
  const [receiptDate, setReceiptDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [interviewDatesText, setInterviewDatesText] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await submitReport({
        trackerId,
        programId,
        idempotencyKey,
        reportType,
        citizenship,
        interviewFormat: interviewFormat || undefined,
        interviewRound: interviewRound || undefined,
        interviewDatesText: interviewDatesText.trim() || undefined,
        receiptDate,
        notes: notes.trim() || undefined,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Submit interview report"
    >
      <div className="w-full max-w-lg rounded-lg border border-border bg-card shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">Submit interview report</h2>
            <p className="text-xs text-muted-foreground truncate">{programLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-5 space-y-4 text-xs">
            <p className="text-foreground">
              Submitted to the moderation queue. Verified fields update publicly after review.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
            <p className="text-[11px] text-muted-foreground">
              Interview invites and schedule updates only. Final acceptances and rejections belong on GradCafe.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-muted-foreground">Report type</span>
                <select
                  value={reportType}
                  onChange={(e) =>
                    setReportType(e.target.value as typeof reportType)
                  }
                  className="h-9 w-full rounded border border-border bg-background px-2.5 text-foreground"
                >
                  <option value="interview_invite">Interview invite</option>
                  <option value="coordinator_update">Coordinator update</option>
                  <option value="schedule_update">Schedule update</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-muted-foreground">Invite / report date</span>
                <input
                  type="date"
                  required
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  className="h-9 w-full rounded border border-border bg-background px-2.5 text-foreground"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-muted-foreground">Citizenship</span>
                <select
                  value={citizenship}
                  onChange={(e) =>
                    setCitizenship(e.target.value as typeof citizenship)
                  }
                  className="h-9 w-full rounded border border-border bg-background px-2.5 text-foreground"
                >
                  <option value="unknown">Not specified</option>
                  <option value="domestic">Domestic</option>
                  <option value="international">International</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-muted-foreground">Round</span>
                <select
                  value={interviewRound}
                  onChange={(e) =>
                    setInterviewRound(e.target.value as typeof interviewRound)
                  }
                  className="h-9 w-full rounded border border-border bg-background px-2.5 text-foreground"
                >
                  <option value="">Not specified</option>
                  <option value="round_1">Round 1 / Prelim</option>
                  <option value="final_single">Final / Single</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-muted-foreground">Format</span>
                <select
                  value={interviewFormat}
                  onChange={(e) =>
                    setInterviewFormat(e.target.value as typeof interviewFormat)
                  }
                  className="h-9 w-full rounded border border-border bg-background px-2.5 text-foreground"
                >
                  <option value="">Not specified</option>
                  <option value="virtual">Virtual</option>
                  <option value="in_person">In-person</option>
                  <option value="hybrid">Hybrid</option>
                </select>
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="text-muted-foreground">Interview dates (optional)</span>
              <input
                value={interviewDatesText}
                onChange={(e) => setInterviewDatesText(e.target.value)}
                maxLength={120}
                placeholder="e.g. Jan 22-24"
                className="h-9 w-full rounded border border-border bg-background px-2.5 text-foreground"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-muted-foreground">Notes (optional)</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={400}
                rows={3}
                placeholder="Do not include personal emails, names, or acceptance/rejection info."
                className="w-full rounded border border-border bg-background p-2.5 text-foreground"
              />
            </label>

            {error && (
              <p className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-300">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-border px-3 py-1.5 text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-primary px-4 py-1.5 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Submit report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

import { CheckCircle2 } from "lucide-react";
import type {
  CitizenshipCode,
  InterviewFormat,
  InterviewRound,
} from "@/lib/communities/types";
import {
  getCitizenshipLabel,
  getFormatLabel,
} from "@/lib/communities/types";

export function InterviewCell({
  out,
  verified,
}: {
  out: boolean;
  verified: boolean;
}) {
  if (!out) {
    return <span className="text-muted-foreground/60">—</span>;
  }
  if (verified) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-academia/35 bg-academia/12 px-1.5 py-0.5 text-[11px] font-medium text-academia whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        Verified
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-400 whitespace-nowrap">
      Reported
    </span>
  );
}

export function CitizenshipBadge({ value }: { value: CitizenshipCode }) {
  if (value === "unknown") {
    return <span className="text-muted-foreground/60">—</span>;
  }
  const intlOpen = value === "both" || value === "international_only";
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] whitespace-nowrap ${
        intlOpen
          ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
          : "border-border bg-secondary/40 text-muted-foreground"
      }`}
    >
      {getCitizenshipLabel(value)}
    </span>
  );
}

export function FormatBadge({ value }: { value: InterviewFormat }) {
  if (value === "unknown") {
    return <span className="text-muted-foreground/60">—</span>;
  }
  return (
    <span className="inline-flex items-center rounded border border-border bg-secondary/40 px-1.5 py-0.5 text-[11px] text-secondary-foreground whitespace-nowrap">
      {getFormatLabel(value)}
    </span>
  );
}

export function RoundBadge({ value }: { value: InterviewRound }) {
  if (value === "unknown") {
    return <span className="text-muted-foreground/60">—</span>;
  }
  return (
    <span className="text-[11px] text-secondary-foreground whitespace-nowrap">
      {value === "round_1" ? "Round 1" : "Final"}
    </span>
  );
}

export function InviteBadge({ verified }: { verified?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${
        verified
          ? "border-academia/35 bg-academia/12 text-academia"
          : "border-amber-500/35 bg-amber-500/10 text-amber-400"
      }`}
    >
      {verified && <CheckCircle2 className="h-3 w-3 shrink-0" />}
      {verified ? "Invite (verified)" : "Invite"}
    </span>
  );
}

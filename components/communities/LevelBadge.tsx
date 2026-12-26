import type { EducationLevel } from "@/lib/communities/types";
import { getEducationLevelLabel } from "@/lib/communities/types";

export function LevelBadge({ level }: { level: EducationLevel }) {
  const cls = {
    graduate: "border-academia/35 bg-academia/10 text-academia",
    undergraduate: "border-industry/35 bg-industry/10 text-industry",
    both: "border-border bg-secondary/60 text-foreground",
  }[level];

  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${cls}`}
    >
      {getEducationLevelLabel(level)}
    </span>
  );
}

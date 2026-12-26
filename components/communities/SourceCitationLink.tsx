import { ExternalLink } from "lucide-react";
import type { SourceCitation } from "@/lib/communities/sources";

export function SourceCitationLink({
  source,
  prefix = "Source:",
  compact = false,
}: {
  source: SourceCitation;
  prefix?: string;
  compact?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground min-w-0">
      {prefix && <span className="shrink-0">{prefix}</span>}
      <a
        href={source.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-foreground/85 hover:text-primary hover:underline truncate"
        title={
          source.sourceTab
            ? `${source.sourceTitle} — tab "${source.sourceTab}"`
            : source.sourceTitle
        }
      >
        <span className="truncate">{source.sourceTitle}</span>
        <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
      </a>
      {!compact && source.sourceTab && (
        <span className="text-muted-foreground/80 shrink-0 hidden sm:inline">
          ({source.sourceTab})
        </span>
      )}
    </span>
  );
}

"use client";

import Link from "next/link";
import { AlertTriangle, ArrowUpRight, KeyRound } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AiReadinessStatus {
  ai_configured: boolean;
  ai_status_reason?: "ready" | "no_server_key" | "no_credits" | "missing_byok_key";
  mode?: "credits" | "byok";
  credits_remaining?: number;
}

export function getAiNotConfiguredCopy(
  status?: AiReadinessStatus | null,
  featureName?: string
): { title: string; description: string } {
  const target = featureName ? ` for ${featureName}` : "";
  const reason = status?.ai_status_reason;

  if (reason === "no_credits") {
    return {
      title: "No AI credits left",
      description: `All included AI credits have been used. Add your own API key in Settings${target}.`,
    };
  }
  if (reason === "missing_byok_key") {
    return {
      title: "AI key not configured",
      description: `BYOK mode is selected, but no API key is saved yet. Add a key in Settings${target}.`,
    };
  }
  return {
    title: "AI is not configured yet",
    description: `No platform AI key is configured on this deployment. Add your own OpenRouter, OpenAI, or Gemini key in Settings${target}.`,
  };
}

export function AiNotConfiguredNotice({
  status,
  featureName,
  compact = false,
  className,
}: {
  status?: AiReadinessStatus | null;
  featureName?: string;
  compact?: boolean;
  className?: string;
}) {
  if (!status || status.ai_configured) {
    return null;
  }

  const { title, description } = getAiNotConfiguredCopy(status, featureName);

  if (compact) {
    return (
      <div
        className={cn(
          "rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2",
          className
        )}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span className="truncate font-medium">{title}</span>
        </span>
        <Link
          href="/settings#ai-settings"
          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-300 hover:text-amber-200 underline underline-offset-4 shrink-0"
        >
          <span>Configure</span>
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-left flex items-start gap-2.5",
        className
      )}
    >
      <KeyRound className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
      <div className="space-y-1.5 min-w-0 flex-1">
        <p className="text-xs font-semibold text-amber-300">{title}</p>
        <p className="text-[11px] text-amber-200/85 leading-relaxed">
          {description}
        </p>
        <Link
          href="/settings#ai-settings"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground bg-background/70 hover:bg-background border border-border/70 rounded-md px-2 py-1 transition-colors"
        >
          <span>Configure AI Key</span>
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Share2 } from "lucide-react";

export function ShareTrackerButton({
  path,
  label = "Share",
}: {
  path: string;
  label?: string;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const resetLater = (ms: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setStatus("idle"), ms);
  };

  const handleCopy = async () => {
    try {
      const url = `${window.location.origin}${path}`;
      await navigator.clipboard.writeText(url);
      setStatus("copied");
      resetLater(1800);
    } catch {
      setStatus("failed");
      resetLater(2400);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-live="polite"
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary transition-colors whitespace-nowrap"
      title={`Copy link: ${path}`}
    >
      {status === "copied" ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          Copied
        </>
      ) : status === "failed" ? (
        <>
          <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
          Copy failed
        </>
      ) : (
        <>
          <Share2 className="h-3.5 w-3.5 text-muted-foreground" />
          {label}
        </>
      )}
    </button>
  );
}

"use client";

import { useMemo, useState } from "react";
import { buildEmployerLogoUrl, resolveEmployerDomain } from "@/lib/jobBoards";
import { cn } from "@/lib/utils";

function getInitials(employer: string): string {
  const words = employer.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const SIZE_CLASSES = {
  sm: "size-8 text-[11px] rounded-lg",
  md: "size-9 text-xs rounded-lg",
  lg: "size-12 text-sm rounded-xl",
} as const;

export function CompanyIcon({
  employer,
  logoUrl,
  domain,
  boardUrl,
  jobUrl,
  size = "md",
  className,
}: {
  employer: string;
  logoUrl?: string;
  domain?: string;
  boardUrl?: string;
  jobUrl?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const candidates = useMemo(() => {
    const resolvedDomain = domain || resolveEmployerDomain(employer, boardUrl, jobUrl);
    const urls: string[] = [];
    if (logoUrl && logoUrl.startsWith("https://")) {
      urls.push(logoUrl);
    }
    const fallbackFavicon = buildEmployerLogoUrl(resolvedDomain);
    if (fallbackFavicon && !urls.includes(fallbackFavicon)) {
      urls.push(fallbackFavicon);
    }
    return urls;
  }, [employer, logoUrl, domain, boardUrl, jobUrl]);

  const candidatesKey = candidates.join("|");
  const [failedState, setFailedState] = useState<{ key: string; index: number }>({
    key: "",
    index: 0,
  });

  const activeIndex = failedState.key === candidatesKey ? failedState.index : 0;
  const currentSrc = activeIndex < candidates.length ? candidates[activeIndex] : undefined;

  if (!currentSrc) {
    return (
      <span
        aria-hidden
        className={cn(
          "grid shrink-0 place-items-center bg-industry/10 font-bold text-industry border border-industry/20 select-none",
          SIZE_CLASSES[size],
          className
        )}
      >
        {getInitials(employer)}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden bg-white/95 border border-border/60 shadow-2xs",
        SIZE_CLASSES[size],
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={currentSrc}
        alt={`${employer} icon`}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() =>
          setFailedState({
            key: candidatesKey,
            index: activeIndex + 1,
          })
        }
        onLoad={(e) => {
          const img = e.currentTarget;
          // If upstream favicon returned an empty/broken image, fall back to next source or initials
          if (img.naturalWidth === 0 || img.naturalHeight === 0) {
            setFailedState({
              key: candidatesKey,
              index: activeIndex + 1,
            });
          }
        }}
        className="h-full w-full object-contain p-1"
      />
    </span>
  );
}

import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: "xs" | "sm" | "md" | "lg";
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
  wordmarkClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps["size"]>, string> = {
  xs: "h-5 w-5",
  sm: "h-6 w-6",
  md: "h-7 w-7",
  lg: "h-9 w-9",
};

export function BrandLogo({
  size = "md",
  showWordmark = true,
  subtitle,
  className,
  wordmarkClassName,
}: BrandLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/launchpad-logo.png"
        alt="Launchpad"
        decoding="async"
        className={cn("shrink-0 object-contain", SIZE_CLASSES[size])}
      />
      {showWordmark && (
        <span className="flex flex-col">
          <span
            className={cn(
              "font-semibold tracking-tight leading-none text-foreground",
              size === "sm" ? "text-sm" : size === "lg" ? "text-xl" : "text-base",
              wordmarkClassName
            )}
          >
            LAUNCHPAD
          </span>
          {subtitle && (
            <span className="text-[11px] text-muted-foreground mt-1 leading-none">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

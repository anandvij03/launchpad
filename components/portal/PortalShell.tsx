"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { Sun, Moon } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";

interface PortalShellProps {
  children: React.ReactNode;
}

const PORTAL_THEME_EVENT = "launchpad:portal-theme-change";

function subscribePortalTheme(onStoreChange: () => void) {
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(PORTAL_THEME_EVENT, handler);
  mediaQuery.addEventListener("change", handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(PORTAL_THEME_EVENT, handler);
    mediaQuery.removeEventListener("change", handler);
  };
}

function getPortalThemeSnapshot(): "light" | "dark" {
  try {
    const saved = localStorage.getItem("launchpad_portal_theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function PortalShell({ children }: PortalShellProps) {
  const theme = useSyncExternalStore(
    subscribePortalTheme,
    getPortalThemeSnapshot,
    () => "light"
  );

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("launchpad_portal_theme", nextTheme);
      window.dispatchEvent(new Event(PORTAL_THEME_EVENT));
    } catch {
      // ignore storage errors
    }
  };

  const themeClass = theme === "dark" ? "portal-slate-dark" : "portal-slate-light";

  return (
    <div
      className={`${themeClass} min-h-screen bg-background text-foreground flex flex-col font-sans antialiased selection:bg-secondary selection:text-foreground transition-colors duration-200 print:bg-white print:text-neutral-900`}
    >
      {/* Clean Header */}
      <header className="border-b border-border/70 bg-card/80 backdrop-blur-md sticky top-0 z-40 print:hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-12 sm:h-13 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-xs">
            <BrandLogo size="xs" showWordmark={true} wordmarkClassName="text-xs font-semibold tracking-tight" />
            <span className="text-border">:</span>
            <span className="text-muted-foreground font-medium truncate">
              Academic Recommendation Portal
            </span>
          </div>

          {/* Theme Toggle Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              type="button"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/70 border border-border/60 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground cursor-pointer"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-foreground" />
                  <span className="text-[11px] font-mono hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-foreground" />
                  <span className="text-[11px] font-mono hidden sm:inline">Dark</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 print:p-0 print:max-w-none print:w-full">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-border/40 py-6 mt-8 sm:mt-12 text-center text-xs text-muted-foreground/70 print:hidden">
        <div className="max-w-5xl mx-auto px-4 space-y-1.5">
          <p>
            Private link intended for the designated recommender.
            For questions or corrections, please contact the applicant directly.
          </p>
          <div className="flex items-center justify-center gap-3 text-[11px]">
            <Link href="/privacy" className="hover:text-foreground underline-offset-4 hover:underline">
              Privacy Policy
            </Link>
            <span>·</span>
            <Link href="/terms" className="hover:text-foreground underline-offset-4 hover:underline">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

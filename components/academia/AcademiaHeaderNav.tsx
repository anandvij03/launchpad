"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Award,
  BarChart3,
  ChevronDown,
  ClipboardCheck,
  GraduationCap,
  ListFilter,
  Menu,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useSubmittedCounts } from "@/lib/useSubmittedCounts";

export function AcademiaHeaderNav({
  primaryAction,
}: {
  primaryAction?: React.ReactNode;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { hasAcademiaSubmitted, academiaCount, scholarshipCount } =
    useSubmittedCounts();

  const submittedTotal = academiaCount + scholarshipCount;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const toolLinks = [
    {
      name: "Pipeline Board",
      href: "/academia",
      icon: GraduationCap,
      description: "Kanban application stages",
    },
    {
      name: "Program Shortlist",
      href: "/academia/shortlist",
      icon: ListFilter,
      description: "MS/PhD shortlist, tiers & deadlines",
    },
    ...(hasAcademiaSubmitted
      ? [
          {
            name: "Application Status",
            href: "/status?track=academia",
            icon: Activity,
            badge: submittedTotal,
            highlight: true,
            description: "Portals, LORs, scores & decisions",
          },
        ]
      : []),
    {
      name: "Tests & Exams",
      href: "/academia/tests",
      icon: ClipboardCheck,
      description: "Scores, cutoffs & delivery matrix",
    },
    {
      name: "Scholarships",
      href: "/academia/scholarships",
      icon: Award,
      description: "External & internal funding",
    },
    {
      name: "Recommenders",
      href: "/academia/recommenders",
      icon: Users,
      description: "LOR assignments & portals",
    },
    {
      name: "Comparison Matrix",
      href: "/academia/comparison",
      icon: BarChart3,
      description: "Side-by-side program criteria",
    },
  ];

  const isOnShortlist = pathname === "/academia/shortlist";
  const isOnStatus =
    pathname === "/status" || pathname === "/academia/status";

  return (
    <div className="relative sm:static flex items-center gap-2.5 flex-wrap" ref={containerRef}>
      {/* Conditional Status Pill — pops up once at least 1 application is submitted */}
      {hasAcademiaSubmitted && !isOnStatus && (
        <Link href="/status?track=academia">
          <Button
            variant="outline"
            size="sm"
            className="h-9 text-xs font-semibold border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Status</span>
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-[10px] font-bold">
              {submittedTotal}
            </span>
          </Button>
        </Link>
      )}

      {/* Primary Quick Switcher (Pipeline <-> Shortlist) */}
      <Link href={isOnShortlist ? "/academia" : "/academia/shortlist"}>
        <Button variant="outline" size="sm" className="h-9 text-xs font-medium whitespace-nowrap">
          {isOnShortlist ? "Pipeline Board" : "Program Shortlist"}
        </Button>
      </Link>

      {/* Grouped Hamburger Menu for Academia Tools */}
      <div className="sm:relative">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className={cn(
            "h-9 text-xs font-medium flex items-center gap-1.5",
            menuOpen && "bg-secondary text-foreground"
          )}
        >
          <Menu className="h-4 w-4" />
          <span className="hidden sm:inline">Menu</span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform",
              menuOpen && "rotate-180"
            )}
          />
        </Button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border/70 bg-card shadow-2xl shadow-black/50 z-50 p-1.5 space-y-0.5"
          >
            <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Academia Track
            </div>
            {toolLinks.map((item) => {
              const Icon = item.icon;
              const baseHref = item.href.split("?")[0];
              const isActive = pathname === baseHref;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors",
                    isActive
                      ? "bg-secondary text-foreground font-semibold"
                      : item.highlight
                      ? "hover:bg-emerald-500/10 text-foreground"
                      : "hover:bg-secondary/60 text-foreground/90"
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        "h-4 w-4 mt-0.5 shrink-0",
                        item.highlight ? "text-emerald-500" : "text-academia"
                      )}
                    />
                    <div className="min-w-0">
                      <div className="font-medium leading-tight">{item.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {item.description}
                      </div>
                    </div>
                  </div>
                  {item.badge !== undefined && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {primaryAction}
    </div>
  );
}

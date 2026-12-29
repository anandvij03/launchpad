"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  Compass,
  ExternalLink,
  FileText,
  Globe2,
  GraduationCap,
  LayoutGrid,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";

export type TourTargetId =
  | "home"
  | "switcher"
  | "academia"
  | "industry"
  | "notes"
  | "contacts"
  | "documents"
  | "community"
  | "settings";

interface TourStep {
  id: TourTargetId;
  title: string;
  tagline: string;
  href: string;
  icon: typeof Sparkles;
  accentClass: string;
  highlights: string[];
  ctaLabel: string;
}

interface FeatureTourContextValue {
  isOpen: boolean;
  activeTargetId: TourTargetId | null;
  openTour: (startId?: TourTargetId) => void;
  closeTour: () => void;
}

const FeatureTourContext = createContext<FeatureTourContextValue>({
  isOpen: false,
  activeTargetId: null,
  openTour: () => {},
  closeTour: () => {},
});

export function useFeatureTour() {
  return useContext(FeatureTourContext);
}

export function FeatureTourProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { useCaseConfig, viewScope } = useWorkspace();

  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  const isCohortMode = useCaseConfig.isMultiClient && viewScope === "cohort";

  const steps = useMemo<TourStep[]>(() => {
    const list: TourStep[] = [];

    if (useCaseConfig.isMultiClient) {
      list.push({
        id: "switcher",
        title: `Switch ${useCaseConfig.terms.clientPlural}`,
        tagline: `Flip between "All ${useCaseConfig.terms.clientPlural}" and any individual person's view in one click.`,
        href: "/",
        icon: LayoutGrid,
        accentClass: "text-primary bg-primary/15 border-primary/25",
        highlights: [
          "Real names, not workspace IDs",
          "Quick search when you have 5+",
          "Role badges (Editor / Read-Only)",
        ],
        ctaLabel: "Stay here",
      });
    }

    list.push({
      id: "home",
      title: isCohortMode ? useCaseConfig.navLabels.home : "Today",
      tagline: isCohortMode
        ? `Your bird's-eye command center across all your ${useCaseConfig.terms.clientPlural.toLowerCase()}. Spot overdue items fast.`
        : "Your calm morning check-in — upcoming deadlines, readiness alerts, and decision map in one glance.",
      href: "/",
      icon: isCohortMode ? LayoutGrid : Calendar,
      accentClass: "text-primary bg-primary/15 border-primary/25",
      highlights: isCohortMode
        ? [
            "Sortable roster & alerts",
            "Combined deadline timeline",
            "Compare up to 4 side by side",
          ]
        : [
            "30-day deadline horizon",
            "Bottleneck & LOR alerts",
            "Timeline & Decision Map",
          ],
      ctaLabel: isCohortMode
        ? `Open ${useCaseConfig.navLabels.home}`
        : "Open Today",
    });

    if (useCaseConfig.tracks.academia) {
      list.push({
        id: "academia",
        title: "Academia Track",
        tagline:
          "From first university shortlist all the way to admits, scholarships, and SOP drafts.",
        href: "/academia",
        icon: GraduationCap,
        accentClass: "text-academia bg-academia/15 border-academia/25",
        highlights: [
          "Kanban board & tier shortlist",
          "SOP Studio & recommender links",
          "Tests, scholarships & comparison",
        ],
        ctaLabel: "Explore Academia",
      });
    }

    if (useCaseConfig.tracks.industry) {
      list.push({
        id: "industry",
        title: "Industry Track",
        tagline:
          "Keep every internship and full-time application moving from saved lead to offer.",
        href: "/industry",
        icon: Briefcase,
        accentClass: "text-industry bg-industry/15 border-industry/25",
        highlights: [
          "Pipeline board & season flow",
          "Job board discovery & shortlist",
          "OA, interview & follow-up dates",
        ],
        ctaLabel: "Explore Industry",
      });
    }

    list.push(
      {
        id: "notes",
        title: "Notes & Log",
        tagline:
          "A tiny decision diary — jot down why you dropped a program, changed a tier, or got a callback.",
        href: "/notes",
        icon: FileText,
        accentClass: "text-blue-500 bg-blue-500/15 border-blue-500/25",
        highlights: [
          "Timestamped changelog",
          "Decision vs. general notes",
          "Easy edit & filter",
        ],
        ctaLabel: "Open Notes",
      },
      {
        id: "contacts",
        title: "Contacts",
        tagline:
          useCaseConfig.tracks.academia && useCaseConfig.tracks.industry
            ? "Everyone in your corner — professors, recommenders, alumni, and recruiters."
            : useCaseConfig.tracks.academia
            ? "Your academic circle — professors, PIs, recommenders, and alumni."
            : "Your hiring network — recruiters, HR contacts, and warm alumni intros.",
        href: "/contacts",
        icon: Users,
        accentClass: "text-cyan-500 bg-cyan-500/15 border-cyan-500/25",
        highlights: [
          "Star key people",
          "Filter by school or company",
          "Quick role toggle pills",
        ],
        ctaLabel: "Open Contacts",
      },
      {
        id: "documents",
        title: "Documents",
        tagline: useCaseConfig.tracks.academia
          ? "One tidy shelf for CVs, master SOP templates, transcripts, and test reports."
          : "One tidy shelf for your CV versions, cover letters, and portfolio links.",
        href: "/documents",
        icon: FileText,
        accentClass: "text-violet-400 bg-violet-500/15 border-violet-500/25",
        highlights: useCaseConfig.tracks.academia
          ? ["Versioned CVs", "Master SOP library", "Transcripts & score reports"]
          : ["Versioned CVs", "Cover letters", "Portfolio & referral links"],
        ctaLabel: "Open Documents",
      }
    );

    if (useCaseConfig.showCommunity) {
      list.push({
        id: "community",
        title: "Community",
        tagline:
          "Peek at crowdsourced admission timelines, interview waves, and shared program boards.",
        href: "/communities",
        icon: Globe2,
        accentClass: "text-academia bg-academia/15 border-academia/25",
        highlights: [
          "Public wave timelines",
          "Applicant polls & stats",
          "Add straight to shortlist",
        ],
        ctaLabel: "Browse Community",
      });
    }

    list.push({
      id: "settings",
      title: "Settings",
      tagline:
        "Invite your counselor or job agent, import CSVs, plug in AI keys, or export your data anytime.",
      href: "/settings",
      icon: Settings,
      accentClass: "text-amber-400 bg-amber-500/15 border-amber-500/25",
      highlights: [
        "Counselors & access invites",
        "CSV import & full export",
        "BYOK AI & browser extension",
      ],
      ctaLabel: "Open Settings",
    });

    return list;
  }, [useCaseConfig, isCohortMode]);

  const safeIndex = Math.min(stepIndex, Math.max(steps.length - 1, 0));
  const currentStep = steps[safeIndex];
  const activeTargetId = isOpen && currentStep ? currentStep.id : null;

  const openTour = useCallback(
    (startId?: TourTargetId) => {
      if (startId) {
        const idx = steps.findIndex((s) => s.id === startId);
        setStepIndex(idx >= 0 ? idx : 0);
      } else {
        setStepIndex(0);
      }
      setIsOpen(true);
    },
    [steps]
  );

  const closeTour = useCallback(() => {
    setIsOpen(false);
    setSpotlightRect(null);
  }, []);

  // Measure the highlighted sidebar element smoothly
  useEffect(() => {
    if (!isOpen || !activeTargetId) return;

    const updateRect = () => {
      const el = document.querySelector(
        `[data-tour-id="${activeTargetId}"]`
      ) as HTMLElement | null;
      if (!el) {
        setSpotlightRect(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        setSpotlightRect(null);
        return;
      }
      setSpotlightRect({
        top: rect.top - 4,
        left: rect.left - 4,
        width: rect.width + 8,
        height: rect.height + 8,
      });
    };

    const raf = window.requestAnimationFrame(updateRect);
    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
    };
  }, [isOpen, activeTargetId]);

  // Keyboard navigation (← / → / Esc)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeTour();
      } else if (e.key === "ArrowRight") {
        setStepIndex((i) => Math.min(i + 1, steps.length - 1));
      } else if (e.key === "ArrowLeft") {
        setStepIndex((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, steps.length, closeTour]);

  const contextValue = useMemo<FeatureTourContextValue>(
    () => ({ isOpen, activeTargetId, openTour, closeTour }),
    [isOpen, activeTargetId, openTour, closeTour]
  );

  const Icon = currentStep?.icon ?? Sparkles;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;

  // Position the floating card cleanly beside the sidebar on desktop, bottom-centered on mobile
  const cardTop = spotlightRect
    ? Math.min(
        Math.max(spotlightRect.top - 12, 16),
        typeof window !== "undefined" ? window.innerHeight - 310 : 400
      )
    : undefined;

  return (
    <FeatureTourContext.Provider value={contextValue}>
      {children}

      {isOpen && currentStep && (
        <>
          {/* Soft, lightweight spotlight ring on the active sidebar section */}
          {spotlightRect && (
            <div
              className="fixed z-60 pointer-events-none rounded-lg border-2 border-primary shadow-[0_0_0_4px_rgba(99,102,241,0.18)] transition-all duration-200 ease-out"
              style={{
                top: spotlightRect.top,
                left: spotlightRect.left,
                width: spotlightRect.width,
                height: spotlightRect.height,
              }}
            />
          )}

          {/* Subtle tap-outside backdrop (light — keeps the app visible!) */}
          <div
            className="fixed inset-0 z-50 bg-background/25 backdrop-blur-[1px]"
            onClick={closeTour}
            aria-hidden="true"
          />

          {/* Compact Playful Floating Guide Card */}
          <div
            role="dialog"
            aria-label="Launchpad feature tour"
            className={cn(
              "fixed z-70 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-border/80 bg-card/98 p-5 shadow-2xl space-y-4 transition-all duration-200 ease-out",
              "left-4 bottom-4 md:bottom-auto md:left-[272px]"
            )}
            style={
              spotlightRect && cardTop !== undefined
                ? { top: `${cardTop}px` }
                : { bottom: "24px" }
            }
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={cn(
                    "h-10 w-10 rounded-xl border flex items-center justify-center shrink-0",
                    currentStep.accentClass
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-foreground truncate">
                      {currentStep.title}
                    </h3>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border/60 shrink-0">
                      {safeIndex + 1}/{steps.length}
                    </span>
                  </div>
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                    <Compass className="h-3 w-3 text-primary" />
                    <span>Quick tour</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={closeTour}
                className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors shrink-0"
                aria-label="Close guide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <p className="text-xs text-muted-foreground leading-relaxed">
              {currentStep.tagline}
            </p>

            {/* Tiny Scannable Chips */}
            <div className="flex flex-wrap gap-1.5">
              {currentStep.highlights.map((item) => (
                <span
                  key={item}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-secondary/70 text-foreground/90 border border-border/50"
                >
                  {item}
                </span>
              ))}
            </div>

            {/* Quick Jump */}
            {currentStep.id !== "switcher" && (
              <button
                type="button"
                onClick={() => router.push(currentStep.href)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                {currentStep.ctaLabel}
                <ExternalLink className="h-3 w-3" />
              </button>
            )}

            {/* Dot Stepper + Prev / Next */}
            <div className="pt-3 border-t border-border/50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {steps.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStepIndex(idx)}
                    title={s.title}
                    aria-label={`Go to ${s.title}`}
                    className={cn(
                      "h-1.5 rounded-full transition-all cursor-pointer",
                      idx === safeIndex
                        ? "w-4 bg-primary"
                        : "w-1.5 bg-border hover:bg-muted-foreground"
                    )}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {!isFirst && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setStepIndex((i) => Math.max(i - 1, 0))}
                    className="h-7 px-2 text-xs gap-1"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    Back
                  </Button>
                )}
                {isLast ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={closeTour}
                    className="h-7 px-3 text-xs gap-1"
                  >
                    <Sparkles className="h-3 w-3" />
                    All set!
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      setStepIndex((i) => Math.min(i + 1, steps.length - 1))
                    }
                    className="h-7 px-3 text-xs gap-1"
                  >
                    Next
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </FeatureTourContext.Provider>
  );
}

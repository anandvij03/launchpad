"use client";

import { useState } from "react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import {
  ENABLED_TRACKS_LABELS,
  USE_CASE_CONFIGS,
  USE_CASE_ORDER,
  type EnabledTracks,
  type UseCase,
} from "@/lib/useCaseConfig";
import { cn } from "@/lib/utils";
import { useFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  Briefcase,
  CheckCircle2,
  Compass,
  GraduationCap,
  Loader2,
  User,
} from "lucide-react";

const USE_CASE_ICONS: Record<UseCase, typeof User> = {
  personal: User,
  admissions_counselor: GraduationCap,
  job_agent: Briefcase,
  career_counselor: Compass,
};

/**
 * Minimal read-only account mode summary for Settings.
 * The full onboarding wizard runs on first setup; this only keeps a subtle
 * "Change" dialog in case someone picks the wrong mode or wants to adjust tracks.
 */
export function UseCaseSection() {
  const { toast } = useFeedback();
  const {
    useCase,
    enabledTracks,
    useCaseConfig,
    setUseCase,
    isProfileLoading,
  } = useWorkspace();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const Icon = USE_CASE_ICONS[useCase];

  const handleSelect = async (nextId: UseCase, nextTracks?: EnabledTracks) => {
    const targetTracks: EnabledTracks =
      nextId === "personal"
        ? nextTracks ?? enabledTracks
        : nextId === "admissions_counselor"
        ? "academia"
        : nextId === "job_agent"
        ? "industry"
        : "both";

    if (nextId === useCase && targetTracks === enabledTracks) {
      setDialogOpen(false);
      return;
    }

    setSaving(true);
    try {
      await setUseCase(nextId, undefined, targetTracks);
      setDialogOpen(false);
      toast.success(
        nextId === "personal"
          ? `Updated to Personal (${ENABLED_TRACKS_LABELS[targetTracks]}).`
          : `Updated account type to ${USE_CASE_CONFIGS[nextId].label}.`
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to update account type.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="bg-card border border-border/70 rounded-xl px-5 py-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-secondary border border-border/60 flex items-center justify-center text-muted-foreground shrink-0">
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-muted-foreground">
                Account Type:
              </span>
              <span className="text-sm font-semibold text-foreground">
                {isProfileLoading ? "Loading..." : useCaseConfig.label}
              </span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border/60">
                {useCase === "personal"
                  ? ENABLED_TRACKS_LABELS[enabledTracks]
                  : useCaseConfig.subtitle}
              </span>
            </div>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isProfileLoading}
          onClick={() => setDialogOpen(true)}
          className="text-xs text-muted-foreground hover:text-foreground self-start sm:self-auto"
        >
          Change
        </Button>
      </div>

      <Dialog
        open={dialogOpen}
        onClose={() => {
          if (!saving) setDialogOpen(false);
        }}
        title="Change Account Type"
        description="Selected during onboarding. Your data is never deleted if you switch."
      >
        <div className="space-y-2.5 pt-2">
          {USE_CASE_ORDER.map((id) => {
            const cfg = USE_CASE_CONFIGS[id];
            const ItemIcon = USE_CASE_ICONS[id];
            const isActive = useCase === id;

            return (
              <div
                key={id}
                className={cn(
                  "rounded-lg border p-3 transition-colors space-y-2.5",
                  isActive
                    ? "border-primary bg-primary/8"
                    : "border-border/70 bg-background/50 hover:bg-secondary/40"
                )}
              >
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void handleSelect(
                      id,
                      id === "personal" ? enabledTracks : undefined
                    )
                  }
                  className="w-full text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        "h-8 w-8 rounded-md flex items-center justify-center border shrink-0",
                        isActive
                          ? "bg-primary/15 border-primary/30 text-primary"
                          : "bg-secondary border-border/60 text-muted-foreground"
                      )}
                    >
                      <ItemIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground leading-tight">
                        {cfg.label}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {cfg.subtitle}
                      </div>
                    </div>
                  </div>
                  {saving && isActive ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                  ) : isActive ? (
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  ) : null}
                </button>

                {id === "personal" && isActive && (
                  <div className="flex flex-wrap gap-1.5 pl-11 pt-0.5">
                    {(["both", "academia", "industry"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSelect("personal", t)}
                        className={cn(
                          "px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer",
                          enabledTracks === t
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-background text-muted-foreground border-border/60 hover:text-foreground"
                        )}
                      >
                        {ENABLED_TRACKS_LABELS[t]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Dialog>
    </>
  );
}

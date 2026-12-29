"use client";

import { useState } from "react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  useWorkspace,
  useWorkspaceMutation,
} from "@/components/providers/WorkspaceProvider";
import {
  USE_CASE_CONFIGS,
  USE_CASE_ORDER,
  type AdvisorType,
  type EnabledTracks,
  type UseCase,
} from "@/lib/useCaseConfig";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  GraduationCap,
  Layers,
  Loader2,
  LogOut,
  Plus,
  User,
  UserPlus,
  X,
} from "lucide-react";

const USE_CASE_ICONS: Record<UseCase, typeof User> = {
  personal: User,
  admissions_counselor: GraduationCap,
  job_agent: Briefcase,
  career_counselor: Compass,
};

const TRACK_OPTIONS: Array<{
  id: EnabledTracks;
  title: string;
  description: string;
  icon: typeof Layers;
  accent: string;
}> = [
  {
    id: "both",
    title: "Grad school & jobs",
    description:
      "Track university applications alongside internships and full-time roles.",
    icon: Layers,
    accent: "text-primary bg-primary/15 border-primary/30",
  },
  {
    id: "academia",
    title: "Grad school only",
    description:
      "Focus on MS/PhD shortlists, SOP drafts, LORs, exams, and scholarships.",
    icon: GraduationCap,
    accent: "text-academia bg-academia/15 border-academia/30",
  },
  {
    id: "industry",
    title: "Jobs & internships only",
    description:
      "Focus on role discovery, applications, assessments, interviews, and offers.",
    icon: Briefcase,
    accent: "text-industry bg-industry/15 border-industry/30",
  },
];

export function UseCaseOnboardingGate({
  onComplete,
}: {
  onComplete?: (selected: UseCase) => void;
}) {
  const { activeWorkspaceId, setUseCase } = useWorkspace();
  const { user, signOut } = useAuth();
  const saveUserSettings = useWorkspaceMutation(api.ai.saveUserSettings);
  const addOrUpdateMember = useMutation(
    api.workspaces.addOrUpdateWhitelistMember
  );

  const defaultFullName = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  const [stepIndex, setStepIndex] = useState(0);
  const [selectedUseCase, setSelectedUseCase] = useState<UseCase>("personal");
  const [enabledTracks, setEnabledTracks] = useState<EnabledTracks>("both");
  const [fullName, setFullName] = useState(defaultFullName);
  const [keywordInput, setKeywordInput] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [interests, setInterests] = useState("");
  const [advisorEmail, setAdvisorEmail] = useState("");
  const [advisorType, setAdvisorType] = useState<AdvisorType>(
    "admissions_counselor"
  );
  const [advisorRole, setAdvisorRole] = useState<"editor" | "viewer">("editor");
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPersonal = selectedUseCase === "personal";
  const selectedCfg = USE_CASE_CONFIGS[selectedUseCase];
  const totalSteps = isPersonal ? 4 : 3;

  const effectiveTracks: EnabledTracks = isPersonal
    ? enabledTracks
    : selectedUseCase === "admissions_counselor"
    ? "academia"
    : selectedUseCase === "job_agent"
    ? "industry"
    : "both";

  const showAcademiaFields = effectiveTracks !== "industry";
  const showIndustryFields = effectiveTracks !== "academia";

  const handleAddKeyword = () => {
    const trimmed = keywordInput.trim();
    if (!trimmed || keywords.includes(trimmed)) return;
    setKeywords((prev) => [...prev, trimmed]);
    setKeywordInput("");
  };

  const handleCopyEmail = () => {
    if (!user?.email) return;
    navigator.clipboard?.writeText(user.email);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1600);
  };

  const handleNext = () => {
    setError(null);
    if (stepIndex === 0 && isPersonal) {
      // Align default advisor type nicely with chosen tracks later
      setStepIndex(1);
      return;
    }
    if (stepIndex === 1 && isPersonal) {
      if (enabledTracks === "academia") setAdvisorType("admissions_counselor");
      else if (enabledTracks === "industry") setAdvisorType("job_agent");
      else setAdvisorType("career_counselor");
    }
    setStepIndex((prev) => Math.min(prev + 1, totalSteps - 1));
  };

  const handleBack = () => {
    setError(null);
    setStepIndex((prev) => Math.max(prev - 1, 0));
  };

  const handleFinish = async (skipAdvisorInvite = false) => {
    if (isSaving) return;
    setIsSaving(true);
    setError(null);

    try {
      // 1. Optional profile & keywords (non-blocking if workspace still initializing)
      if (
        activeWorkspaceId &&
        (fullName.trim() || keywords.length > 0 || interests.trim())
      ) {
        await saveUserSettings({
          full_name: fullName.trim() || undefined,
          email: user?.email || undefined,
          profile_keywords: keywords,
          research_interests: interests.trim() || undefined,
        });
      }

      // 2. Optional advisor invitation on final step for personal accounts
      if (
        isPersonal &&
        !skipAdvisorInvite &&
        advisorEmail.trim() &&
        activeWorkspaceId
      ) {
        try {
          await addOrUpdateMember({
            workspaceId: activeWorkspaceId,
            email: advisorEmail.trim(),
            role: advisorRole,
            advisor_type: advisorType,
          });
        } catch (innerErr: any) {
          const msg = String(innerErr?.message || "");
          if (msg.includes("ArgumentValidationError") && msg.includes("advisor_type")) {
            await addOrUpdateMember({
              workspaceId: activeWorkspaceId,
              email: advisorEmail.trim(),
              role: advisorRole,
            });
          } else {
            throw innerErr;
          }
        }
      }

      // 3. Persist use case, track preference & mark onboarding complete
      await setUseCase(selectedUseCase, undefined, effectiveTracks);
      onComplete?.(selectedUseCase);
    } catch (err: any) {
      setError(
        err?.message || "Could not finish setup. Please try again."
      );
      setIsSaving(false);
    }
  };

  const stepMeta = (() => {
    if (stepIndex === 0) {
      return {
        title: "How will you use Launchpad?",
        description:
          "We'll tailor your navigation, dashboards, and workspace views to fit how you work.",
      };
    }
    if (stepIndex === 1 && isPersonal) {
      return {
        title: "What are you tracking?",
        description:
          "Pick the tracks you want to see right now. You can adjust this later in Account Settings.",
      };
    }
    if (stepIndex === 1 && !isPersonal) {
      return {
        title: `Connect your ${selectedCfg.terms.clientPlural.toLowerCase()}`,
        description: `Each ${selectedCfg.terms.clientSingular.toLowerCase()} keeps ownership of their data and invites you to view or edit.`,
      };
    }
    if (stepIndex === 2) {
      return {
        title: "Set up your profile",
        description: isPersonal
          ? "Optional details that help personalize recommendations and show your name if you share access."
          : `Optional — your name helps ${selectedCfg.terms.clientPlural.toLowerCase()} recognize you when they collaborate with you.`,
      };
    }
    return {
      title: "Working with a counselor or agent?",
      description:
        "Optionally invite someone now so they can follow your progress or help review your applications.",
    };
  })();

  const isLastStep = stepIndex === totalSteps - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-background">
      <div className="w-full max-w-2xl rounded-2xl border border-border/70 bg-card p-6 sm:p-8 shadow-2xl space-y-6 my-auto">
        {/* Header & Progress */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <BrandLogo size="sm" />
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border border-border/70 bg-secondary/50 text-muted-foreground">
              Step {stepIndex + 1} of {totalSteps}
            </span>
          </div>

          {/* Progress Bars */}
          <div className="flex gap-1.5">
            {Array.from({ length: totalSteps }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors",
                  i <= stepIndex ? "bg-primary" : "bg-secondary"
                )}
              />
            ))}
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              {stepMeta.title}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {stepMeta.description}
            </p>
          </div>
        </div>

        {/* STEP 1: Role Selection */}
        {stepIndex === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {USE_CASE_ORDER.map((id) => {
              const cfg = USE_CASE_CONFIGS[id];
              const Icon = USE_CASE_ICONS[id];
              const isSelected = selectedUseCase === id;

              return (
                <button
                  key={id}
                  type="button"
                  disabled={isSaving}
                  onClick={() => setSelectedUseCase(id)}
                  className={cn(
                    "text-left rounded-xl border p-4 transition-all flex flex-col gap-2.5 cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary/8 ring-1 ring-primary/40 shadow-sm"
                      : "border-border/70 bg-background/50 hover:border-border hover:bg-secondary/35"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={cn(
                          "h-9 w-9 rounded-lg flex items-center justify-center border shrink-0 transition-colors",
                          isSelected
                            ? "bg-primary/15 border-primary/30 text-primary"
                            : "bg-secondary border-border/60 text-muted-foreground"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-foreground leading-tight">
                          {cfg.label}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {cfg.subtitle}
                        </div>
                      </div>
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {cfg.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-0.5 mt-auto">
                    {cfg.tracks.academia && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-academia/10 text-academia border border-academia/20">
                        Academia
                      </span>
                    )}
                    {cfg.tracks.industry && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-industry/10 text-industry border border-industry/20">
                        Industry
                      </span>
                    )}
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border/60">
                      {cfg.isMultiClient
                        ? `Multiple ${cfg.terms.clientPlural}`
                        : "Single Workspace"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* STEP 2 (Personal): Track Focus */}
        {stepIndex === 1 && isPersonal && (
          <div className="space-y-3">
            {TRACK_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = enabledTracks === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEnabledTracks(opt.id)}
                  className={cn(
                    "w-full text-left rounded-xl border p-4 transition-all flex items-center justify-between gap-4 cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary/8 ring-1 ring-primary/40 shadow-sm"
                      : "border-border/70 bg-background/50 hover:border-border hover:bg-secondary/35"
                  )}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={cn(
                        "h-10 w-10 rounded-lg border flex items-center justify-center shrink-0",
                        opt.accent
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground">
                        {opt.title}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                        {opt.description}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* STEP 2 (Advisor): How clients link their account */}
        {stepIndex === 1 && !isPersonal && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border/70 bg-background/60 p-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Share this email with your {selectedCfg.terms.clientPlural.toLowerCase()}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 rounded-lg border border-border/60 bg-secondary/40 px-3 py-2 text-sm font-medium text-foreground truncate">
                  {user?.email || "Your Launchpad email"}
                </div>
                {user?.email && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyEmail}
                    className="h-9 text-xs shrink-0 gap-1.5"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                )}
              </div>
              <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal list-inside pt-1">
                <li>
                  Your {selectedCfg.terms.clientSingular.toLowerCase()} signs into their own Launchpad account.
                </li>
                <li>
                  They open <strong>Settings → Counselors, Advisors &amp; Access</strong>.
                </li>
                <li>
                  They invite your email as <strong>{selectedCfg.label}</strong> (Editor or Read-Only).
                </li>
                <li>
                  Once added, their name and progress appear automatically in your <strong>{selectedCfg.terms.clientPlural}</strong> dashboard.
                </li>
              </ol>
            </div>
          </div>
        )}

        {/* STEP 3: Profile & Focus */}
        {stepIndex === 2 && (
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
                Full Name
              </label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Priya Sharma"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Shown on shared views and recommender links instead of a generic workspace label.
              </p>
            </div>

            {isPersonal && (
              <>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
                    Target Fields / Keywords{" "}
                    <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={keywordInput}
                      onChange={(e) => setKeywordInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddKeyword();
                        }
                      }}
                      placeholder={
                        showAcademiaFields && !showIndustryFields
                          ? "e.g. Machine Learning, Fall 2027, MS CS..."
                          : !showAcademiaFields && showIndustryFields
                          ? "e.g. Backend, React, Product Management..."
                          : "e.g. Robotics, MS CS, SWE Internships..."
                      }
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleAddKeyword}
                      className="shrink-0"
                    >
                      <Plus className="h-4 w-4 mr-1" /> Add
                    </Button>
                  </div>
                  {keywords.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {keywords.map((kw) => (
                        <span
                          key={kw}
                          className="inline-flex items-center gap-1 bg-primary/10 text-primary px-2.5 py-1 rounded-full text-xs font-medium"
                        >
                          {kw}
                          <button
                            type="button"
                            onClick={() =>
                              setKeywords((prev) =>
                                prev.filter((item) => item !== kw)
                              )
                            }
                            className="hover:bg-primary/20 rounded-full p-0.5"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
                    Goals &amp; Interests{" "}
                    <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <Textarea
                    value={interests}
                    onChange={(e) => setInterests(e.target.value)}
                    placeholder={
                      showAcademiaFields && !showIndustryFields
                        ? "Target degree level, intake term, research areas..."
                        : !showAcademiaFields && showIndustryFields
                        ? "Target roles, preferred locations, start window..."
                        : "Target grad programs, research areas, or job roles..."
                    }
                    className="min-h-[88px]"
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 4 (Personal): Optional Counselor / Agent Invite */}
        {stepIndex === 3 && isPersonal && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border/70 bg-background/60 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <UserPlus className="h-4 w-4 text-primary" />
                Invite an advisor (optional)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <Input
                  type="email"
                  placeholder="counselor@example.com"
                  value={advisorEmail}
                  onChange={(e) => setAdvisorEmail(e.target.value)}
                  className="sm:col-span-6"
                />
                <select
                  value={advisorType}
                  onChange={(e) =>
                    setAdvisorType(e.target.value as AdvisorType)
                  }
                  className="sm:col-span-3 h-9 rounded-md border border-input bg-secondary/50 px-2.5 text-xs text-foreground"
                >
                  <option value="admissions_counselor">
                    Admissions Counselor
                  </option>
                  <option value="job_agent">Job Agent</option>
                  <option value="career_counselor">Career Counselor</option>
                  <option value="collaborator">Collaborator</option>
                </select>
                <select
                  value={advisorRole}
                  onChange={(e) =>
                    setAdvisorRole(e.target.value as "editor" | "viewer")
                  }
                  className="sm:col-span-3 h-9 rounded-md border border-input bg-secondary/50 px-2.5 text-xs text-foreground"
                >
                  <option value="editor">Can Edit</option>
                  <option value="viewer">Read-Only</option>
                </select>
              </div>
              <p className="text-[11px] text-muted-foreground">
                You can always add or revoke advisors later under{" "}
                <strong>Settings → Counselors, Advisors &amp; Access</strong>.
              </p>
            </div>
          </div>
        )}

        {error && (
          <p className="text-xs text-destructive bg-destructive/10 border border-destructive/25 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/50">
          <div className="flex items-center gap-3">
            {stepIndex > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSaving}
                onClick={handleBack}
                className="text-xs gap-1"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
            ) : (
              <button
                type="button"
                disabled={isSaving}
                onClick={() =>
                  void signOut({ returnTo: `${window.location.origin}/` })
                }
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isLastStep && isPersonal && !advisorEmail.trim() && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSaving}
                onClick={() => void handleFinish(true)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Skip &amp; Finish
              </Button>
            )}

            {isLastStep ? (
              <Button
                type="button"
                disabled={isSaving}
                onClick={() => void handleFinish(false)}
                className="px-5 text-xs sm:text-sm gap-1.5"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Setting up...
                  </>
                ) : (
                  <>
                    {isPersonal && advisorEmail.trim()
                      ? "Invite & Finish"
                      : "Enter Launchpad"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={isSaving}
                onClick={handleNext}
                className="px-5 text-xs sm:text-sm gap-1.5"
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

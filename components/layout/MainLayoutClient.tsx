"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { WorkspaceProvider, useWorkspace } from "@/components/providers/WorkspaceProvider";
import { FeatureTourProvider } from "@/components/help/FeatureTour";
import { PublicLandingView } from "@/components/auth/PublicLandingView";
import { UseCaseOnboardingGate } from "@/components/onboarding/UseCaseOnboardingGate";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/button";
import { getBlockedTrackForPath } from "@/lib/useCaseConfig";

function MainWorkspaceGate({ children }: { children: React.ReactNode }) {
  const {
    authError,
    authErrorDetails,
    activeWorkspace,
    activeWorkspaceId,
    useCaseConfig,
    viewScope,
    isProfileLoading,
    hasCompletedOnboarding,
    isLoading,
    isRetrying,
    retryWorkspaceInit,
  } = useWorkspace();
  const pathname = usePathname();
  const { signOut } = useAuth();
  const acceptPolicies = useMutation(api.workspaces.acceptWorkspacePolicies);

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedAiSafety, setAcceptedAiSafety] = useState(false);
  const [isSavingConsent, setIsSavingConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  if (authError && !activeWorkspaceId) {
    const title = authErrorDetails?.title || "Unable to verify your session";
    const diagnostic = authErrorDetails?.diagnostic;

    return (
      <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto bg-radial from-primary/5 via-background to-background">
        <div className="max-w-md w-full rounded-2xl border border-border/70 bg-card/95 p-6 sm:p-7 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <BrandLogo size="sm" />
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-400">
              Session paused
            </span>
          </div>

          <div className="flex items-start gap-3.5 pt-1">
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0">
              <ShieldAlert className="h-5 w-5 text-amber-400" />
            </div>
            <div className="space-y-1.5 min-w-0">
              <h2 className="text-base font-semibold text-foreground tracking-tight">
                {title}
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {authError}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <Button
              type="button"
              size="sm"
              disabled={isRetrying}
              onClick={retryWorkspaceInit}
              className="flex-1 h-9 text-xs gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRetrying ? "animate-spin" : ""}`}
              />
              {isRetrying ? "Refreshing session..." : "Refresh Session"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRetrying}
              onClick={() => signOut({ returnTo: `${window.location.origin}/sign-in` })}
              className="flex-1 h-9 text-xs gap-1.5"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In Again
            </Button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border/50">
            <button
              type="button"
              onClick={() => signOut({ returnTo: `${window.location.origin}/` })}
              className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            >
              <LogOut className="h-3 w-3" />
              Sign out to home
            </button>

            {diagnostic && (
              <button
                type="button"
                onClick={() => setShowDiagnostics((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
              >
                <span>Technical details</span>
                {showDiagnostics ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
            )}
          </div>

          {showDiagnostics && diagnostic && (
            <div className="rounded-lg border border-border/60 bg-background/70 px-3 py-2.5 text-[11px] font-mono text-muted-foreground break-all leading-relaxed">
              {diagnostic}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Enforce clickwrap consent for newly provisioned personal workspaces (e.g., first-time OAuth via /sign-in)
  if (!isLoading && activeWorkspace?.isPersonal && !activeWorkspace.terms_accepted_at) {
    const handleAccept = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!acceptedTerms || !acceptedAiSafety) return;
      setIsSavingConsent(true);
      setConsentError(null);
      try {
        await acceptPolicies({
          workspaceId: activeWorkspace._id,
          policyVersion: "2026-12-11",
        });
      } catch (err: any) {
        setConsentError(err?.message || "Failed to record policy acceptance.");
      } finally {
        setIsSavingConsent(false);
      }
    };

    return (
      <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
        <form
          onSubmit={handleAccept}
          className="max-w-lg w-full rounded-2xl border border-border/70 bg-card p-6 sm:p-7 space-y-5 shadow-xl"
        >
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/25 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5 text-primary" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                Review &amp; Accept Launchpad Policies
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Before entering your workspace, please confirm the agreements below.
              </p>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border/60 bg-background/50 p-4">
            <label
              htmlFor="gate-policy-consent"
              className="flex items-start gap-2.5 text-xs text-muted-foreground leading-relaxed cursor-pointer select-none"
            >
              <input
                id="gate-policy-consent"
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                disabled={isSavingConsent}
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0 cursor-pointer"
              />
              <span>
                I am at least 18 years old and agree to the{" "}
                <Link
                  href="/terms"
                  target="_blank"
                  className="text-foreground font-medium underline underline-offset-4 hover:text-primary"
                >
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  className="text-foreground font-medium underline underline-offset-4 hover:text-primary"
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <label
              htmlFor="gate-ai-safety-consent"
              className="flex items-start gap-2.5 text-xs text-muted-foreground leading-relaxed cursor-pointer select-none pt-2.5 border-t border-border/40"
            >
              <input
                id="gate-ai-safety-consent"
                type="checkbox"
                checked={acceptedAiSafety}
                onChange={(e) => setAcceptedAiSafety(e.target.checked)}
                disabled={isSavingConsent}
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0 cursor-pointer"
              />
              <span>
                I understand optional AI features are advisory only, application deadlines must be verified independently, and I will not store portal passwords or government IDs in Launchpad.
              </span>
            </label>
          </div>

          {consentError && (
            <p className="text-xs text-destructive">{consentError}</p>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSavingConsent}
              onClick={() => signOut({ returnTo: `${window.location.origin}/` })}
              className="text-xs text-muted-foreground"
            >
              Sign Out
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSavingConsent || !acceptedTerms || !acceptedAiSafety}
              className="text-xs px-5"
            >
              {isSavingConsent ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Saving...
                </>
              ) : (
                "Accept & Continue"
              )}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  // Show one-time use-case onboarding right after policy consent
  if (!isLoading && !isProfileLoading && !hasCompletedOnboarding) {
    return <UseCaseOnboardingGate />;
  }

  const blockedTrack =
    !isProfileLoading && pathname
      ? getBlockedTrackForPath(pathname, useCaseConfig)
      : null;

  if (blockedTrack) {
    const trackLabel = blockedTrack === "industry" ? "Industry Track" : "Academia Track";
    return (
      <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto bg-background">
        <div className="max-w-md w-full rounded-2xl border border-border/70 bg-card p-6 sm:p-7 space-y-5 shadow-sm text-center">
          <div className="h-11 w-11 rounded-xl bg-secondary/70 border border-border/60 flex items-center justify-center mx-auto">
            <EyeOff className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-foreground tracking-tight">
              {trackLabel} is hidden in {useCaseConfig.label} view
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Your {useCaseConfig.label} setup only shows{" "}
              {useCaseConfig.tracks.academia ? "Academia" : "Industry"} tools.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <Link href="/">
              <Button size="sm" className="text-xs">
                Back to{" "}
                {useCaseConfig.isMultiClient && viewScope === "cohort"
                  ? useCaseConfig.navLabels.home
                  : "Today"}
              </Button>
            </Link>
            <Link href="/settings">
              <Button variant="outline" size="sm" className="text-xs">
                Account Settings
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function MainLayoutClient({
  children,
  initialAuthenticated,
}: {
  children: React.ReactNode;
  initialAuthenticated: boolean;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isHome = pathname === "/";

  useEffect(() => {
    if (!loading && !user && !isHome) {
      router.replace(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`);
    }
  }, [loading, user, isHome, router, pathname]);

  // Public homepage view for unauthenticated visitors on "/" (no login redirect)
  if (isHome && ((!loading && !user) || (loading && !initialAuthenticated))) {
    return <PublicLandingView />;
  }

  if (loading || !user) {
    return (
      <div className="h-dvh w-full flex items-center justify-center bg-background text-muted-foreground gap-2.5 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Verifying session...</span>
      </div>
    );
  }

  return (
    <WorkspaceProvider>
      <FeatureTourProvider>
        <div className="flex flex-col md:flex-row h-dvh bg-background">
          <Sidebar />
          <main className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col">
            <MainWorkspaceGate>{children}</MainWorkspaceGate>
          </main>
        </div>
      </FeatureTourProvider>
    </WorkspaceProvider>
  );
}

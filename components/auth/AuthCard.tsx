"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, resolveSafeReturnPath } from "@/lib/utils";

export interface AuthCardProps {
  mode: "sign-in" | "sign-up";
  onModeChange?: (mode: "sign-in" | "sign-up") => void;
  redirectUrl?: string;
  initialError?: string;
  initialDeleted?: boolean;
  embedded?: boolean;
}

type EmailMethod = "password" | "magic";
type AuthStep =
  | "form"
  | "magic-verify"
  | "email-verification"
  | "radar-challenge"
  | "forgot-password";

const POLICY_VERSION = "2026-12-11";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.3 7.3l3.2 2.3C7.4 7.5 9.5 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 8.2 2.2 4.9 4.3 3.3 7.3z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.8c2.6 0 4.8-.9 6.4-2.3l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.7-1.7-5.5-4.1l-3.2 2.5C4.9 19.6 8.2 21.8 12 21.8z"
      />
      <path
        fill="#4285F4"
        d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.3-1 2.4-2.1 3.1l3 2.5c1.8-1.6 3.1-4.1 3.1-7.9z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.36 6.84 9.71.5.09.68-.22.68-.49 0-.24-.01-1.05-.01-1.9-2.78.62-3.37-1.2-3.37-1.2-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.38 9.38 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.81 0 .27.18.59.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2z" />
    </svg>
  );
}

export function AuthCard({
  mode,
  onModeChange,
  redirectUrl,
  initialError,
  initialDeleted,
  embedded = false,
}: AuthCardProps) {
  const isSignUp = mode === "sign-up";

  const [emailMethod, setEmailMethod] = useState<EmailMethod>("password");
  const [step, setStep] = useState<AuthStep>("form");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const [acceptedAiAndSafety, setAcceptedAiAndSafety] = useState(false);

  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [radarChallengeId, setRadarChallengeId] = useState<string | null>(null);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"GoogleOAuth" | "GitHubOAuth" | null>(null);
  const [error, setError] = useState<string | null>(initialError || null);
  const [notice, setNotice] = useState<string | null>(
    initialDeleted
      ? "Your workspace data and Launchpad account have been permanently deleted."
      : null
  );
  const [showAuthkitFallback, setShowAuthkitFallback] = useState(false);

  const safeRedirectParam = redirectUrl
    ? resolveSafeReturnPath(redirectUrl)
    : undefined;

  const recordPendingConsent = () => {
    try {
      localStorage.setItem("launchpad_pending_consent_v", POLICY_VERSION);
    } catch {
      // ignore storage errors
    }
  };

  const ensureSignUpConsent = () => {
    if (!isSignUp) return true;
    if (!acceptedPolicies || !acceptedAiAndSafety) {
      setError("Please check both required acknowledgments before creating your account.");
      return false;
    }
    recordPendingConsent();
    return true;
  };

  const buildOAuthHref = (provider?: "GoogleOAuth" | "GitHubOAuth") => {
    const params = new URLSearchParams();
    if (provider) {
      params.set("provider", provider);
    } else {
      params.set("mode", mode);
    }
    if (email.trim()) {
      params.set("email", email.trim());
    }
    if (safeRedirectParam) {
      params.set("redirect_url", safeRedirectParam);
    }
    return `/api/auth/login?${params.toString()}`;
  };

  const handleOAuthClick = (provider: "GoogleOAuth" | "GitHubOAuth") => {
    if (!ensureSignUpConsent()) return;
    setError(null);
    setOauthLoading(provider);
    window.location.assign(buildOAuthHref(provider));
  };

  const switchMethod = (method: EmailMethod) => {
    setEmailMethod(method);
    setStep("form");
    setCode("");
    setError(null);
    setNotice(null);
    setShowAuthkitFallback(false);
  };

  const resetToForm = () => {
    setStep("form");
    setCode("");
    setPendingToken(null);
    setRadarChallengeId(null);
    setPendingUserId(null);
    setError(null);
    setNotice(null);
  };

  const postAuthJson = async (
    endpoint: "/api/auth/password" | "/api/auth/magic",
    payload: Record<string, unknown>
  ) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        redirectUrl: safeRedirectParam,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      redirectTo?: string;
      step?: "email-verification" | "radar-challenge";
      pendingAuthenticationToken?: string;
      radarChallengeId?: string;
      userId?: string;
      message?: string;
      error?: string;
      code?: string;
    };
    return { res, data };
  };

  const handlePrimarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureSignUpConsent()) return;
    setError(null);
    setNotice(null);
    setShowAuthkitFallback(false);
    setIsSubmitting(true);

    try {
      if (emailMethod === "password") {
        const { res, data } = await postAuthJson("/api/auth/password", {
          action: isSignUp ? "sign-up" : "sign-in",
          email,
          password,
          firstName,
          lastName,
        });

        if (res.status === 202 && data.step === "email-verification" && data.pendingAuthenticationToken) {
          setPendingToken(data.pendingAuthenticationToken);
          setPendingUserId(data.userId || null);
          setCode("");
          setStep("email-verification");
          setNotice(`We sent a 6-digit verification code to ${email.trim()}.`);
          return;
        }

        if (
          res.status === 202 &&
          data.step === "radar-challenge" &&
          data.pendingAuthenticationToken &&
          data.radarChallengeId
        ) {
          setPendingToken(data.pendingAuthenticationToken);
          setRadarChallengeId(data.radarChallengeId);
          setCode("");
          setStep("radar-challenge");
          setNotice(`Security check: enter the verification code sent to ${email.trim()}.`);
          return;
        }

        if (!res.ok || !data.ok) {
          if (
            data.code &&
            [
              "organization_selection_required",
              "mfa_enrollment",
              "mfa_challenge",
              "mfa_verification",
              "sso_required",
            ].includes(data.code)
          ) {
            setShowAuthkitFallback(true);
          }
          setError(data.error || "Unable to sign in. Please try again.");
          return;
        }

        window.location.assign(data.redirectTo || "/");
        return;
      }

      const { res, data } = await postAuthJson("/api/auth/magic", {
        action: "send",
        email,
      });

      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to send sign-in code.");
        return;
      }

      setCode("");
      setStep("magic-verify");
      setNotice(`We sent a 6-digit sign-in code to ${email.trim()}.`);
    } catch {
      setError("Network error while contacting authentication service.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCodeVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (step === "magic-verify") {
        const { res, data } = await postAuthJson("/api/auth/magic", {
          action: "verify",
          email,
          code,
        });
        if (!res.ok || !data.ok) {
          setError(data.error || "Invalid or expired code.");
          return;
        }
        window.location.assign(data.redirectTo || "/");
        return;
      }

      if (step === "email-verification") {
        const { res, data } = await postAuthJson("/api/auth/password", {
          action: "verify-email",
          code,
          pendingAuthenticationToken: pendingToken,
        });
        if (!res.ok || !data.ok) {
          setError(data.error || "Invalid or expired verification code.");
          return;
        }
        window.location.assign(data.redirectTo || "/");
        return;
      }

      if (step === "radar-challenge") {
        const { res, data } = await postAuthJson("/api/auth/password", {
          action: "verify-radar",
          code,
          pendingAuthenticationToken: pendingToken,
          radarChallengeId,
        });
        if (!res.ok || !data.ok) {
          setError(data.error || "Invalid or expired verification code.");
          return;
        }
        window.location.assign(data.redirectTo || "/");
      }
    } catch {
      setError("Network error while verifying code.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      if (step === "magic-verify") {
        const { res, data } = await postAuthJson("/api/auth/magic", {
          action: "send",
          email,
        });
        if (!res.ok || !data.ok) {
          setError(data.error || "Failed to resend code.");
          return;
        }
        setNotice(`Sent a fresh 6-digit code to ${email.trim()}.`);
        return;
      }

      if (step === "email-verification") {
        const { res, data } = await postAuthJson("/api/auth/password", {
          action: "resend-verification",
        });
        if (!res.ok || !data.ok) {
          setError(data.error || "Failed to resend verification email.");
          return;
        }
        setNotice(
          data.message ||
            "If a verification challenge is active, a fresh code will arrive shortly."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsSubmitting(true);

    try {
      const { res, data } = await postAuthJson("/api/auth/password", {
        action: "forgot-password",
        email,
      });
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to send password reset email.");
        return;
      }
      setNotice(
        `If an account exists for ${email.trim()}, we sent a password reset link.`
      );
    } catch {
      setError("Network error while requesting password reset.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const busy = isSubmitting || oauthLoading !== null;
  const signUpConsentsReady = !isSignUp || (acceptedPolicies && acceptedAiAndSafety);

  const handleSwitchMode = (nextMode: "sign-in" | "sign-up") => {
    resetToForm();
    onModeChange?.(nextMode);
  };

  return (
    <div
      className={cn(
        "space-y-5",
        !embedded && "rounded-2xl border border-border/70 bg-card shadow-2xl p-6 sm:p-7"
      )}
    >
      {/* Mode switcher */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-secondary/70 border border-border/50">
        {onModeChange ? (
          <>
            <button
              type="button"
              onClick={() => handleSwitchMode("sign-in")}
              className={cn(
                "text-center py-2 text-xs font-semibold rounded-md transition-colors",
                !isSignUp
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode("sign-up")}
              className={cn(
                "text-center py-2 text-xs font-semibold rounded-md transition-colors",
                isSignUp
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Create Account
            </button>
          </>
        ) : (
          <>
            <Link
              href={safeRedirectParam ? `/sign-in?redirect_url=${encodeURIComponent(safeRedirectParam)}` : "/sign-in"}
              onClick={resetToForm}
              className={cn(
                "text-center py-2 text-xs font-semibold rounded-md transition-colors",
                !isSignUp
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Sign In
            </Link>
            <Link
              href={safeRedirectParam ? `/sign-up?redirect_url=${encodeURIComponent(safeRedirectParam)}` : "/sign-up"}
              onClick={resetToForm}
              className={cn(
                "text-center py-2 text-xs font-semibold rounded-md transition-colors",
                isSignUp
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Create Account
            </Link>
          </>
        )}
      </div>

      <div className="space-y-1">
        <h2 className="text-xl font-bold tracking-tight">
          {step === "forgot-password"
            ? "Reset your password"
            : step === "magic-verify" ||
                step === "email-verification" ||
                step === "radar-challenge"
              ? "Check your email"
              : isSignUp
                ? "Create your Launchpad workspace"
                : "Welcome back"}
        </h2>
        <p className="text-xs text-muted-foreground">
          {step === "forgot-password"
            ? "Enter your email and we will send a password reset link."
            : step === "magic-verify"
              ? `Enter the 6-digit sign-in code sent to ${email.trim()}.`
              : step === "email-verification" || step === "radar-challenge"
                ? `Enter the verification code sent to ${email.trim()}.`
                : isSignUp
                  ? "Start fresh with your own isolated database, or claim workspaces shared with your email."
                  : "Sign in directly to access your workspace and shared collaborator workspaces."}
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <p>{error}</p>
            {showAuthkitFallback && (
              <button
                type="button"
                onClick={() => window.location.assign(buildOAuthHref())}
                className="underline font-medium hover:opacity-80"
              >
                Continue with Hosted AuthKit SSO
              </button>
            )}
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-academia/40 bg-academia/10 px-3 py-2.5 text-xs text-academia">
          {notice}
        </div>
      )}

      {step === "form" && (
        <>
          {isSignUp && (
            <div className="space-y-2 rounded-lg border border-border/60 bg-background/50 p-3">
              <label
                htmlFor="signup-policy-consent"
                className="flex items-start gap-2.5 text-[11px] text-muted-foreground leading-relaxed cursor-pointer select-none"
              >
                <input
                  id="signup-policy-consent"
                  type="checkbox"
                  checked={acceptedPolicies}
                  onChange={(e) => {
                    setAcceptedPolicies(e.target.checked);
                    if (e.target.checked && acceptedAiAndSafety) setError(null);
                  }}
                  disabled={busy}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-border accent-primary shrink-0 cursor-pointer"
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
                htmlFor="signup-ai-safety-consent"
                className="flex items-start gap-2.5 text-[11px] text-muted-foreground leading-relaxed cursor-pointer select-none pt-1.5 border-t border-border/40"
              >
                <input
                  id="signup-ai-safety-consent"
                  type="checkbox"
                  checked={acceptedAiAndSafety}
                  onChange={(e) => {
                    setAcceptedAiAndSafety(e.target.checked);
                    if (e.target.checked && acceptedPolicies) setError(null);
                  }}
                  disabled={busy}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-border accent-primary shrink-0 cursor-pointer"
                />
                <span>
                  I understand AI tools are advisory only (prompts sent via OpenRouter when clicked), deadlines must be verified independently, and I will not store portal passwords or government IDs.
                </span>
              </label>
            </div>
          )}

          {/* Direct OAuth buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={busy || !signUpConsentsReady}
              onClick={() => handleOAuthClick("GoogleOAuth")}
              title={!signUpConsentsReady ? "Check both boxes above to continue" : undefined}
              className="h-10 text-xs font-medium border-border/70 bg-background/60 hover:bg-secondary/70 gap-2"
            >
              {oauthLoading === "GoogleOAuth" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GoogleIcon />
              )}
              <span>Google</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !signUpConsentsReady}
              onClick={() => handleOAuthClick("GitHubOAuth")}
              title={!signUpConsentsReady ? "Check both boxes above to continue" : undefined}
              className="h-10 text-xs font-medium border-border/70 bg-background/60 hover:bg-secondary/70 gap-2"
            >
              {oauthLoading === "GitHubOAuth" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GitHubIcon />
              )}
              <span>GitHub</span>
            </Button>
          </div>

          <div className="relative py-0.5">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border/50" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
              <span className="bg-card px-2.5 text-muted-foreground">
                or continue with email
              </span>
            </div>
          </div>

          {/* Email method switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-background/60 border border-border/60">
            <button
              type="button"
              disabled={busy}
              onClick={() => switchMethod("password")}
              className={cn(
                "flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-colors",
                emailMethod === "password"
                  ? "bg-secondary text-foreground border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <KeyRound className="h-3.5 w-3.5 text-primary" />
              <span>Password</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => switchMethod("magic")}
              className={cn(
                "flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-colors",
                emailMethod === "magic"
                  ? "bg-secondary text-foreground border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Mail className="h-3.5 w-3.5 text-academia" />
              <span>Email Code</span>
            </button>
          </div>

          {/* Email + Password or Magic Code Request Form */}
          <form onSubmit={handlePrimarySubmit} className="space-y-3.5">
            {isSignUp && emailMethod === "password" && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="auth-first-name"
                    className="text-xs font-medium text-muted-foreground block"
                  >
                    First name
                  </label>
                  <Input
                    id="auth-first-name"
                    type="text"
                    autoComplete="given-name"
                    placeholder="Alex"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    disabled={busy}
                    className="bg-background/70 border-border/70 h-9 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="auth-last-name"
                    className="text-xs font-medium text-muted-foreground block"
                  >
                    Last name
                  </label>
                  <Input
                    id="auth-last-name"
                    type="text"
                    autoComplete="family-name"
                    placeholder="Morgan"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    disabled={busy}
                    className="bg-background/70 border-border/70 h-9 text-sm"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="auth-email"
                className="text-xs font-medium text-muted-foreground block"
              >
                Email address
              </label>
              <Input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
                className="bg-background/70 border-border/70 h-10 text-sm"
              />
            </div>

            {emailMethod === "password" && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="text-xs font-medium text-muted-foreground block"
                  >
                    Password
                  </label>
                  {!isSignUp && (
                    <button
                      type="button"
                      onClick={() => {
                        setStep("forgot-password");
                        setError(null);
                        setNotice(null);
                      }}
                      className="text-[11px] text-primary hover:underline underline-offset-4"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={isSignUp ? 8 : undefined}
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    placeholder={isSignUp ? "At least 8 characters" : "Enter your password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    className="bg-background/70 border-border/70 h-10 text-sm pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <Button
              type="submit"
              disabled={busy || !signUpConsentsReady}
              className="w-full h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-medium text-sm gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {emailMethod === "magic"
                      ? "Sending code..."
                      : isSignUp
                        ? "Creating account..."
                        : "Signing in..."}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    {emailMethod === "magic"
                      ? "Send 6-Digit Email Code"
                      : isSignUp
                        ? "Create Account"
                        : "Sign In"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>
        </>
      )}

      {(step === "magic-verify" ||
        step === "email-verification" ||
        step === "radar-challenge") && (
        <form onSubmit={handleCodeVerifySubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="auth-otp-code"
              className="text-xs font-medium text-muted-foreground block"
            >
              6-digit verification code
            </label>
            <Input
              id="auth-otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={busy}
              className="bg-background/70 border-border/70 h-11 text-center text-base tracking-[0.35em] font-mono"
            />
          </div>

          <Button
            type="submit"
            disabled={busy}
            className="w-full h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-medium text-sm gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <span>Verify &amp; Continue</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={resetToForm}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            {(step === "magic-verify" ||
              (step === "email-verification" && pendingUserId)) && (
              <button
                type="button"
                disabled={busy}
                onClick={handleResendCode}
                className="text-primary hover:underline underline-offset-4"
              >
                Resend code
              </button>
            )}
          </div>
        </form>
      )}

      {step === "forgot-password" && (
        <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="auth-reset-email"
              className="text-xs font-medium text-muted-foreground block"
            >
              Email address
            </label>
            <Input
              id="auth-reset-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              className="bg-background/70 border-border/70 h-10 text-sm"
            />
          </div>

          <Button
            type="submit"
            disabled={busy}
            className="w-full h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-medium text-sm gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sending reset link...</span>
              </>
            ) : (
              <span>Send Password Reset Link</span>
            )}
          </Button>

          <button
            type="button"
            disabled={busy}
            onClick={resetToForm}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to sign in</span>
          </button>
        </form>
      )}

      <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
        Secured via WorkOS. Recommenders use their private portal link
        without needing an account. By continuing, you acknowledge our{" "}
        <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Layers,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface AuthWelcomePageProps {
  mode: "sign-in" | "sign-up";
  redirectUrl?: string;
}

export function AuthWelcomePage({ mode, redirectUrl }: AuthWelcomePageProps) {
  const [email, setEmail] = useState("");
  const [isRedirecting, setIsRedirecting] = useState(false);

  const isSignUp = mode === "sign-up";

  const buildAuthHref = (targetMode: "sign-in" | "sign-up", emailHint?: string) => {
    const params = new URLSearchParams();
    params.set("mode", targetMode);
    if (emailHint?.trim()) {
      params.set("email", emailHint.trim());
    }
    if (redirectUrl && redirectUrl.startsWith("/") && !redirectUrl.startsWith("//")) {
      params.set("redirect_url", redirectUrl);
    }
    return `/api/auth/login?${params.toString()}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsRedirecting(true);
    window.location.href = buildAuthHref(mode, email);
  };

  const handleDirectContinue = () => {
    setIsRedirecting(true);
    window.location.href = buildAuthHref(mode);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between">
      {/* Subtle top bar */}
      <header className="border-b border-border/50 bg-card/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Layers className="h-4 w-4 text-primary" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight block leading-none">
                LAUNCHPAD
              </span>
              <span className="text-[11px] text-muted-foreground">
                Two-track career CRM
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={isSignUp ? "/sign-in" : "/sign-up"}
              className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-md border border-border/60 bg-card/60"
            >
              {isSignUp ? "Already have an account?" : "New to Launchpad?"}
            </Link>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left column: Launchpad track overview */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary/70 border border-border/60 text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span>Private multi-tenant workspaces & collaborator sharing</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
                One command center for{" "}
                <span className="text-academia">Grad School</span> and{" "}
                <span className="text-industry">Industry</span> applications.
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground max-w-xl leading-relaxed">
                Track shortlists, deadlines, Statements of Purpose, test scores,
                scholarships, and recommender portals—each inside your own isolated
                workspace with optional viewer or editor sharing.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl border border-border/60 bg-card/70 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-academia">
                  <GraduationCap className="h-4 w-4" />
                  <span>Academia Track</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Compare MS/PhD programs, draft tailored essays in SOP Studio, manage
                  GRE/TOEFL cutoffs, and share token-gated recommender portals.
                </p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/70 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-industry">
                  <Briefcase className="h-4 w-4" />
                  <span>8th Sem / Industry Track</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Organize referrals, Kanban pipelines, OA/interview timelines, and AI-scored
                  role fit against your profile keywords.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground pt-1">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-academia" />
                Open sign-ups with blank personal workspace
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-industry" />
                Read-only & editor email whitelisting
              </span>
            </div>
          </div>

          {/* Right column: Auth card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border/70 bg-card shadow-2xl p-6 sm:p-7 space-y-6">
              {/* Mode switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-secondary/70 border border-border/50">
                <Link
                  href={redirectUrl ? `/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}` : "/sign-in"}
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
                  href={redirectUrl ? `/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}` : "/sign-up"}
                  className={cn(
                    "text-center py-2 text-xs font-semibold rounded-md transition-colors",
                    isSignUp
                      ? "bg-card text-foreground shadow-sm border border-border/60"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Create Account
                </Link>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight">
                  {isSignUp ? "Create your Launchpad workspace" : "Welcome back"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {isSignUp
                    ? "Start fresh with your own isolated database, or claim workspaces shared with your email."
                    : "Sign in to access your workspace and any collaborator workspaces shared with you."}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-email"
                    className="text-xs font-medium text-muted-foreground block"
                  >
                    Email address (optional pre-fill)
                  </label>
                  <Input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="bg-background/70 border-border/70 h-10 text-sm"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isRedirecting}
                  className="w-full h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-medium text-sm gap-2"
                >
                  <span>
                    {isRedirecting
                      ? "Redirecting to AuthKit..."
                      : isSignUp
                        ? "Continue to Sign Up"
                        : "Continue to Sign In"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border/50" />
                </div>
                <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                  <span className="bg-card px-2.5 text-muted-foreground">
                    Supported sign-in methods
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDirectContinue}
                  disabled={isRedirecting}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border/60 bg-background/50 hover:bg-secondary/60 text-xs text-muted-foreground hover:text-foreground transition-colors text-left"
                >
                  <KeyRound className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>Password</span>
                </button>
                <button
                  type="button"
                  onClick={handleDirectContinue}
                  disabled={isRedirecting}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border/60 bg-background/50 hover:bg-secondary/60 text-xs text-muted-foreground hover:text-foreground transition-colors text-left"
                >
                  <Mail className="h-3.5 w-3.5 text-academia shrink-0" />
                  <span>Magic Link / Code</span>
                </button>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={handleDirectContinue}
                disabled={isRedirecting}
                className="w-full h-9 text-xs border-border/70 bg-background/40 hover:bg-secondary/70"
              >
                Continue with Google, GitHub, or other OAuth
              </Button>

              <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
                Secured via WorkOS AuthKit. Recommenders use their private portal link
                without needing an account.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-border/40 py-4 px-6 text-center text-[11px] text-muted-foreground flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span>LAUNCHPAD · Multi-tenant Grad School & Career CRM</span>
        <Link href="/privacy" className="hover:text-foreground underline-offset-4 hover:underline">
          Privacy Policy
        </Link>
        <Link href="/terms" className="hover:text-foreground underline-offset-4 hover:underline">
          Terms of Service
        </Link>
      </footer>
    </div>
  );
}

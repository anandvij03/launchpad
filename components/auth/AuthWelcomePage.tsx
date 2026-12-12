"use client";

import Link from "next/link";
import {
  Briefcase,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { AuthCard } from "@/components/auth/AuthCard";

interface AuthWelcomePageProps {
  mode: "sign-in" | "sign-up";
  redirectUrl?: string;
  initialError?: string;
  initialDeleted?: boolean;
}

export function AuthWelcomePage({
  mode,
  redirectUrl,
  initialError,
  initialDeleted,
}: AuthWelcomePageProps) {
  const isSignUp = mode === "sign-up";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between">
      {/* Subtle top bar */}
      <header className="border-b border-border/50 bg-card/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="group">
            <BrandLogo
              size="md"
              subtitle="Two-track career CRM"
              wordmarkClassName="group-hover:text-primary transition-colors"
            />
          </Link>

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
              <span>Private multi-tenant workspaces &amp; collaborator sharing</span>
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
                  <span>Industry Applications Track</span>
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
                Read-only &amp; editor email whitelisting
              </span>
            </div>
          </div>

          {/* Right column: Auth card */}
          <div className="lg:col-span-5">
            <AuthCard
              mode={mode}
              redirectUrl={redirectUrl}
              initialError={initialError}
              initialDeleted={initialDeleted}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-border/40 py-4 px-6 text-center text-[11px] text-muted-foreground flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span>LAUNCHPAD · Multi-tenant Grad School &amp; Career CRM</span>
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

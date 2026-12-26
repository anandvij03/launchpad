"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Calendar,
  FileText,
  Globe2,
  GraduationCap,
  ShieldCheck,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AuthCard } from "@/components/auth/AuthCard";

export function PublicLandingView() {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"sign-in" | "sign-up">("sign-in");

  const openModal = (mode: "sign-in" | "sign-up") => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col justify-between">
      {/* Minimal Header */}
      <header className="border-b border-border/50 bg-card/80">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" className="group">
            <BrandLogo
              size="md"
              wordmarkClassName="group-hover:text-primary transition-colors"
            />
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/communities"
              className="px-2.5 sm:px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
            >
              Community
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => openModal("sign-in")}
              className="hidden sm:inline-flex text-xs font-medium text-muted-foreground hover:text-foreground whitespace-nowrap"
            >
              Sign in
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => openModal("sign-up")}
              className="text-xs font-medium gap-1.5 whitespace-nowrap"
            >
              <span>Get started</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Hero & Two-Track Overview */}
      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="max-w-4xl w-full space-y-12">
          <div className="space-y-5 max-w-2xl">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              One workspace for{" "}
              <span className="text-academia">grad school</span> and{" "}
              <span className="text-industry">job recruiting</span>.
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-xl">
              Shortlist MS/PhD programs, draft SOPs, coordinate recommenders,
              and track internship or full-time pipelines side by side.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                onClick={() => openModal("sign-up")}
                className="h-10 px-5 text-sm font-medium gap-2"
              >
                <span>Create workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Link
                href="/communities"
                className="inline-flex items-center justify-center h-10 px-5 rounded-md border border-border/70 bg-card/60 text-sm font-medium text-foreground hover:bg-secondary/60 transition-colors gap-2"
              >
                <Globe2 className="h-4 w-4 text-academia" />
                <span>Browse Community</span>
              </Link>
            </div>
          </div>

          {/* Minimal Feature Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border/60 bg-card/60 p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-academia">
                <GraduationCap className="h-4 w-4" />
                <span>Academia</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Program shortlists, exam cutoffs, scholarships, SOP versions,
                and recommender links.
              </p>
            </div>

            <div className="rounded-xl border border-border/60 bg-card/60 p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-industry">
                <Briefcase className="h-4 w-4" />
                <span>Industry</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Roles, referrals, Kanban stages, interview dates, and follow-up
                reminders.
              </p>
            </div>

            <Link
              href="/communities"
              className="group rounded-xl border border-border/60 bg-card/60 p-5 space-y-1.5 hover:border-primary/50 transition-colors flex flex-col justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Globe2 className="h-4 w-4 text-academia" />
                  <span>Community</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Browse graduate and undergraduate interview trackers by field,
                  round, format, and citizenship without an account.
                </p>
              </div>
              <span className="text-xs font-medium text-primary pt-2 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                Open
                <ArrowRight className="h-3 w-3" />
              </span>
            </Link>
          </div>

          {/* Shared Spine Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Shared deadlines</span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Advisors &amp; recruiters</span>
            </div>
            <div className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>CV &amp; SOP versions</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Private by default</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/40 py-4 px-6 text-center text-[11px] text-muted-foreground flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span>Launchpad</span>
        <Link href="/privacy" className="hover:text-foreground underline-offset-4 hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-foreground underline-offset-4 hover:underline">
          Terms
        </Link>
      </footer>

      {/* In-Page Login / Create Account Modal */}
      <Dialog
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title={authMode === "sign-up" ? "Create account" : "Sign in"}
        description="Access your personal or shared workspace."
        className="max-w-md"
      >
        <AuthCard
          mode={authMode}
          onModeChange={setAuthMode}
          embedded
        />
      </Dialog>
    </div>
  );
}

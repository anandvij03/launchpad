"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Calendar,
  FileText,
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
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between">
      {/* Minimal Header */}
      <header className="border-b border-border/50 bg-card/40 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" className="group">
            <BrandLogo
              size="md"
              subtitle="Two-track career CRM"
              wordmarkClassName="group-hover:text-primary transition-colors"
            />
          </Link>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => openModal("sign-in")}
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Sign In
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => openModal("sign-up")}
              className="text-xs font-medium gap-1.5"
            >
              <span>Get Started</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Hero & Two-Track Overview */}
      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="max-w-4xl w-full space-y-12">
          <div className="space-y-5 max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Admissions &amp; Career Command Center
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12]">
              One workspace for{" "}
              <span className="text-academia">Grad School</span> and{" "}
              <span className="text-industry">Industry</span> pipelines.
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Launchpad unifies graduate program shortlisting, Statement of
              Purpose drafting, recommender portals, and internship or full-time
              recruiting inside one private, isolated workspace.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                onClick={() => openModal("sign-up")}
                className="h-10 px-5 text-sm font-medium gap-2"
              >
                <span>Create Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => openModal("sign-in")}
                className="h-10 px-5 text-sm font-medium border-border/70 bg-card/60"
              >
                Sign In
              </Button>
            </div>
          </div>

          {/* Minimal Feature Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border/60 bg-card/60 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-academia">
                <GraduationCap className="h-4 w-4" />
                <span>Academia Track</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Compare MS/PhD shortlists, track GRE/TOEFL cutoffs and
                scholarships, draft essays in SOP Studio, and share token-gated
                recommender schedules.
              </p>
            </div>

            <div className="rounded-xl border border-border/60 bg-card/60 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-industry">
                <Briefcase className="h-4 w-4" />
                <span>Industry Applications Track</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Manage job and internship leads, Kanban stages, interview
                timelines, referrals, and optional AI role-fit evaluation.
              </p>
            </div>
          </div>

          {/* Shared Spine Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Unified Deadline Map</span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Shared Contact Graph</span>
            </div>
            <div className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Versioned CVs &amp; SOPs</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Isolated Workspaces</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/40 py-4 px-6 text-center text-[11px] text-muted-foreground flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span>LAUNCHPAD · Two-track Grad School &amp; Career CRM</span>
        <Link href="/privacy" className="hover:text-foreground underline-offset-4 hover:underline">
          Privacy Policy
        </Link>
        <Link href="/terms" className="hover:text-foreground underline-offset-4 hover:underline">
          Terms of Service
        </Link>
        <a
          href="mailto:technespark@gmail.com"
          className="hover:text-foreground underline-offset-4 hover:underline"
        >
          technespark@gmail.com
        </a>
      </footer>

      {/* In-Page Login / Create Account Modal */}
      <Dialog
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title={authMode === "sign-up" ? "Create Launchpad Account" : "Sign In to Launchpad"}
        description="Access your personal workspace or shared collaborator workspaces."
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

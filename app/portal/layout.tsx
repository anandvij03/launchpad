import React from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Recommendation Schedule: Anand Vij | Launchpad",
  description: "Letter of recommendation schedule, deadlines, and reference materials for candidate Anand Vij.",
};

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans antialiased selection:bg-academia/20 selection:text-academia print:bg-white print:text-neutral-900">
      {/* Clean Header */}
      <header className="border-b border-border/40 bg-card/60 backdrop-blur-md sticky top-0 z-40 print:hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-12 sm:h-13 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold tracking-tight text-foreground">
              LAUNCHPAD
            </span>
            <span className="text-border">:</span>
            <span className="text-muted-foreground font-medium truncate">
              Academic Recommendation Portal
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 print:p-0 print:max-w-none print:w-full">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-border/40 py-6 mt-8 sm:mt-12 text-center text-xs text-muted-foreground/60 print:hidden">
        <div className="max-w-5xl mx-auto px-4">
          <p>
            Private link intended for the designated recommender. 
            For questions or corrections, please contact the applicant (Anand Vij) directly.
          </p>
        </div>
      </footer>
    </div>
  );
}

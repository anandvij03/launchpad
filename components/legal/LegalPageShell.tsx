import Link from "next/link";
import { Layers } from "lucide-react";

interface LegalPageShellProps {
  title: string;
  lastUpdated: string;
  activePage: "privacy" | "terms";
  children: React.ReactNode;
}

export function LegalPageShell({
  title,
  lastUpdated,
  activePage,
  children,
}: LegalPageShellProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between">
      <header className="border-b border-border/50 bg-card/40 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="h-8 w-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Layers className="h-4 w-4 text-primary" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight block leading-none group-hover:text-primary transition-colors">
                LAUNCHPAD
              </span>
              <span className="text-[11px] text-muted-foreground">
                Two-track career CRM
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-2 text-xs">
            <Link
              href="/privacy"
              className={`px-3 py-1.5 rounded-md border transition-colors ${
                activePage === "privacy"
                  ? "border-primary/40 bg-primary/10 text-foreground font-medium"
                  : "border-border/60 bg-card/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className={`px-3 py-1.5 rounded-md border transition-colors ${
                activePage === "terms"
                  ? "border-primary/40 bg-primary/10 text-foreground font-medium"
                  : "border-border/60 bg-card/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              Terms
            </Link>
            <Link
              href="/sign-in"
              className="px-3 py-1.5 rounded-md border border-border/60 bg-card/60 text-muted-foreground hover:text-foreground transition-colors"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 px-6 py-10">
        <article className="max-w-3xl mx-auto rounded-2xl border border-border/70 bg-card/70 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="space-y-1 border-b border-border/50 pb-4">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {title}
            </h1>
            <p className="text-xs text-muted-foreground">
              Last updated: {lastUpdated}
            </p>
          </div>
          <div className="space-y-6 text-sm text-muted-foreground leading-relaxed [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-foreground [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_strong]:text-foreground">
            {children}
          </div>
        </article>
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

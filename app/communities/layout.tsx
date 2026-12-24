import { Suspense } from "react";
import Link from "next/link";
import { CommunityHeaderClient } from "@/components/communities/CommunityHeaderClient";

export default function CommunitiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      <Suspense
        fallback={
          <header className="sticky top-0 z-30 border-b border-border bg-background/95 h-14" />
        }
      >
        <CommunityHeaderClient />
      </Suspense>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6">
        {children}
      </main>

      <footer className="border-t border-border py-5 mt-8">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Launchpad Community</span>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:text-foreground">
              Launchpad
            </Link>
            <Link href="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

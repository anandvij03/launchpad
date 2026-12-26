"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { BrandLogo } from "@/components/brand/BrandLogo";

export function CommunityHeaderClient() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();

  const isNew = pathname === "/communities/new";
  const isBrowse = pathname.startsWith("/communities") && !isNew;

  const qs = searchParams.toString();
  const currentUrl = qs ? `${pathname}?${qs}` : pathname;
  const signInHref = `/sign-in?redirect_url=${encodeURIComponent(currentUrl)}`;

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim();
  const displayName = fullName || user?.email?.split("@")[0] || "Account";
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "U";

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-5 sm:gap-6 min-w-0">
          <Link href="/" className="shrink-0 hover:opacity-85 transition-opacity">
            <BrandLogo size="sm" />
          </Link>

          <nav className="flex items-center gap-4 text-xs">
            <Link
              href="/communities"
              className={`whitespace-nowrap transition-colors ${
                isBrowse
                  ? "text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Community
            </Link>
            <Link
              href="/communities/new"
              className={`whitespace-nowrap transition-colors ${
                isNew
                  ? "text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              New
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 text-xs">
          {!loading && user ? (
            <>
              <Link
                href="/"
                className="inline-flex items-center rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-secondary transition-colors whitespace-nowrap"
              >
                Workspace
              </Link>
              {user.profilePictureUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.profilePictureUrl}
                  alt={displayName}
                  width={28}
                  height={28}
                  className="h-7 w-7 rounded-full object-cover border border-border shrink-0 hidden sm:block"
                />
              ) : (
                <div
                  title={displayName}
                  className="h-7 w-7 rounded-full bg-secondary hidden sm:flex items-center justify-center text-[11px] font-semibold text-foreground border border-border shrink-0"
                >
                  {initials}
                </div>
              )}
            </>
          ) : (
            <Link
              href={signInHref}
              className="inline-flex items-center rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-secondary transition-colors whitespace-nowrap"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

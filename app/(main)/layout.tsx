"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { AlertTriangle, Loader2, LogOut, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { WorkspaceProvider, useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";

function MainWorkspaceGate({ children }: { children: React.ReactNode }) {
  const { authError, activeWorkspaceId, retryWorkspaceInit } = useWorkspace();
  const { signOut } = useAuth();

  if (authError && !activeWorkspaceId) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-xl border border-destructive/40 bg-card p-6 space-y-4 shadow-lg">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-foreground">
                Workspace failed to initialize
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed break-words">
                {authError}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              onClick={retryWorkspaceInit}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => signOut({ returnTo: `${window.location.origin}/` })}
              className="h-8 text-xs gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      const target =
        pathname && pathname !== "/"
          ? `/sign-in?redirect_url=${encodeURIComponent(pathname)}`
          : "/sign-in";
      router.replace(target);
    }
  }, [loading, user, router, pathname]);

  if (loading || !user) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background text-muted-foreground gap-2.5 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Verifying session...</span>
      </div>
    );
  }

  return (
    <WorkspaceProvider>
      <div className="flex flex-col md:flex-row h-screen bg-background">
        <Sidebar />
        <main className="flex-1 min-w-0 overflow-hidden flex flex-col">
          <MainWorkspaceGate>{children}</MainWorkspaceGate>
        </main>
      </div>
    </WorkspaceProvider>
  );
}

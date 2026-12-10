"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { Loader2 } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { WorkspaceProvider } from "@/components/providers/WorkspaceProvider";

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
          {children}
        </main>
      </div>
    </WorkspaceProvider>
  );
}

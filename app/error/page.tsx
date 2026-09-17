"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ErrorRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    // Unregister any rogue service workers
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          registration.unregister();
        }
      });
      if ("caches" in window) {
        caches.keys().then((names) => {
          for (const name of names) {
            caches.delete(name);
          }
        });
      }
    }
    router.replace("/academia");
  }, [router]);

  return (
    <div className="flex h-screen w-full flex-col items-center justify-center bg-background text-foreground gap-4">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      <p className="text-sm text-muted-foreground">Redirecting to Launchpad...</p>
    </div>
  );
}

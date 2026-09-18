"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function IndustryPipelineRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/8thsemapplications");
  }, [router]);

  return (
    <div className="h-screen flex items-center justify-center text-sm text-muted-foreground animate-pulse">
      Redirecting to Pipeline...
    </div>
  );
}

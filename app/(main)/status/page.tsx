import { Suspense } from "react";
import { StatusDashboard } from "@/components/status/StatusDashboard";

export default function StatusPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen flex items-center justify-center text-sm text-muted-foreground">
          Loading application status...
        </div>
      }
    >
      <StatusDashboard />
    </Suspense>
  );
}

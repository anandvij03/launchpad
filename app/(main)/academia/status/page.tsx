import { Suspense } from "react";
import { StatusDashboard } from "@/components/status/StatusDashboard";

export default function AcademiaStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen flex items-center justify-center text-sm text-muted-foreground">
          Loading academia application status...
        </div>
      }
    >
      <StatusDashboard defaultTrack="academia" />
    </Suspense>
  );
}

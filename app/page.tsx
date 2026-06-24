import { TodayDashboard } from "@/components/dashboard/TodayDashboard";

export default function Home() {
  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-6 py-4">
        <h1 className="text-lg font-bold tracking-tight">LAUNCHPAD</h1>
        <p className="text-sm text-muted-foreground">Today's Radar</p>
      </header>

      <main className="flex-1 overflow-y-auto p-6 flex flex-col gap-8 max-w-4xl">
        <section>
          <div className="mb-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
              Cross-Track Action Items
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              Sorted by dynamic urgency score (deadline pressure + momentum decay).
            </p>
          </div>
          <TodayDashboard />
        </section>
      </main>
    </div>
  );
}

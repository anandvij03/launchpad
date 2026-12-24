import Link from "next/link";

export default function CommunityNotFound() {
  return (
    <div className="max-w-lg mx-auto py-16 text-center space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Board not found</h1>
      <p className="text-sm text-muted-foreground">
        No active community board matches this link yet. You can browse existing boards or start one for this field.
      </p>
      <div className="flex items-center justify-center gap-2.5 text-xs pt-1">
        <Link
          href="/communities"
          className="rounded-md bg-primary px-3.5 py-2 font-medium text-primary-foreground hover:opacity-90"
        >
          Browse Community
        </Link>
        <Link
          href="/communities/new"
          className="rounded-md border border-border bg-card px-3.5 py-2 font-medium text-foreground hover:bg-secondary"
        >
          Start a board
        </Link>
      </div>
    </div>
  );
}

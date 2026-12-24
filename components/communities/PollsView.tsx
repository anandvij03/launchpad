"use client";

import Link from "next/link";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import type { CommunityPoll } from "@/lib/communities/types";

export function PollsView({
  basePath,
  polls,
}: {
  basePath: string;
  polls: CommunityPoll[];
}) {
  const { user, loading } = useAuth();
  const signInHref = `/sign-in?redirect_url=${encodeURIComponent(`${basePath}?tab=polls`)}`;

  if (polls.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center text-xs text-muted-foreground">
        No polls for this board yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs">
        <span className="text-muted-foreground">
          Results are public. One vote per account.
        </span>
        {!loading && user ? (
          <span className="text-muted-foreground shrink-0">
            Interactive voting is not wired to Convex yet.
          </span>
        ) : (
          <Link
            href={signInHref}
            className="text-primary font-medium hover:underline shrink-0"
          >
            Sign in to vote
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {polls.map((poll) => {
          const maxVotes = Math.max(0, ...poll.options.map((o) => o.votes));
          return (
            <section
              key={poll.id}
              className="rounded-lg border border-border bg-card p-4 space-y-3"
            >
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  {poll.question}
                </h3>
                <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                  {poll.totalVotes} votes
                </p>
              </div>
              <div className="space-y-2.5">
                {poll.options.map((opt) => {
                  const pct =
                    poll.totalVotes > 0
                      ? Math.round((opt.votes / poll.totalVotes) * 100)
                      : 0;
                  const isLeader = maxVotes > 0 && opt.votes === maxVotes;
                  return (
                    <div key={opt.id} className="space-y-1 text-xs">
                      <div className="flex justify-between gap-3">
                        <span
                          className={
                            isLeader
                              ? "text-foreground font-medium"
                              : "text-secondary-foreground"
                          }
                        >
                          {opt.label}
                        </span>
                        <span className="font-mono text-muted-foreground whitespace-nowrap">
                          {opt.votes} ({pct}%)
                        </span>
                      </div>
                      <div
                        className="h-2 rounded bg-secondary overflow-hidden"
                        role="progressbar"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={opt.label}
                      >
                        <div
                          className={`h-full rounded ${
                            isLeader ? "bg-academia" : "bg-primary/50"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

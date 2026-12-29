"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatShortDate } from "@/lib/communities/types";
import { LevelBadge } from "./LevelBadge";

export function ModerationQueueClient({ slug }: { slug: string }) {
  const tracker = useQuery(api.communities.getTrackerBySlug, { slug });
  if (tracker === undefined) {
    return <div className="text-xs text-muted-foreground py-8">Loading...</div>;
  }
  if (!tracker) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-xs space-y-2">
        <p>Board not found in database.</p>
        <Link href="/communities" className="text-primary hover:underline">
          Back to Community
        </Link>
      </div>
    );
  }
  return <ModerationInner tracker={tracker} />;
}

function ModerationInner({
  tracker,
}: {
  tracker: {
    _id: Id<"community_trackers">;
    slug: string;
    cycle: string;
    name: string;
    level: "graduate" | "undergraduate";
  };
}) {
  const access = useQuery(api.communities.getModeratorAccess, {
    trackerId: tracker._id,
  });

  if (access === undefined) {
    return <div className="text-xs text-muted-foreground py-8">Checking access...</div>;
  }
  if (!access.canModerate) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-xs space-y-2">
        <p className="font-medium text-foreground">Moderator access required.</p>
        <Link
          href={`/communities/${tracker.slug}/${tracker.cycle}`}
          className="text-primary hover:underline"
        >
          Return to board
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4 space-y-1">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Link href="/communities" className="hover:text-foreground">
            Community
          </Link>
          <span>/</span>
          <Link
            href={`/communities/${tracker.slug}/${tracker.cycle}`}
            className="hover:text-foreground"
          >
            {tracker.name}
          </Link>
          <span>/</span>
          <span className="text-foreground">Moderation</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
          <span>Moderation queue</span>
          <LevelBadge level={tracker.level} />
        </h1>
      </div>

      <PendingReportsSection trackerId={tracker._id} />
      <ScopedAliasSection trackerId={tracker._id} isCurator={access.role === "curator"} />
    </div>
  );
}

function PendingReportsSection({
  trackerId,
}: {
  trackerId: Id<"community_trackers">;
}) {
  const verifyReport = useMutation(api.communities.verifyReport);
  const { results, status, loadMore } = usePaginatedQuery(
    api.communities.listPendingReports,
    { trackerId },
    { initialNumItems: 20 }
  );
  const [confirmMap, setConfirmMap] = useState<
    Record<
      string,
      { inviteDate: boolean; format: boolean; round: boolean; datesText: boolean }
    >
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const getConf = (id: string) =>
    confirmMap[id] ?? { inviteDate: false, format: false, round: false, datesText: false };

  const act = async (reportId: Id<"community_reports">, approve: boolean) => {
    setBusyId(reportId);
    setError(null);
    const c = getConf(reportId);
    try {
      await verifyReport({
        reportId,
        approve,
        confirmInviteDate: approve ? c.inviteDate : undefined,
        confirmFormat: approve ? c.format : undefined,
        confirmRound: approve ? c.round : undefined,
        confirmDatesText: approve ? c.datesText : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Pending interview reports ({results.length})
      </h2>
      {error && (
        <p className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </p>
      )}
      {results.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-6 text-xs text-muted-foreground">
          {status === "LoadingFirstPage" ? "Loading queue..." : "No pending reports."}
        </div>
      ) : (
        <div className="space-y-2.5">
          {results.map((r) => {
            const c = getConf(r._id);
            const setField = (
              k: "inviteDate" | "format" | "round" | "datesText",
              val: boolean
            ) => setConfirmMap((m) => ({ ...m, [r._id]: { ...getConf(r._id), [k]: val } }));

            return (
              <article
                key={r._id}
                className="rounded-lg border border-border bg-card p-4 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="font-semibold text-foreground">{r.institutionName}</span>
                    <span className="text-muted-foreground"> · {r.programName}</span>
                  </div>
                  <span className="font-mono text-muted-foreground">
                    {formatShortDate(r.receiptDate)} · {r.reportType.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                  <span className="capitalize">Citizenship: {r.citizenship}</span>
                  {r.interviewRound && <span>Round: {r.interviewRound}</span>}
                  {r.interviewFormat && <span>Format: {r.interviewFormat}</span>}
                  {r.interviewDatesText && <span>Dates: {r.interviewDatesText}</span>}
                  {r.hasProof && <span className="text-academia">Has proof file</span>}
                </div>
                {r.notes && <p className="text-secondary-foreground">{r.notes}</p>}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    <span>Lock confirmed fields:</span>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={c.inviteDate}
                        onChange={(e) => setField("inviteDate", e.target.checked)}
                      />
                      Invite date
                    </label>
                    {r.interviewFormat && (
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={c.format}
                          onChange={(e) => setField("format", e.target.checked)}
                        />
                        Format
                      </label>
                    )}
                    {r.interviewRound && (
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={c.round}
                          onChange={(e) => setField("round", e.target.checked)}
                        />
                        Round
                      </label>
                    )}
                    {r.interviewDatesText && (
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={c.datesText}
                          onChange={(e) => setField("datesText", e.target.checked)}
                        />
                        Interview dates
                      </label>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === r._id}
                      onClick={() => act(r._id, false)}
                      className="rounded border border-border px-3 py-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r._id}
                      onClick={() => act(r._id, true)}
                      className="rounded bg-academia px-3 py-1 font-medium text-background hover:opacity-90 disabled:opacity-50"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {status === "CanLoadMore" && (
        <button
          type="button"
          onClick={() => loadMore(20)}
          className="rounded border border-border bg-card px-4 py-1.5 text-xs hover:bg-secondary"
        >
          Load more
        </button>
      )}
    </section>
  );
}

function ScopedAliasSection({
  trackerId,
  isCurator,
}: {
  trackerId: Id<"community_trackers">;
  isCurator: boolean;
}) {
  const addAlias = useMutation(api.communities.addAlias);
  const [scope, setScope] = useState<"tracker" | "global">("tracker");
  const [kind, setKind] = useState<"program" | "institution" | "discipline">("program");
  const [alias, setAlias] = useState("");
  const [canonicalSlug, setCanonicalSlug] = useState("");
  const [canonicalLabel, setCanonicalLabel] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await addAlias({
        scope,
        trackerId: scope === "tracker" ? trackerId : undefined,
        kind,
        alias,
        canonicalSlug,
        canonicalLabel,
      });
      setMsg(res.created ? "Alias saved." : "Alias already exists.");
      if (res.created) {
        setAlias("");
        setCanonicalSlug("");
        setCanonicalLabel("");
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not save alias.");
    }
  };

  return (
    <section className="rounded-lg border border-border bg-card p-4 space-y-3 text-xs">
      <h2 className="font-semibold uppercase tracking-wider text-muted-foreground">
        Add scoped alias
      </h2>
      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as typeof scope)}
          className="h-9 rounded border border-border bg-background px-2"
        >
          <option value="tracker">This board only</option>
          {isCurator && <option value="global">Global (curator)</option>}
        </select>
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
          className="h-9 rounded border border-border bg-background px-2"
        >
          <option value="program">Program</option>
          <option value="institution">Institution</option>
          <option value="discipline">Discipline</option>
        </select>
        <input
          required
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          placeholder="Alias (e.g. BioEng)"
          className="h-9 rounded border border-border bg-background px-2.5"
        />
        <input
          required
          value={canonicalSlug}
          onChange={(e) => setCanonicalSlug(e.target.value)}
          placeholder="Canonical slug"
          className="h-9 rounded border border-border bg-background px-2.5"
        />
        <div className="flex gap-2">
          <input
            required
            value={canonicalLabel}
            onChange={(e) => setCanonicalLabel(e.target.value)}
            placeholder="Label"
            className="h-9 flex-1 min-w-0 rounded border border-border bg-background px-2.5"
          />
          <button
            type="submit"
            className="h-9 rounded bg-primary px-3 font-medium text-primary-foreground shrink-0"
          >
            Add
          </button>
        </div>
      </form>
      {msg && <p className="text-academia">{msg}</p>}
      {err && <p className="text-rose-300">{err}</p>}
    </section>
  );
}

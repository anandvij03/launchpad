"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Globe, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/form";
import { IndustryHeaderNav } from "@/components/industry/IndustryHeaderNav";
import { OpeningCards } from "@/components/industry/OpeningCards";
import {
  ALL_BOARD_PROVIDERS,
  BOARD_PROVIDER_META,
  type BoardProvider,
  type Opening,
} from "@/lib/jobBoards";

export default function SearchPage() {
  const router = useRouter();
  const [title, setTitle] = useState("software engineer intern");
  const [region, setRegion] = useState("US");
  const [board, setBoard] = useState<"all" | BoardProvider>("all");
  const [jobs, setJobs] = useState<Opening[]>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const cache = useRef(new Map<string, { at: number; jobs: Opening[] }>());
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    const criteria = {
      title: title.trim().toLowerCase().replace(/\s+/g, " "),
      region,
      board,
    };
    const key = JSON.stringify(criteria);
    const cached = cache.current.get(key);
    setError("");
    if (cached && Date.now() - cached.at < 15 * 60_000) {
      setJobs(cached.jobs);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setJobs(undefined);
    try {
      const response = await fetch("/api/job-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: key,
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Job search failed.");
      cache.current.set(key, { at: Date.now(), jobs: result.jobs });
      setJobs(result.jobs);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error && cause.name === "Error"
            ? cause.message
            : "Search unavailable. Try again."
        );
      }
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push("/industry/discover")}
            className="h-8 w-8 shrink-0"
            title="Back to Multi-Board Feed"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight">Global Job Search</h1>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-industry/15 text-industry border border-industry/30">
                Cross-Company
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Query indexed openings across Greenhouse, Workday, Lever, Ashby, SmartRecruiters, and Workable
            </p>
          </div>
        </div>

        <IndustryHeaderNav
          primaryAction={
            <Link href="/industry/discover">
              <Button variant="outline" size="sm" className="h-8 text-xs font-medium">
                Multi-Board Feed
              </Button>
            </Link>
          }
        />
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          <form
            onSubmit={search}
            className="bg-card border border-border/50 rounded-xl p-4 space-y-3 shadow-2xs"
          >
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_180px_auto]">
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                <span>Role keywords</span>
                <div className="relative">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    required
                    maxLength={100}
                    value={title}
                    disabled={loading}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setJobs(undefined);
                      setError("");
                    }}
                    className="pl-9 h-9 bg-background text-foreground"
                  />
                </div>
              </label>

              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                <span>ATS Board</span>
                <Select
                  value={board}
                  disabled={loading}
                  onChange={(e) => {
                    setBoard(e.target.value as "all" | BoardProvider);
                    setJobs(undefined);
                    setError("");
                  }}
                  className="h-9 text-xs text-foreground"
                >
                  <option value="all">All Boards</option>
                  {ALL_BOARD_PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {BOARD_PROVIDER_META[p].label}
                    </option>
                  ))}
                </Select>
              </label>

              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                <span>Region</span>
                <Select
                  value={region}
                  disabled={loading}
                  onChange={(e) => {
                    setRegion(e.target.value);
                    setJobs(undefined);
                    setError("");
                  }}
                  className="h-9 text-xs text-foreground"
                >
                  <option value="">Anywhere</option>
                  <option value="US">United States</option>
                  <option value="europe">Europe</option>
                  <option value="GB">United Kingdom</option>
                  <option value="DE">Germany</option>
                  <option value="SE">Sweden</option>
                  <option value="IN">India</option>
                </Select>
              </label>

              <Button
                disabled={loading || title.trim().length < 2}
                className="bg-industry hover:bg-industry/90 text-industry-foreground h-9 text-xs font-medium gap-1.5"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{loading ? "Searching..." : "Search Jobs"}</span>
              </Button>
            </div>

            <p className="text-[11px] text-muted-foreground">
              TheirStack global index · Past 90 days · Or use the{" "}
              <Link href="/industry/discover" className="text-industry hover:underline font-medium">
                Multi-Board Feed
              </Link>{" "}
              to browse Greenhouse, Workday, and Lever boards directly with no external API key.
            </p>
          </form>

          {error && (
            <div
              role="alert"
              className="bg-card border border-destructive/40 rounded-xl p-4 text-xs text-destructive font-medium"
            >
              {error}
            </div>
          )}

          {jobs && (
            <div className="space-y-4">
              <p role="status" className="text-xs text-muted-foreground font-medium">
                {jobs.length
                  ? `${jobs.length} matching opening${jobs.length === 1 ? "" : "s"}`
                  : "No matching openings found."}
              </p>
              {jobs.length > 0 && <OpeningCards jobs={jobs} />}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

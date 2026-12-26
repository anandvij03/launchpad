"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import type { ApplicantStatEntry, CategoryNode } from "@/lib/communities/types";
import { formatShortDate } from "@/lib/communities/types";

function summarize(entries: ApplicantStatEntry[]) {
  const gpas = entries
    .map((e) => e.gpa)
    .filter((g): g is number => typeof g === "number" && g >= 2 && g <= 4.3);
  const avgGpa =
    gpas.length > 0 ? gpas.reduce((a, b) => a + b, 0) / gpas.length : null;
  const domestic = entries.filter((e) => e.citizenship === "domestic").length;
  const intl = entries.filter((e) => e.citizenship === "international").length;
  const citTotal = domestic + intl;
  const hasPubs = entries.filter((e) => {
    const p = (e.publications ?? "").toLowerCase().trim();
    return p && !["none", "0", "no", "n/a", "-"].includes(p);
  }).length;
  const priorPi = entries.filter((e) =>
    (e.priorPiContact ?? "").toLowerCase().startsWith("yes")
  ).length;
  const pct = (n: number, denom: number) =>
    denom > 0 ? Math.round((n / denom) * 100) : 0;

  return {
    count: entries.length,
    gpaCount: gpas.length,
    avgGpa,
    minGpa: gpas.length > 0 ? Math.min(...gpas) : null,
    maxGpa: gpas.length > 0 ? Math.max(...gpas) : null,
    domesticPct: pct(domestic, citTotal),
    intlPct: pct(intl, citTotal),
    citCount: citTotal,
    pubsPct: pct(hasPubs, entries.length),
    priorPiPct: pct(priorPi, entries.length),
  };
}

export function ApplicantStatsView({
  stats,
  categoryTree,
  selectedCategorySlug,
  onSelectCategory,
  onSelectUniversity,
}: {
  stats: ApplicantStatEntry[];
  categoryTree: CategoryNode[];
  selectedCategorySlug: string;
  onSelectCategory: (slug: string) => void;
  onSelectUniversity: (university: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [citizenship, setCitizenship] = useState("");
  const [visibleCount, setVisibleCount] = useState(50);

  const selectedCatName = useMemo(
    () => categoryTree.find((c) => c.slug === selectedCategorySlug)?.name ?? "",
    [categoryTree, selectedCategorySlug]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stats
      .filter((s) => {
        if (selectedCatName && s.broadCategory !== selectedCatName) return false;
        if (citizenship && s.citizenship !== citizenship) return false;
        if (q) {
          const hay = `${s.university} ${s.program} ${s.broadCategory} ${s.subCategory} ${s.highestDegree ?? ""} ${s.undergradType ?? ""} ${s.notes ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  }, [stats, query, selectedCatName, citizenship]);

  const summary = useMemo(() => summarize(filtered), [filtered]);
  const hasFilters = Boolean(query.trim() || selectedCategorySlug || citizenship);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="relative w-full sm:w-64">
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(50);
            }}
            placeholder="Filter by school, program, degree"
            className="h-8 w-full rounded border border-border bg-card pl-2.5 pr-7 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/60"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select
          aria-label="Category"
          value={selectedCategorySlug}
          onChange={(e) => {
            onSelectCategory(e.target.value);
            setVisibleCount(50);
          }}
          className="h-8 rounded border border-border bg-card px-2.5 text-foreground"
        >
          <option value="">All categories</option>
          {categoryTree.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Citizenship"
          value={citizenship}
          onChange={(e) => {
            setCitizenship(e.target.value);
            setVisibleCount(50);
          }}
          className="h-8 rounded border border-border bg-card px-2.5 text-foreground"
        >
          <option value="">All citizenships</option>
          <option value="domestic">Domestic</option>
          <option value="international">International</option>
        </select>
        <span className="text-muted-foreground">
          {filtered.length} invited profiles
        </span>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCitizenship("");
              onSelectCategory("");
              setVisibleCount(50);
            }}
            className="text-primary hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-xs text-muted-foreground">
          No invited profiles match these filters.
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-border bg-card p-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-muted-foreground">Avg GPA</p>
              <p className="text-lg font-semibold font-mono">
                {summary.avgGpa ? summary.avgGpa.toFixed(2) : "—"}
              </p>
              <p className="text-[11px] text-muted-foreground font-mono">
                {summary.minGpa && summary.maxGpa
                  ? `${summary.minGpa.toFixed(2)} - ${summary.maxGpa.toFixed(2)} (n=${summary.gpaCount})`
                  : "No GPA reported"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Domestic / Intl</p>
              <p className="text-lg font-semibold font-mono">
                {summary.citCount > 0
                  ? `${summary.domesticPct}% / ${summary.intlPct}%`
                  : "—"}
              </p>
              <p className="text-[11px] text-muted-foreground font-mono">
                n={summary.citCount} reported
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Publications / preprints</p>
              <p className="text-lg font-semibold font-mono">{summary.pubsPct}%</p>
              <p className="text-[11px] text-muted-foreground font-mono">
                of {summary.count} profiles
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Prior PI contact</p>
              <p className="text-lg font-semibold font-mono">{summary.priorPiPct}%</p>
              <p className="text-[11px] text-muted-foreground font-mono">
                of {summary.count} profiles
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card divide-y divide-border overflow-hidden">
            {filtered.slice(0, visibleCount).map((s) => (
              <article key={s.id} className="p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectUniversity(s.university)}
                      className="font-semibold text-foreground hover:text-primary text-left"
                    >
                      {s.university}
                    </button>
                    <span className="text-muted-foreground">
                      {" "}· {s.program || "Unspecified"}
                    </span>
                    <span className="text-muted-foreground text-[11px] block">
                      {s.broadCategory} › {s.subCategory}
                    </span>
                  </div>
                  <span className="font-mono text-muted-foreground shrink-0">
                    {formatShortDate(s.date)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                  <span className="capitalize">
                    Citizenship: {s.citizenship === "unknown" ? "Not reported" : s.citizenship}
                  </span>
                  {s.gpaText && <span>GPA: {s.gpaText}</span>}
                  {s.highestDegree && <span>Degree: {s.highestDegree}</span>}
                  {s.undergradType && <span>Undergrad: {s.undergradType}</span>}
                  {s.priorPiContact && <span>Prior PI contact: {s.priorPiContact}</span>}
                </div>

                {(s.researchExperience || s.publications || s.presentations || s.notes) && (
                  <div className="space-y-0.5 text-secondary-foreground">
                    {s.researchExperience && <p>Research: {s.researchExperience}</p>}
                    {s.publications && <p>Publications: {s.publications}</p>}
                    {s.presentations && <p>Presentations: {s.presentations}</p>}
                    {s.notes && <p className="text-muted-foreground">{s.notes}</p>}
                  </div>
                )}
              </article>
            ))}
          </div>

          {filtered.length > visibleCount && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 50)}
                className="rounded-md border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-secondary"
              >
                Show more ({filtered.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

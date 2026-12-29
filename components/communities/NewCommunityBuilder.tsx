"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "@/convex/_generated/api";
import {
  DEFAULT_DISCIPLINE_GROUPS,
  DEGREE_GROUPS_BY_LEVEL,
  DISCIPLINE_OPTIONS,
  findDuplicateCommunities,
  normalizeCycle,
  resolveCanonicalDiscipline,
  type CanonicalCommunitySummary,
} from "@/lib/communities/dedup";
import { LevelBadge } from "./LevelBadge";

const MODULE_OPTIONS = [
  { id: "programs", label: "Program list & filters", required: true },
  { id: "categories", label: "Category index", required: false },
  { id: "timeline", label: "Invite date timeline", required: false },
  { id: "reports", label: "Interview reports", required: false },
  { id: "updates", label: "Coordinator updates", required: false },
  { id: "stats", label: "Invited profiles", required: false },
  { id: "polls", label: "Polls", required: false },
];

export function NewCommunityBuilder({
  existing,
}: {
  existing: CanonicalCommunitySummary[];
}) {
  const router = useRouter();
  const createTracker = useMutation(api.communities.createTracker);
  const { user, loading } = useAuth();
  const isSignedIn = !loading && Boolean(user);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [duplicatePath, setDuplicatePath] = useState<string | null>(null);

  const searchParams = useSearchParams();
  const initialLevel =
    searchParams.get("level") === "undergraduate" ? "undergraduate" : "graduate";
  const initialCat = searchParams.get("cat") || "aerospace-engineering";
  const initialDeg =
    searchParams.get("deg") ||
    DEGREE_GROUPS_BY_LEVEL[initialLevel][0].slug;
  const initialName = searchParams.get("name") || "";

  const [level, setLevel] = useState<"graduate" | "undergraduate">(initialLevel);
  const [categorySlug, setCategorySlug] = useState(initialCat);
  const [manualFieldOverride, setManualFieldOverride] = useState(false);
  const [degreeGroup, setDegreeGroup] = useState(initialDeg);
  const [cycle, setCycle] = useState(
    initialLevel === "undergraduate" ? "2027" : "2027-2028"
  );
  const [name, setName] = useState(initialName);
  const [aliasesRaw, setAliasesRaw] = useState("");
  const [distinctReason, setDistinctReason] = useState("");
  const [modules, setModules] = useState<string[]>(
    MODULE_OPTIONS.map((m) => m.id)
  );
  const [seedSource, setSeedSource] = useState<"import" | "blank">("import");

  const handleLevelChange = (next: "graduate" | "undergraduate") => {
    setLevel(next);
    setDegreeGroup(DEGREE_GROUPS_BY_LEVEL[next][0].slug);
    setCycle(next === "undergraduate" ? "2027" : "2027-2028");
  };

  const liveExisting = useMemo(
    () => existing.filter((c) => c.isLive),
    [existing]
  );

  const resolvedFromName = useMemo(
    () => (name.trim().length >= 2 ? resolveCanonicalDiscipline(name) : null),
    [name]
  );

  const effectiveFieldSlug = manualFieldOverride
    ? categorySlug
    : resolvedFromName?.slug ?? categorySlug;

  const selectedGroup = useMemo(
    () =>
      DEFAULT_DISCIPLINE_GROUPS.find(
        (g) => g.canonicalSlug === effectiveFieldSlug
      ) ?? null,
    [effectiveFieldSlug]
  );

  const aliasConflicts = useMemo(() => {
    const tokens = aliasesRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    const normCycle = normalizeCycle(cycle);
    const conflicts: { alias: string; community: CanonicalCommunitySummary }[] = [];
    for (const alias of tokens) {
      const resolved = resolveCanonicalDiscipline(alias);
      if (!resolved) continue;
      const hit = liveExisting.find(
        (c) =>
          c.level === level &&
          c.categorySlug === resolved.slug &&
          c.degreeGroup === degreeGroup &&
          normalizeCycle(c.activeCycle) === normCycle
      );
      if (hit && !conflicts.some((x) => x.alias === alias)) {
        conflicts.push({ alias, community: hit });
      }
    }
    return conflicts;
  }, [aliasesRaw, cycle, level, degreeGroup, liveExisting]);

  const duplicates = useMemo(
    () =>
      findDuplicateCommunities(
        {
          name,
          level,
          categorySlug: effectiveFieldSlug,
          degreeGroup,
          cycle,
        },
        liveExisting
      ),
    [name, level, effectiveFieldSlug, degreeGroup, cycle, liveExisting]
  );

  const exactMatch =
    duplicates.find((d) => d.kind === "exact_purpose") ??
    (aliasConflicts.length > 0
      ? {
          community: aliasConflicts[0].community,
          kind: "exact_purpose" as const,
          score: 1,
          reason: `Alternate name "${aliasConflicts[0].alias}" already maps to ${aliasConflicts[0].community.name}.`,
        }
      : null);

  const similarMatches = duplicates.filter((d) => d.kind === "high_similarity");
  const blocked =
    Boolean(exactMatch) ||
    (similarMatches.length > 0 && distinctReason.trim().length < 15);

  const toggle = (id: string, required: boolean) => {
    if (required) return;
    setModules((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="space-y-1">
        <Link
          href="/communities"
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          ← Back to Community
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">New board</h1>
        <p className="text-sm text-muted-foreground">
          Equivalent names like <strong>AeroAstro</strong> and{" "}
          <strong>Aerospace Engineering</strong> map to the same field and share one link.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card p-5 space-y-5 text-xs">
        {/* Level */}
        <div className="space-y-1.5">
          <span className="font-medium text-foreground block">Level</span>
          <div className="grid grid-cols-2 gap-2">
            {(["graduate", "undergraduate"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => handleLevelChange(opt)}
                className={`rounded border px-3 py-2.5 text-left transition-colors ${
                  level === opt
                    ? "border-primary bg-primary/10 text-foreground font-semibold"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="block capitalize">{opt}</span>
                <span className="text-[11px] font-normal text-muted-foreground">
                  {opt === "graduate"
                    ? "PhD, Master's, MD/PhD, Postdoc"
                    : "Bachelor's, Transfer, REU, Internships"}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Name */}
        <div className="space-y-1.5">
          <label className="space-y-1 block">
            <span className="font-medium text-foreground">Board name</span>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setManualFieldOverride(false);
              }}
              placeholder={
                level === "graduate"
                  ? "e.g. AeroAstro PhD or Aerospace Engineering PhD"
                  : "e.g. Undergraduate AeroAstro REUs"
              }
              className="w-full h-9 rounded border border-border bg-background px-3 text-sm text-foreground"
            />
          </label>
          {resolvedFromName && !manualFieldOverride && (
            <p className="text-[11px] text-muted-foreground">
              Mapped to field:{" "}
              <strong className="text-foreground">{resolvedFromName.label}</strong>
              {selectedGroup && (
                <span>
                  {" "}
                  (grouped with: {selectedGroup.aliases.slice(0, 5).join(", ")})
                </span>
              )}
            </p>
          )}
        </div>

        {/* Field / Type / Cycle */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 block">
            <span className="font-medium text-foreground">Field</span>
            <select
              value={effectiveFieldSlug}
              onChange={(e) => {
                setCategorySlug(e.target.value);
                setManualFieldOverride(true);
              }}
              className="w-full h-9 rounded border border-border bg-background px-2.5 text-xs text-foreground"
            >
              {DISCIPLINE_OPTIONS.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="font-medium text-foreground">Type</span>
            <select
              value={degreeGroup}
              onChange={(e) => setDegreeGroup(e.target.value)}
              className="w-full h-9 rounded border border-border bg-background px-2.5 text-xs text-foreground"
            >
              {DEGREE_GROUPS_BY_LEVEL[level].map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="font-medium text-foreground">Cycle</span>
            <input
              value={cycle}
              onChange={(e) => setCycle(e.target.value)}
              placeholder={level === "undergraduate" ? "2027" : "2027-2028"}
              className="w-full h-9 rounded border border-border bg-background px-2.5 text-xs font-mono text-foreground"
            />
          </label>
        </div>

        {/* Alternate names */}
        <label className="space-y-1 block">
          <span className="font-medium text-foreground">
            Alternate names (optional, comma-separated)
          </span>
          <input
            value={aliasesRaw}
            onChange={(e) => setAliasesRaw(e.target.value)}
            placeholder="e.g. AeroAstro, Aeronautics and Astronautics, AAE"
            className="w-full h-9 rounded border border-border bg-background px-3 text-xs text-foreground"
          />
          <span className="text-[11px] text-muted-foreground block">
            Helps search, imports, and shared links point to this same board.
          </span>
        </label>

        {/* Duplicate result */}
        {exactMatch && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-rose-300">
                A board for this already exists
              </p>
              <LevelBadge level={exactMatch.community.level} />
            </div>
            <p className="text-foreground">
              <strong>{exactMatch.community.name}</strong> ({exactMatch.community.activeCycle}) — {exactMatch.reason}
            </p>
            <Link
              href={`/communities/${exactMatch.community.slug}/${exactMatch.community.activeCycle}`}
              className="inline-flex rounded border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-secondary"
            >
              Open {exactMatch.community.name}
            </Link>
          </div>
        )}

        {!exactMatch && similarMatches.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5">
            <p className="font-semibold text-amber-300">Close match found</p>
            <ul className="space-y-1.5 text-foreground">
              {similarMatches.map((m) => (
                <li
                  key={m.community.slug}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    <strong>{m.community.name}</strong> ({m.community.activeCycle})
                  </span>
                  <Link
                    href={`/communities/${m.community.slug}/${m.community.activeCycle}`}
                    className="text-primary hover:underline"
                  >
                    Open board
                  </Link>
                </li>
              ))}
            </ul>
            <label className="space-y-1 block pt-1">
              <span className="text-amber-200 font-medium">
                How is this distinct? (min 15 characters)
              </span>
              <input
                value={distinctReason}
                onChange={(e) => setDistinctReason(e.target.value)}
                placeholder="e.g. Covers only European joint programs with separate timelines"
                className="w-full h-9 rounded border border-amber-500/40 bg-background px-3 text-xs text-foreground"
              />
            </label>
          </div>
        )}

        {/* Sections */}
        <div className="space-y-2">
          <span className="font-medium text-foreground block">Sections</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {MODULE_OPTIONS.map((m) => (
              <label
                key={m.id}
                className={`flex items-center gap-2 rounded border border-border bg-background px-3 py-2 ${
                  m.required ? "opacity-80 cursor-default" : "cursor-pointer"
                }`}
              >
                <input
                  type="checkbox"
                  checked={modules.includes(m.id)}
                  disabled={m.required}
                  onChange={() => toggle(m.id, m.required)}
                  className="accent-primary"
                />
                <span>
                  {m.label}
                  {m.required && (
                    <span className="text-[10px] text-muted-foreground ml-1">
                      (required)
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Starting data */}
        <div className="space-y-2">
          <span className="font-medium text-foreground block">Initial program list</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              [
                { id: "import", label: "Import CSV / XLSX" },
                { id: "blank", label: "Start empty" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSeedSource(opt.id)}
                className={`rounded border px-3 py-2 text-left font-medium transition-colors ${
                  seedSource === opt.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background text-secondary-foreground hover:bg-secondary/50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {createError && (
          <p className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-300">
            {createError}
            {duplicatePath && (
              <>
                {" "}
                <Link href={duplicatePath} className="underline text-foreground">
                  Open existing board
                </Link>
              </>
            )}
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-border">
          <span className="text-muted-foreground">
            {blocked
              ? "Use the existing board linked above."
              : "Creates a canonical interview-only board."}
          </span>
          {blocked ? (
            <button
              type="button"
              disabled
              className="rounded-md bg-secondary px-4 py-2 font-medium text-muted-foreground cursor-not-allowed shrink-0"
            >
              Already exists
            </button>
          ) : isSignedIn ? (
            <button
              type="button"
              disabled={creating || name.trim().length < 3}
              onClick={async () => {
                setCreating(true);
                setCreateError(null);
                setDuplicatePath(null);
                try {
                  const degObj = DEGREE_GROUPS_BY_LEVEL[level].find(
                    (d) => d.slug === degreeGroup
                  );
                  const discObj = DISCIPLINE_OPTIONS.find(
                    (d) => d.slug === effectiveFieldSlug
                  );
                  const res = await createTracker({
                    name: name.trim(),
                    level,
                    disciplineSlug: effectiveFieldSlug,
                    disciplineLabel: discObj?.label ?? effectiveFieldSlug,
                    degreeGroup,
                    degreeLabel: degObj?.label ?? degreeGroup,
                    cycle,
                    enabledModules: modules,
                  });
                  if (!res.created) {
                    setCreateError(`A board already exists: ${res.existingName}.`);
                    setDuplicatePath(res.sharePath);
                    return;
                  }
                  router.push(res.sharePath);
                } catch (err) {
                  setCreateError(
                    err instanceof Error ? err.message : "Could not create board."
                  );
                } finally {
                  setCreating(false);
                }
              }}
              className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 shrink-0"
            >
              {creating ? "Creating..." : "Create board"}
            </button>
          ) : (
            <Link
              href="/sign-in?redirect_url=%2Fcommunities%2Fnew"
              className="inline-flex justify-center rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90 shrink-0"
            >
              Sign in to create
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

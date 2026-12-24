import { useEffect, useMemo, useState } from "react";
import { type CatalogLink, matchAndRankPrograms } from "@/lib/programMatch";
import { Input } from "@/components/ui/input";

type CatalogResponse = {
  catalogs: CatalogLink[];
  programs?: CatalogLink[];
  subjectCount?: number;
  hasSubjects?: boolean;
  partial: boolean;
};

type LevelFilter = "All" | "Undergraduate" | "Graduate";

const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;
const clientCatalogCache = new Map<string, { data: CatalogResponse; expiresAt: number }>();

function readClientCache(id: string) {
  const hit = clientCatalogCache.get(id);
  if (!hit) return undefined;
  if (hit.expiresAt <= Date.now()) {
    clientCatalogCache.delete(id);
    return undefined;
  }
  return hit.data;
}

function mergePrograms(primary: CatalogLink[], extra: CatalogLink[]) {
  const seen = new Set<string>();
  const out: CatalogLink[] = [];
  for (const item of [...primary, ...extra]) {
    const key = item.url + "\0" + item.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export function CatalogProgramField({ id, value, onChange, onSelect }: {
  id: string; value: string; onChange: (value: string) => void; onSelect: (degree: CatalogLink) => void;
}) {
  const [fetchedResult, setFetchedResult] = useState<CatalogResponse>();
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("All");
  const [remoteMatches, setRemoteMatches] = useState<{ query: string; programs: CatalogLink[]; partial: boolean }>();

  const cachedResult = useMemo(() => (id && attempt === 0 ? readClientCache(id) : undefined), [id, attempt]);
  const result = attempt === 0 && cachedResult ? cachedResult : fetchedResult;
  const query = editing && result ? value.trim() : "";

  useEffect(() => {
    if (!id || (attempt === 0 && cachedResult)) return;
    const controller = new AbortController();
    async function search() {
      try {
        const response = await fetch("/api/university-catalogs?" + new URLSearchParams({ id }), { signal: controller.signal });
        if (!response.ok) {
          const body = await response.json().catch(() => null) as { error?: string } | null;
          throw Error(body?.error || "University catalog lookup unavailable.");
        }
        const body = await response.json() as CatalogResponse;
        if (!controller.signal.aborted) {
          if (body.catalogs.length || (body.programs?.length ?? 0) > 0) {
            clientCatalogCache.set(id, { data: body, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });
          }
          setFailed(null);
          setFetchedResult(body);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setFailed(err instanceof Error ? err.message : "University catalog lookup unavailable.");
        }
      }
    }
    void search();
    return () => controller.abort();
  }, [id, attempt, cachedResult]);

  // Only hit the server per query when the university has unresolved subject/department pages.
  useEffect(() => {
    if (!id || !result?.hasSubjects || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/university-catalogs?" + new URLSearchParams({ id, q: query }), { signal: controller.signal });
        if (!response.ok) throw Error("Program search failed");
        const body = await response.json() as { programs: CatalogLink[]; partial: boolean };
        if (!controller.signal.aborted) {
          setRemoteMatches({ query, programs: body.programs, partial: body.partial });
        }
      } catch {
        if (!controller.signal.aborted) setRemoteMatches({ query, programs: [], partial: true });
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [id, result?.hasSubjects, query]);

  const indexedPrograms = useMemo(() => result?.programs ?? [], [result?.programs]);
  const hasBothLevels = useMemo(() => {
    const hasUg = indexedPrograms.some(p => p.level === "Undergraduate");
    const hasGrad = indexedPrograms.some(p => p.level === "Graduate");
    return hasUg && hasGrad;
  }, [indexedPrograms]);

  // Instant 0ms client-side filter against already-indexed programs, merged with lazy department hits.
  const displayedPrograms = useMemo(() => {
    const trimmed = query.trim();
    const local = trimmed ? matchAndRankPrograms(indexedPrograms, trimmed) : indexedPrograms;
    const remote = result?.hasSubjects && trimmed.length >= 2 && remoteMatches?.query === trimmed ? remoteMatches.programs : [];
    const merged = remote.length ? matchAndRankPrograms(mergePrograms(local, remote), trimmed) : local;
    const filtered = levelFilter === "All" ? merged : merged.filter(p => p.level === levelFilter || p.level === "General");
    return filtered.slice(0, 60);
  }, [indexedPrograms, query, result?.hasSubjects, remoteMatches, levelFilter]);

  const isRemoteLoading = Boolean(result?.hasSubjects && query.length >= 2 && remoteMatches?.query !== query);
  const showDropdown = Boolean(editing && result && (displayedPrograms.length > 0 || query.length >= 2 || isRemoteLoading));
  const totalIndexed = indexedPrograms.length;
  const subjectCount = result?.subjectCount ?? 0;

  return (
    <div className="space-y-1">
      {id && (
        <div aria-live="polite" className="text-xs text-muted-foreground">
          {failed ? (
            <span className="flex items-center gap-2">
              <span>{failed}</span>
              <button
                type="button"
                className="text-academia underline"
                onClick={() => { setFailed(null); setAttempt(prev => prev + 1); }}
              >
                Retry
              </button>
            </span>
          ) : !result ? (
            "Finding program catalogs…"
          ) : result.catalogs.length || totalIndexed > 0 ? (
            <div className="space-y-1">
              {(totalIndexed > 0 || subjectCount > 0) && (
                <p>
                  {[
                    totalIndexed > 0 ? `${totalIndexed} program${totalIndexed === 1 ? "" : "s"} indexed` : null,
                    subjectCount > 0 ? `${subjectCount} department page${subjectCount === 1 ? "" : "s"} searchable` : null,
                    result.partial ? "partial" : null,
                  ].filter(Boolean).join(" · ")}
                </p>
              )}
              {result.catalogs.length > 0 && (
                <ul className="space-y-0.5">
                  {result.catalogs.map(link => (
                    <li key={link.url}>
                      <a className="text-academia underline" href={link.url} target="_blank" rel="noreferrer">{link.title}</a>
                      {link.level !== "General" && ` · ${link.level}`}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <span className="flex items-center gap-2">
              <span>{result.partial ? "Lookup incomplete. No catalog confirmed." : "No program catalog found."}</span>
              {result.partial && (
                <button
                  type="button"
                  className="text-academia underline"
                  onClick={() => { setFailed(null); setAttempt(prev => prev + 1); }}
                >
                  Retry
                </button>
              )}
            </span>
          )}
        </div>
      )}
      <label htmlFor="shortlist-program" className="block text-sm font-medium">
        Program Name <span className="font-normal text-muted-foreground">(Optional)</span>
      </label>
      <div onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false); }}>
        <Input
          id="shortlist-program"
          placeholder={totalIndexed > 0 ? `Filter ${totalIndexed} programs or enter manually` : "Search or enter a program"}
          value={value}
          autoComplete="off"
          onFocus={() => setEditing(true)}
          onKeyDown={event => { if (event.key === "Escape") setEditing(false); }}
          onChange={event => { setEditing(true); onChange(event.target.value); }}
        />
        {showDropdown && (
          <div className="mt-1 rounded-md border border-border p-1 text-xs" aria-live="polite">
            {hasBothLevels && (
              <div className="mb-1 flex gap-1 px-1 pt-0.5">
                {(["All", "Undergraduate", "Graduate"] as const).map(option => (
                  <button
                    key={option}
                    type="button"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => setLevelFilter(option)}
                    className={`rounded px-2 py-0.5 text-[11px] ${levelFilter === option ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-secondary/60"}`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
            <div className="max-h-56 overflow-y-auto">
              {displayedPrograms.length > 0 ? (
                <>
                  {displayedPrograms.map(program => (
                    <button
                      type="button"
                      key={program.url + program.title}
                      className="block w-full rounded p-2 text-left hover:bg-secondary focus-visible:bg-secondary"
                      onMouseDown={event => event.preventDefault()}
                      onClick={() => { setEditing(false); onSelect(program); }}
                    >
                      {program.title}
                      {program.level !== "General" && <span className="ml-2 text-muted-foreground">{program.level}</span>}
                    </button>
                  ))}
                  {isRemoteLoading && (
                    <p className="px-2 py-1 text-[11px] text-muted-foreground">Checking department pages for more matches…</p>
                  )}
                </>
              ) : isRemoteLoading ? (
                <p className="p-2 text-muted-foreground">Searching department pages…</p>
              ) : result?.partial || remoteMatches?.partial ? (
                <p className="p-2 text-muted-foreground">No matches in the pages checked. You can enter a program manually.</p>
              ) : (
                <p className="p-2 text-muted-foreground">No matching programs found.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

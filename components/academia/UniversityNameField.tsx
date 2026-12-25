import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

interface RorRecord {
  id: string;
  names: { value: string; types: string[] }[];
  locations: { geonames_details: { name: string; country_name: string } }[];
  links: { type: string; value: string }[];
}

interface Props {
  value: string;
  onChange: (name: string) => void;
  onSelect: (name: string, website: string, rorId: string) => void;
}

const rorSearchCache = new Map<string, RorRecord[]>();
const secondaryCampusPenalty = /\b(?:system|global|regional campus|branch|extension|online|hospital|medical center|school of medicine|college of medicine)\b/i;

function displayName(record: RorRecord) {
  return (record.names.find(entry => entry.types.includes("ror_display")) ?? record.names[0])?.value ?? "";
}

function normalizeName(text: string) {
  return text.trim().toLowerCase().replace(/[–—]/g, "-");
}

function scoreRorRecord(record: RorRecord, query: string, originalIndex: number) {
  const q = normalizeName(query);
  const qNoThe = q.replace(/^the\s+/, "");
  const primary = normalizeName(displayName(record));
  const primaryNoThe = primary.replace(/^the\s+/, "");
  const allNames = record.names.map(n => normalizeName(n.value));
  const aliasesAndAcronyms = record.names.filter(n => n.types.includes("alias") || n.types.includes("acronym")).map(n => normalizeName(n.value));

  let score = 0;
  if (primary === q || primaryNoThe === qNoThe) score += 1000;
  else if (aliasesAndAcronyms.some(n => n === q || n === qNoThe)) score += 900;
  else if (allNames.some(n => n === q || n === qNoThe || n.replace(/^the\s+/, "") === qNoThe)) score += 800;
  else if (primaryNoThe.startsWith(qNoThe)) score += 500;
  else if (allNames.some(n => n.replace(/^the\s+/, "").startsWith(qNoThe))) score += 400;
  else if (primary.includes(qNoThe)) score += 200;

  if (secondaryCampusPenalty.test(primary) && !secondaryCampusPenalty.test(q)) score -= 180;
  if (record.links.some(link => link.type === "website")) score += 30;
  // Slightly prefer concise main institution names and preserve ROR relevance on ties.
  score -= Math.min(primary.length, 100) * 0.5;
  score -= originalIndex * 2;
  return score;
}

function rankRorRecords(items: RorRecord[], query: string) {
  return items
    .map((record, idx) => ({ record, score: scoreRorRecord(record, query, idx) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(entry => entry.record);
}

export function UniversityNameField({ value, onChange, onSelect }: Props) {
  const [editing, setEditing] = useState(false);
  const [fetchedResult, setFetchedResult] = useState<{ query: string; items: RorRecord[]; failed?: boolean }>();
  const query = editing ? value.trim() : "";
  const cacheKey = query.toLowerCase();
  const cachedItems = query.length >= 3 ? rorSearchCache.get(cacheKey) : undefined;
  const result = cachedItems ? { query, items: cachedItems, failed: false } : fetchedResult;

  useEffect(() => {
    if (query.length < 3 || cachedItems) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ query, filter: "types:education" });
        const response = await fetch(`https://api.ror.org/v2/organizations?${params}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("University search unavailable");
        const data: { items: RorRecord[] } = await response.json();
        const ranked = rankRorRecords(data.items, query);
        if (rorSearchCache.size >= 50) {
          const oldest = rorSearchCache.keys().next().value;
          if (oldest) rorSearchCache.delete(oldest);
        }
        rorSearchCache.set(cacheKey, ranked);
        if (!controller.signal.aborted) setFetchedResult({ query, items: ranked });
      } catch {
        if (!controller.signal.aborted) setFetchedResult({ query, items: [], failed: true });
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, cacheKey, cachedItems]);

  return (
    <div className="min-w-0 flex-1" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false);
    }}>
      <Input
        aria-label="University name"
        placeholder="Search universities…"
        autoComplete="off"
        value={value}
        onFocus={() => setEditing(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setEditing(false);
        }}
        onChange={(event) => {
          setEditing(true);
          onChange(event.target.value);
        }}
      />
      {query.length >= 3 && (
        <div className="mt-1 max-h-64 overflow-y-auto rounded-md border border-border p-1 text-xs">
          {result?.query !== query || !result.items.length ? (
            <p role="status" className="p-2 text-muted-foreground">
              {result?.query !== query ? "Searching…" : result.failed
                ? "Search unavailable. You can enter the university manually."
                : "No matches. You can use the name you typed."}
            </p>
          ) : result.items.map(record => {
            const name = displayName(record);
            if (!name) return null;
            const location = record.locations[0]?.geonames_details;
            const website = record.links.find(link => link.type === "website")?.value ?? "";
            return (
              <button key={record.id} type="button"
                className="block w-full rounded px-2 py-1.5 text-left hover:bg-secondary focus-visible:bg-secondary"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => { setEditing(false); onSelect(name, website, record.id.split("/").pop()!); }}>
                <span className="block font-medium">{name}</span>
                <span className="text-muted-foreground">
                  {[location?.name, location?.country_name, website.replace(/^https?:\/\//, "").split("/")[0]].filter(Boolean).join(" · ")}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

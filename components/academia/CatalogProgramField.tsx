import { useEffect, useState } from "react";
import type { CatalogLink } from "@/lib/universityCatalogs";
import { Input } from "@/components/ui/input";

export function CatalogProgramField({ id, value, onChange, onSelect }: {
  id: string; value: string; onChange: (value: string) => void; onSelect: (degree: CatalogLink) => void;
}) {
  const [result, setResult] = useState<{ catalogs: CatalogLink[]; partial: boolean }>();
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [matches, setMatches] = useState<{ query: string; programs: CatalogLink[]; partial: boolean }>();
  const query = editing && result?.catalogs.length ? value.trim() : "";
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    async function search() {
      try {
        const response = await fetch("/api/university-catalogs?" + new URLSearchParams({ id }), { signal: controller.signal });
        if (!response.ok) throw Error("Lookup unavailable");
        const body = await response.json();
        if (!controller.signal.aborted) setResult(body);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void search();
    return () => controller.abort();
  }, [id]);
  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/university-catalogs?" + new URLSearchParams({ id, q: query }), { signal: controller.signal });
        if (!response.ok) throw Error("Program search failed");
        const body = await response.json();
        if (!controller.signal.aborted) setMatches({ ...body, query });
      } catch {
        if (!controller.signal.aborted) setMatches({ query, programs: [], partial: true });
      }
    }, 400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [id, query]);
  return (
    <div className="space-y-1">
    {id && <div aria-live="polite" className="text-xs text-muted-foreground">
      {failed ? "University catalog lookup unavailable." : !result ? "Finding program catalogs…" :
        result.catalogs.length ? (
          <ul className="space-y-1">
            {result.catalogs.map(link => <li key={link.url}>
              <a className="text-academia underline" href={link.url} target="_blank" rel="noreferrer">{link.title}</a>
              {link.level !== "General" && ` · ${link.level}`}
            </li>)}
          </ul>
        ) : result.partial ? "Lookup incomplete. No catalog confirmed." : "No program catalog found."}
    </div>}
    <label htmlFor="shortlist-program" className="block text-sm font-medium">Program Name <span className="font-normal text-muted-foreground">(Optional)</span></label>
    <div onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false); }}>
      <Input id="shortlist-program" placeholder="Search or enter a program" value={value} autoComplete="off"
        onFocus={() => setEditing(true)} onChange={event => { setEditing(true); onChange(event.target.value); }} />
      {query.length >= 2 && <div className="max-h-56 overflow-y-auto rounded-md border p-1 text-xs" aria-live="polite">
        {matches?.query !== query ? "Searching programs…" : matches.programs.length
          ? matches.programs.map(program => <button type="button" key={program.url + program.title}
              className="block w-full rounded p-2 text-left hover:bg-secondary focus-visible:bg-secondary"
              onMouseDown={event => event.preventDefault()} onClick={() => { setEditing(false); onSelect(program); }}>
              {program.title}{program.level !== "General" && <span className="ml-2 text-muted-foreground">{program.level}</span>}
            </button>)
          : matches.partial ? "No matches in the pages checked. You can enter a program manually." : "No matching programs found."}
      </div>}
    </div></div>
  );
}

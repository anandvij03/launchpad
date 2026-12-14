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

export function UniversityNameField({ value, onChange, onSelect }: Props) {
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<{ query: string; items: RorRecord[]; failed?: boolean }>();
  const query = editing ? value.trim() : "";

  useEffect(() => {
    if (query.length < 3) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ query, filter: "types:education" });
        const response = await fetch(`https://api.ror.org/v2/organizations?${params}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("University search unavailable");
        const data: { items: RorRecord[] } = await response.json();
        if (!controller.signal.aborted) setResult({ query, items: data.items.slice(0, 5) });
      } catch {
        if (!controller.signal.aborted) setResult({ query, items: [], failed: true });
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <div className="min-w-0 flex-1" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false);
    }}>
      <Input
        aria-label="University name"
        placeholder="Search universities…"
        autoComplete="off"
        value={value}
        onChange={(event) => {
          setEditing(true);
          onChange(event.target.value);
        }}
      />
      {query.length >= 3 && (
        <div className="mt-1 rounded-md border border-border p-1 text-xs">
          {result?.query !== query || !result.items.length ? (
            <p role="status" className="p-2 text-muted-foreground">
              {result?.query !== query ? "Searching…" : result.failed
                ? "Search unavailable. You can enter the university manually."
                : "No matches. You can use the name you typed."}
            </p>
          ) : result.items.map(record => {
            const name = (record.names.find(entry => entry.types.includes("ror_display")) ?? record.names[0])?.value;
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

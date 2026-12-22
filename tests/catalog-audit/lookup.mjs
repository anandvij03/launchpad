// Test-only adapter. Run via audit.py with the project's Node dependencies installed.
import { performance } from "node:perf_hooks";
import { channel } from "node:diagnostics_channel";
import { discoverCatalogs, searchCatalogPrograms, subjectDegrees } from "../../lib/universityCatalogs.ts";

const { name, id, expectedId, queries } = JSON.parse(process.argv[2]);
const report = { stage: "institution", timings_ms: {}, searches: {}, pages_requested: 0 };
const clock = () => Math.round(performance.now());
channel("http.client.request.start").subscribe(({ request }) => {
  if (request.path !== "/robots.txt") report.pages_requested++;
});

async function registry(path) {
  const response = await fetch("https://api.ror.org/v2/organizations" + path, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw Error(`ROR returned HTTP ${response.status}`);
  return response.json();
}

try {
  const start = clock();
  let record;
  if (id) {
    record = await registry("/" + encodeURIComponent(id));
  } else {
    const params = new URLSearchParams({ query: name, filter: "types:education" });
    const { items } = await registry("?" + params);
    const visible = items.slice(0, 5);
    report.suggestions = visible.map(item => item.names.find(n => n.types.includes("ror_display"))?.value);
    const rank = visible.findIndex(item => expectedId ? item.id === expectedId
      : item.names.some(n => n.value.toLowerCase() === name.toLowerCase()));
    report.picker_rank = rank >= 0 ? rank + 1 : null;
    report.expected_ror_id = expectedId;
    record = visible[rank];
  }
  report.timings_ms.registry = clock() - start;
  if (record) {
    report.ror_id = record.id;
    report.website = record.links.find(link => link.type === "website")?.value;
    if (report.website) {
      report.stage = "discovery";
      const before = clock();
      const index = await discoverCatalogs(report.website);
      report.timings_ms.discovery = clock() - before;
      report.catalogs = index.catalogs;
      report.partial = index.partial;
      report.entries = {};
      for (const entry of index.entries) {
        const key = entry.level + " " + entry.kind;
        report.entries[key] = (report.entries[key] ?? 0) + 1;
      }
      if (index.catalogs.length) {
        report.stage = index.entries.length ? "indexed" : "empty_index";
        const cache = new Map();
        async function readSubject(url, level, department, campus) {
          const key = JSON.stringify([level, url, department, campus]);
          if (!cache.has(key)) cache.set(key, await subjectDegrees(url, level, department, campus));
          return cache.get(key);
        }
        for (const query of queries) {
          const begun = clock();
          const match = await searchCatalogPrograms(index, query, readSubject);
          report.searches[query] = { ...match, ms: clock() - begun };
        }
      }
    } else report.stage = "missing_website";
  }
} catch (error) {
  report.error = error.message;
}
console.log(JSON.stringify(report));

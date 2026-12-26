export type CatalogLink = { title: string; url: string; level: string };

const queryStopWords = new Set(["in", "of", "the", "and", "for", "at", "to", "with", "a", "an"]);
const tokenSynonyms = new Map<string, string[]>([
  ["ms", ["master", "msc", "m.s", "m.sc", "sm", "meng", "m.eng", "mse", "masc", "mtech"]],
  ["msc", ["master", "ms", "m.s", "m.sc", "sm"]],
  ["meng", ["master", "m.eng", "engineering"]],
  ["mtech", ["master", "m.tech"]],
  ["phd", ["doctor", "doctoral", "ph.d", "dphil", "d.phil", "scd"]],
  ["bs", ["bachelor", "bsc", "b.s", "b.sc", "sb", "beng", "b.eng", "bse", "btech"]],
  ["bsc", ["bachelor", "bs", "b.s", "b.sc", "sb"]],
  ["beng", ["bachelor", "b.eng", "engineering"]],
  ["btech", ["bachelor", "b.tech"]],
  ["ba", ["bachelor", "b.a"]],
  ["ma", ["master", "m.a"]],
  ["cs", ["computer science", "computing"]],
  ["cse", ["computer science"]],
  ["aero", ["aerospace", "aeronautical", "aeronautics", "aeroastro"]],
  ["comp", ["computer", "computing", "computational"]],
  ["mech", ["mechanical"]],
  ["elec", ["electrical", "electronic", "electronics"]],
  ["bio", ["biology", "biological", "bioengineering", "biomedical"]],
  ["chem", ["chemistry", "chemical"]],
  ["math", ["mathematics", "mathematical", "maths"]],
  ["stats", ["statistics", "statistical"]],
  ["env", ["environmental"]],
]);

export function programScore(name: string, query: string): number {
  const title = name.toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  if (title === q) return 1000;
  if (title.startsWith(q)) return 800;
  if (title.includes(q)) return 600;

  // Match compound short names such as AeroAstro against successive word prefixes.
  const words = title.split(/[^a-z0-9.]+/).filter(word => word.length >= 2 && word !== "and");
  if (!q.includes(" ") && q.length >= 6) {
    const alphaWords = title.split(/[^a-z]+/).filter(word => word.length >= 3 && word !== "and");
    for (let i = 1; i < alphaWords.length; i++) {
      for (let split = 3; split <= q.length - 3; split++) {
        if (alphaWords[i - 1].startsWith(q.slice(0, split)) && alphaWords[i].startsWith(q.slice(split))) return 320;
      }
    }
  }

  // Multi-token AND match with prefix and degree-level synonyms (e.g. "MS Aerospace", "PhD Physics").
  const tokens = q.split(/[^a-z0-9.]+/).filter(tok => tok.length >= 2 && !queryStopWords.has(tok));
  if (!tokens.length) return 0;
  let score = 0;
  for (const token of tokens) {
    const normalized = token.replace(/\./g, "");
    if (words.some(word => word.startsWith(token) || word.replace(/\./g, "").startsWith(normalized))) {
      score += 120;
      continue;
    }
    if (title.includes(token)) {
      score += 80;
      continue;
    }
    const syns = tokenSynonyms.get(normalized);
    if (syns && syns.some(syn => title.includes(syn))) {
      score += 70;
      continue;
    }
    return 0;
  }
  return 200 + score;
}

export function matchAndRankPrograms(programs: CatalogLink[], query: string): CatalogLink[] {
  const q = query.trim().toLowerCase();
  if (!q) return programs;
  const scored: { item: CatalogLink; score: number }[] = [];
  for (const item of programs) {
    const score = programScore(item.title, q);
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map(entry => entry.item);
}

import { withAuth } from "@workos-inc/authkit-nextjs";
import {
  AEROSPACE_AUTO_PROBE_COMPANIES,
  discoverFromHackerNews,
  discoverFromListingsFeeds,
  probeCompaniesOnAts,
  type DiscoveredBoard,
} from "@/lib/boardDiscovery";

export async function POST(request: Request) {
  const { user } = await withAuth();
  if (!user) {
    return Response.json({ error: "Sign in to discover company boards." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const mode =
    body?.mode === "probe" || body?.mode === "community" ? body.mode : "community";
  const existingUrls = new Set<string>(
    Array.isArray(body?.existingUrls)
      ? body.existingUrls
          .filter((u: unknown): u is string => typeof u === "string")
          .slice(0, 600)
          .map((u: string) => u.trim().toLowerCase())
      : []
  );

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]);

  if (mode === "probe") {
    const companies = Array.isArray(body?.companies)
      ? body.companies.filter((c: unknown): c is string => typeof c === "string")
      : [];
    if (companies.length === 0) {
      return Response.json(
        { error: "Enter at least one company name to detect its ATS board." },
        { status: 400 }
      );
    }

    const found = await probeCompaniesOnAts(companies, signal, { existingUrls });
    return Response.json({
      discovered: found,
      counts: { hn: 0, listings: 0, probe: found.length },
    });
  }

  const aeroBatch = AEROSPACE_AUTO_PROBE_COMPANIES.slice(0, 12);
  const [aeroBoards, hnBoards, listingBoards] = await Promise.all([
    probeCompaniesOnAts(aeroBatch, signal, { existingUrls }).then((rows) =>
      rows.map((row) => ({ ...row, source: "aerospace" as const }))
    ),
    discoverFromHackerNews(signal, { existingUrls, limit: 120 }),
    discoverFromListingsFeeds(signal, { existingUrls, limit: 200 }),
  ]);

  const merged = new Map<string, DiscoveredBoard>();
  for (const board of [...aeroBoards, ...hnBoards, ...listingBoards]) {
    const key = board.url.toLowerCase();
    if (!merged.has(key)) {
      merged.set(key, board);
    }
  }

  return Response.json({
    discovered: [...merged.values()],
    counts: {
      aerospace: aeroBoards.length,
      hn: hnBoards.length,
      listings: listingBoards.length,
      probe: 0,
    },
  });
}

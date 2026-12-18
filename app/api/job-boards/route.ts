import { withAuth } from "@workos-inc/authkit-nextjs";
import {
  ALL_BOARD_PROVIDERS,
  loadMultipleBoards,
  parseBoardUrl,
  STARTER_JOB_BOARDS,
  type BoardProvider,
} from "@/lib/jobBoards";

const MAX_BOARDS_PER_REQUEST = 40;
const VALID_PROVIDERS = new Set<BoardProvider>(ALL_BOARD_PROVIDERS);

export async function POST(request: Request) {
  const { user } = await withAuth();
  if (!user) {
    return Response.json({ error: "Sign in to load job boards." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const requestedProvider =
    typeof body?.provider === "string" && VALID_PROVIDERS.has(body.provider as BoardProvider)
      ? (body.provider as BoardProvider)
      : "all";
  const searchText =
    typeof body?.searchText === "string" ? body.searchText.trim().slice(0, 100) : "";
  const limit =
    typeof body?.limit === "number" && Number.isFinite(body.limit)
      ? Math.max(1, Math.min(50, Math.floor(body.limit)))
      : 20;

  const rawBoards = Array.isArray(body?.boards) && body.boards.length > 0
    ? body.boards
    : STARTER_JOB_BOARDS;

  if (rawBoards.length > MAX_BOARDS_PER_REQUEST) {
    return Response.json(
      { error: `Select at most ${MAX_BOARDS_PER_REQUEST} company boards at a time.` },
      { status: 400 }
    );
  }

  const validatedBoards: Array<{
    id: string;
    url: string;
    label?: string;
    offset?: number;
    knownTotal?: number;
  }> = [];
  const seenUrls = new Set<string>();

  for (const item of rawBoards) {
    if (!item || typeof item.url !== "string") continue;
    try {
      const parsed = parseBoardUrl(item.url);
      if (requestedProvider !== "all" && parsed.provider !== requestedProvider) {
        continue;
      }
      if (seenUrls.has(parsed.canonicalUrl)) continue;
      seenUrls.add(parsed.canonicalUrl);
      const offset =
        typeof item.offset === "number" && Number.isFinite(item.offset) && item.offset >= 0
          ? Math.floor(item.offset)
          : 0;
      const knownTotal =
        typeof item.knownTotal === "number" && Number.isFinite(item.knownTotal) && item.knownTotal >= 0
          ? Math.floor(item.knownTotal)
          : undefined;
      validatedBoards.push({
        id: typeof item.id === "string" ? item.id : parsed.canonicalUrl,
        url: parsed.canonicalUrl,
        label: typeof item.label === "string" ? item.label.trim().slice(0, 80) : undefined,
        offset,
        knownTotal,
      });
    } catch {
      return Response.json(
        { error: `Invalid board URL: ${String(item.url).slice(0, 120)}` },
        { status: 400 }
      );
    }
  }

  if (validatedBoards.length === 0) {
    return Response.json({ jobs: [], boardStatuses: [] });
  }

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
  const { jobs, boardStatuses } = await loadMultipleBoards(validatedBoards, signal, {
    searchText,
    limit,
  });

  return Response.json({
    jobs,
    boardStatuses,
    loadedAt: Date.now(),
  });
}

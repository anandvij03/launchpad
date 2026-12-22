import { withAuth } from "@workos-inc/authkit-nextjs";
import { ALL_BOARD_PROVIDERS, type BoardProvider } from "@/lib/jobBoards";
import { jobSearchPayload, searchResults } from "@/lib/jobSearch";

const VALID_BOARDS = new Set<BoardProvider>(ALL_BOARD_PROVIDERS);

export async function POST(request: Request) {
  const { user } = await withAuth();
  if (!user) return Response.json({ error: "Sign in to search." }, { status: 401 });
  const key = process.env.THEIRSTACK_API_KEY;
  if (!key) return Response.json({ error: "Cross-company search needs a TheirStack connection. Company boards are available." }, { status: 503 });
  const body = await request.json().catch(() => null);
  const board: "all" | BoardProvider =
    typeof body?.board === "string" && VALID_BOARDS.has(body.board as BoardProvider)
      ? (body.board as BoardProvider)
      : "all";
  if (typeof body?.title !== "string" || body.title.trim().length < 2 || body.title.length > 100 ||
    typeof body.region !== "string" || !/^(?:europe|[A-Z]{2})?$/.test(body.region)) {
    return Response.json({ error: "Enter a role and select a region." }, { status: 400 });
  }
  try {
    const upstream = await fetch("https://api.theirstack.com/v1/jobs/search", {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(jobSearchPayload(body.title, body.region, board)), cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(20000)]),
    });
    if (!upstream.ok) {
      const error = upstream.status === 402 ? "TheirStack credits are exhausted." :
        upstream.status === 429 ? "TheirStack is rate limiting searches. Try again later." :
        "TheirStack could not complete this search. Check the provider connection.";
      return Response.json({ error }, { status: 502 });
    }
    return Response.json({ jobs: searchResults(await upstream.json()) });
  } catch {
    return Response.json({ error: "Could not load search results from TheirStack." }, { status: 502 });
  }
}

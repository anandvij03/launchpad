import { withAuth } from "@workos-inc/authkit-nextjs";
import { loadPostingDetail, parsePostingDetailUrl } from "@/lib/jobBoards";

export async function POST(request: Request) {
  const { user } = await withAuth();
  if (!user) {
    return Response.json({ error: "Sign in to view job details." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";
  if (!rawUrl) {
    return Response.json({ error: "Missing job posting URL." }, { status: 400 });
  }

  try {
    parsePostingDetailUrl(rawUrl);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Unsupported posting URL." },
      { status: 400 }
    );
  }

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);
    const detail = await loadPostingDetail(rawUrl, signal);
    return Response.json({ detail });
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not load full description from employer site.",
      },
      { status: 502 }
    );
  }
}

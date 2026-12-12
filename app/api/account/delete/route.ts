import { getWorkOS, withAuth } from "@workos-inc/authkit-nextjs";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { OAUTH_PKCE_COOKIE_NAME, parseWorkosAuthError } from "@/lib/workosAuthServer";

export async function POST(request: NextRequest) {
  try {
    const originHeader = request.headers.get("origin");
    const hostHeader = request.headers.get("x-forwarded-host") || request.headers.get("host");
    if (originHeader && hostHeader) {
      try {
        if (new URL(originHeader).host !== hostHeader.split(",")[0].trim()) {
          return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
        }
      } catch {
        return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
      }
    }

    const auth = await withAuth();
    if (!auth.user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    try {
      await getWorkOS().userManagement.deleteUser(auth.user.id);
    } catch (err) {
      const parsed = parseWorkosAuthError(err);
      if (parsed.status !== 404) {
        return NextResponse.json(
          { error: parsed.message || "Failed to delete authentication account." },
          { status: parsed.status }
        );
      }
    }

    const cookieStore = await cookies();
    const sessionCookieName = process.env.WORKOS_COOKIE_NAME || "wos-session";
    const cookieDomain = process.env.WORKOS_COOKIE_DOMAIN?.trim() || undefined;
    const isSecure =
      request.url.startsWith("https://") ||
      (process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI || "").startsWith("https://");

    try {
      cookieStore.delete({
        name: sessionCookieName,
        path: "/",
        ...(cookieDomain ? { domain: cookieDomain } : {}),
        secure: isSecure,
      });
    } catch {
      cookieStore.delete(sessionCookieName);
    }

    cookieStore.delete(OAUTH_PKCE_COOKIE_NAME);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const parsed = parseWorkosAuthError(error);
    return NextResponse.json({ error: parsed.message }, { status: parsed.status });
  }
}

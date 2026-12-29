import { getWorkOS, withAuth } from "@workos-inc/authkit-nextjs";
import { ConvexHttpClient } from "convex/browser";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { api } from "@/convex/_generated/api";
import { OAUTH_PKCE_COOKIE_NAME, parseWorkosAuthError } from "@/lib/workosAuthServer";

const RECENT_AUTH_MAX_AGE_MS = 15 * 60 * 1000;

function decodeJwtIatOrAuthTimeMs(accessToken?: string): number | undefined {
  if (!accessToken) return undefined;
  try {
    const parts = accessToken.split(".");
    if (parts.length < 2) return undefined;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = Buffer.from(
      base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "="),
      "base64"
    ).toString("utf8");
    const parsed = JSON.parse(json) as { auth_time?: number; iat?: number };
    const sec =
      typeof parsed.auth_time === "number"
        ? parsed.auth_time
        : typeof parsed.iat === "number"
          ? parsed.iat
          : undefined;
    return sec !== undefined ? sec * 1000 : undefined;
  } catch {
    return undefined;
  }
}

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
    if (!auth.user || !auth.accessToken) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const authTimeMs = decodeJwtIatOrAuthTimeMs(auth.accessToken);
    if (authTimeMs !== undefined && Date.now() - authTimeMs > RECENT_AUTH_MAX_AGE_MS) {
      return NextResponse.json(
        {
          error: "For security, please sign out and sign back in to confirm account deletion.",
          code: "RECENT_AUTH_REQUIRED",
        },
        { status: 401 }
      );
    }

    const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
    if (!convexUrl) {
      return NextResponse.json(
        { error: "Workspace backend is not configured." },
        { status: 500 }
      );
    }

    const convex = new ConvexHttpClient(convexUrl);
    convex.setAuth(auth.accessToken);

    // Stage 1: Persist deletion job + idempotently purge all owned Convex data
    let jobId: string | undefined;
    try {
      const stage1 = await convex.mutation(
        api.workspaces.startOrResumeAccountDeletion,
        {}
      );
      jobId = String(stage1.jobId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to delete workspace data.";
      const isRecentAuth = message.includes("RECENT_AUTH_REQUIRED");
      return NextResponse.json(
        {
          error: isRecentAuth
            ? "Please sign out and sign back in to confirm account deletion."
            : message,
          stage: "convex",
          retryable: !isRecentAuth,
        },
        { status: isRecentAuth ? 401 : 502 }
      );
    }

    // Stage 2: Idempotently delete the WorkOS user (404 counts as already deleted)
    try {
      await getWorkOS().userManagement.deleteUser(auth.user.id);
    } catch (err) {
      const parsed = parseWorkosAuthError(err);
      if (parsed.status !== 404) {
        await convex
          .mutation(api.workspaces.completeAccountDeletionJob, {
            authProviderDeleted: false,
            errorMessage: parsed.message,
          })
          .catch(() => {});
        return NextResponse.json(
          {
            error:
              parsed.message ||
              "Workspace data was deleted, but removing your sign-in account failed. Please retry to finish.",
            stage: "workos",
            jobId,
            retryable: true,
          },
          { status: parsed.status >= 400 ? parsed.status : 502 }
        );
      }
    }

    // Stage 3: Confirm completion on the deletion job ONLY after both sides succeed
    try {
      await convex.mutation(api.workspaces.completeAccountDeletionJob, {
        authProviderDeleted: true,
      });
    } catch {
      return NextResponse.json(
        {
          error:
            "Account removal succeeded, but final confirmation could not be recorded. Please retry shortly.",
          stage: "finalize",
          jobId,
          retryable: true,
        },
        { status: 502 }
      );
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

    return NextResponse.json({ ok: true, status: "completed", jobId });
  } catch (error) {
    const parsed = parseWorkosAuthError(error);
    return NextResponse.json({ error: parsed.message }, { status: parsed.status });
  }
}

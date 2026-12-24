import { authkit, handleAuthkitHeaders } from "@workos-inc/authkit-nextjs";
import type { NextRequest } from "next/server";
import { resolveWorkosRedirectUri } from "@/lib/workosRedirect";

const PUBLIC_PREFIXES = [
  "/communities",
  "/sign-in",
  "/sign-up",
  "/api/auth",
  "/api/extension",
  "/callback",
  "/portal",
  "/error",
  "/privacy",
  "/terms",
];

function isPublicPath(pathname: string): boolean {
  if (pathname === "/") {
    return true;
  }
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const { session, headers } = await authkit(request, {
    redirectUri: resolveWorkosRedirectUri(request),
  });

  if (session.user && (pathname === "/sign-in" || pathname === "/sign-up")) {
    return handleAuthkitHeaders(request, headers, { redirect: "/" });
  }

  if (!session.user && !isPublicPath(pathname)) {
    const target =
      pathname === "/" && !search
        ? "/sign-in"
        : `/sign-in?redirect_url=${encodeURIComponent(`${pathname}${search}`)}`;
    return handleAuthkitHeaders(request, headers, { redirect: target });
  }

  return handleAuthkitHeaders(request, headers);
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};

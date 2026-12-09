import type { NextRequest } from "next/server";

/**
 * Resolves the WorkOS AuthKit callback URI across localhost, Vercel Preview, and Production.
 */
export function resolveWorkosRedirectUri(request: NextRequest): string {
  if (
    process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI &&
    process.env.VERCEL_ENV !== "preview"
  ) {
    return process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI;
  }

  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedHost) {
    return `${forwardedProto || "https"}://${forwardedHost}/callback`;
  }

  return `${request.nextUrl.origin}/callback`;
}

/**
 * Extracts a safe relative post-login return path from an optional `redirect_url` query param.
 */
export function resolveSafeReturnTo(request: NextRequest): string {
  const redirectUrl = request.nextUrl.searchParams.get("redirect_url");
  if (redirectUrl && redirectUrl.startsWith("/") && !redirectUrl.startsWith("//")) {
    return redirectUrl;
  }
  return "/";
}

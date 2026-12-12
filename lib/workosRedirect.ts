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
 * Sanitizes an arbitrary relative return path so post-login redirects never leave the origin
 * or bounce back onto auth pages.
 */
export function resolveSafeReturnPath(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  if (trimmed === "/sign-in" || trimmed.startsWith("/sign-in?") || trimmed === "/sign-up" || trimmed.startsWith("/sign-up?")) {
    return "/";
  }
  return trimmed;
}

/**
 * Extracts a safe relative post-login return path from an optional `redirect_url` query param.
 */
export function resolveSafeReturnTo(request: NextRequest): string {
  return resolveSafeReturnPath(request.nextUrl.searchParams.get("redirect_url"));
}

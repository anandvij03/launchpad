import type { NextRequest } from "next/server";
import { resolveSafeReturnPath } from "@/lib/utils";

export { resolveSafeReturnPath };

const SAFE_HOST_PATTERN = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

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

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProtoRaw = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const safeProto = forwardedProtoRaw === "http" ? "http" : "https";

  if (forwardedHost && SAFE_HOST_PATTERN.test(forwardedHost)) {
    return `${safeProto}://${forwardedHost}/callback`;
  }

  return `${request.nextUrl.origin}/callback`;
}

/**
 * Extracts a safe relative post-login return path from an optional `redirect_url` query param.
 */
export function resolveSafeReturnTo(request: NextRequest): string {
  return resolveSafeReturnPath(request.nextUrl.searchParams.get("redirect_url"));
}

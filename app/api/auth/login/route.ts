import { getSignInUrl, getSignUpUrl } from "@workos-inc/authkit-nextjs";
import { NextRequest, NextResponse } from "next/server";
import { resolveSafeReturnTo, resolveWorkosRedirectUri } from "@/lib/workosRedirect";

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("mode");
  const email = request.nextUrl.searchParams.get("email")?.trim() || undefined;
  const redirectUri = resolveWorkosRedirectUri(request);
  const returnTo = resolveSafeReturnTo(request);

  const authUrl =
    mode === "sign-up"
      ? await getSignUpUrl({ redirectUri, returnTo, loginHint: email })
      : await getSignInUrl({ redirectUri, returnTo, loginHint: email });

  return NextResponse.redirect(authUrl);
}

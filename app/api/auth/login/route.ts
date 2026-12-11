import { getSignInUrl, getSignUpUrl, getWorkOS } from "@workos-inc/authkit-nextjs";
import { NextRequest, NextResponse } from "next/server";
import {
  OAUTH_PKCE_COOKIE_NAME,
  getWorkosClientId,
  sealOAuthPkcePayload,
} from "@/lib/workosAuthServer";
import { resolveSafeReturnTo, resolveWorkosRedirectUri } from "@/lib/workosRedirect";

const DIRECT_OAUTH_PROVIDERS = new Set(["GoogleOAuth", "GitHubOAuth"]);

export async function GET(request: NextRequest) {
  const provider = request.nextUrl.searchParams.get("provider")?.trim();
  const mode = request.nextUrl.searchParams.get("mode");
  const email = request.nextUrl.searchParams.get("email")?.trim() || undefined;
  const redirectUri = resolveWorkosRedirectUri(request);
  const returnTo = resolveSafeReturnTo(request);

  if (provider && DIRECT_OAUTH_PROVIDERS.has(provider)) {
    try {
      const { url, state, codeVerifier } =
        await getWorkOS().userManagement.getAuthorizationUrlWithPKCE({
          provider,
          clientId: getWorkosClientId(),
          redirectUri,
          ...(email ? { loginHint: email } : {}),
        });

      const sealedCookie = sealOAuthPkcePayload({
        state,
        codeVerifier,
        returnTo,
        exp: Date.now() + 10 * 60 * 1000,
      });

      const response = NextResponse.redirect(url);
      response.cookies.set(OAUTH_PKCE_COOKIE_NAME, sealedCookie, {
        httpOnly: true,
        sameSite: "lax",
        secure: redirectUri.startsWith("https://"),
        path: "/callback",
        maxAge: 600,
      });
      return response;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to start OAuth sign-in.";
      const fallbackUrl = new URL("/sign-in", new URL(redirectUri).origin);
      fallbackUrl.searchParams.set("error", message);
      return NextResponse.redirect(fallbackUrl);
    }
  }

  const authUrl =
    mode === "sign-up"
      ? await getSignUpUrl({ redirectUri, returnTo, loginHint: email })
      : await getSignInUrl({ redirectUri, returnTo, loginHint: email });

  return NextResponse.redirect(authUrl);
}

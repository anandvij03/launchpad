import { getWorkOS, handleAuth, saveSession } from "@workos-inc/authkit-nextjs";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  OAUTH_PKCE_COOKIE_NAME,
  getRequestClientInfo,
  getWorkosClientId,
  parseWorkosAuthError,
  unsealOAuthPkcePayload,
} from "@/lib/workosAuthServer";
import { resolveSafeReturnPath, resolveWorkosRedirectUri } from "@/lib/workosRedirect";

const authKitHandler = handleAuth({ returnPathname: "/" });

function buildSignInErrorRedirect(origin: string, message: string): NextResponse {
  const signInUrl = new URL("/sign-in", origin);
  signInUrl.searchParams.set("error", message);
  return NextResponse.redirect(signInUrl);
}

export async function GET(request: NextRequest) {
  const oauthPkceToken = request.cookies.get(OAUTH_PKCE_COOKIE_NAME)?.value;
  const searchParams = request.nextUrl.searchParams;
  const oauthError = searchParams.get("error");
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  if (oauthPkceToken) {
    const redirectUri = resolveWorkosRedirectUri(request);
    const appOrigin = new URL(redirectUri).origin;
    const cookieStore = await cookies();
    cookieStore.set(OAUTH_PKCE_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: redirectUri.startsWith("https://"),
      path: "/callback",
      maxAge: 0,
    });

    if (oauthError) {
      const desc =
        searchParams.get("error_description") ||
        (oauthError === "access_denied"
          ? "Sign-in was canceled."
          : `OAuth error: ${oauthError}`);
      return buildSignInErrorRedirect(appOrigin, desc);
    }

    const payload = unsealOAuthPkcePayload(oauthPkceToken);
    if (!payload || !code || !state || payload.state !== state) {
      return buildSignInErrorRedirect(
        appOrigin,
        "Your sign-in session expired or could not be verified. Please try again."
      );
    }

    try {
      const authResponse = await getWorkOS().userManagement.authenticateWithCode({
        clientId: getWorkosClientId(),
        code,
        codeVerifier: payload.codeVerifier,
        ...getRequestClientInfo(request),
      });

      await saveSession(authResponse, request);
      const destination = new URL(resolveSafeReturnPath(payload.returnTo), appOrigin);
      return NextResponse.redirect(destination);
    } catch (error) {
      const parsed = parseWorkosAuthError(error);
      return buildSignInErrorRedirect(appOrigin, parsed.message);
    }
  }

  return authKitHandler(request);
}

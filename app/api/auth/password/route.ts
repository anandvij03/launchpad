import { getWorkOS, saveSession } from "@workos-inc/authkit-nextjs";
import { NextRequest, NextResponse } from "next/server";
import {
  consumeResendCooldown,
  getRequestClientInfo,
  getWorkosClientId,
  parseWorkosAuthError,
  PENDING_VERIFICATION_COOKIE_NAME,
  sealPendingVerificationPayload,
  unsealPendingVerificationPayload,
} from "@/lib/workosAuthServer";
import { resolveSafeReturnPath } from "@/lib/workosRedirect";

interface PasswordRequestBody {
  action?:
    | "sign-in"
    | "sign-up"
    | "verify-email"
    | "resend-verification"
    | "verify-radar"
    | "forgot-password";
  email?: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  code?: string;
  pendingAuthenticationToken?: string;
  radarChallengeId?: string;
  userId?: string;
  redirectUrl?: string;
}

export async function POST(request: NextRequest) {
  let body: PasswordRequestBody;
  try {
    body = (await request.json()) as PasswordRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const action = body.action;
  const email = body.email?.trim() || "";
  const password = body.password || "";
  const redirectTo = resolveSafeReturnPath(body.redirectUrl);
  const workos = getWorkOS();

  try {
    if (action === "sign-in") {
      if (!email || !password) {
        return NextResponse.json(
          { error: "Email and password are required." },
          { status: 400 }
        );
      }

      const authResponse = await workos.userManagement.authenticateWithPassword({
        clientId: getWorkosClientId(),
        email,
        password,
        ...getRequestClientInfo(request),
      });

      await saveSession(authResponse, request);
      return NextResponse.json({ ok: true, redirectTo });
    }

    if (action === "sign-up") {
      if (!email || !password) {
        return NextResponse.json(
          { error: "Email and password are required." },
          { status: 400 }
        );
      }

      await workos.userManagement.createUser({
        email,
        password,
        firstName: body.firstName?.trim() || undefined,
        lastName: body.lastName?.trim() || undefined,
      });

      const authResponse = await workos.userManagement.authenticateWithPassword({
        clientId: getWorkosClientId(),
        email,
        password,
        ...getRequestClientInfo(request),
      });

      await saveSession(authResponse, request);
      return NextResponse.json({ ok: true, redirectTo });
    }

    if (action === "verify-email") {
      const code = body.code?.trim() || "";
      const pendingAuthenticationToken = body.pendingAuthenticationToken?.trim() || "";
      if (!code || !pendingAuthenticationToken) {
        return NextResponse.json(
          { error: "Verification code and session token are required." },
          { status: 400 }
        );
      }

      const authResponse =
        await workos.userManagement.authenticateWithEmailVerification({
          clientId: getWorkosClientId(),
          code,
          pendingAuthenticationToken,
          ...getRequestClientInfo(request),
        });

      await saveSession(authResponse, request);
      return NextResponse.json({ ok: true, redirectTo });
    }

    if (action === "resend-verification") {
      // Fix #9: Resolve recipient strictly from the server-sealed pending challenge cookie.
      // Ignore any client-supplied userId and return a uniform response across all cases.
      const uniformOk = () =>
        NextResponse.json({
          ok: true,
          message:
            "If a verification challenge is active, a fresh code will arrive shortly.",
        });

      const sealed = request.cookies.get(PENDING_VERIFICATION_COOKIE_NAME)?.value;
      const pending = sealed ? unsealPendingVerificationPayload(sealed) : null;
      if (!pending) {
        return uniformOk();
      }

      const { ipAddress } = getRequestClientInfo(request);
      if (!consumeResendCooldown(pending.userId, ipAddress || "")) {
        return uniformOk();
      }

      try {
        await workos.userManagement.sendVerificationEmail({
          userId: pending.userId,
        });
      } catch {
        // Uniform public response prevents account/challenge enumeration
      }
      return uniformOk();
    }

    if (action === "verify-radar") {
      const code = body.code?.trim() || "";
      const pendingAuthenticationToken = body.pendingAuthenticationToken?.trim() || "";
      const radarChallengeId = body.radarChallengeId?.trim() || "";
      if (!code || !pendingAuthenticationToken || !radarChallengeId) {
        return NextResponse.json(
          { error: "Verification code and challenge state are required." },
          { status: 400 }
        );
      }

      const authResponse =
        await workos.userManagement.authenticateWithRadarEmailChallenge({
          clientId: getWorkosClientId(),
          code,
          radarChallengeId,
          pendingAuthenticationToken,
          ...getRequestClientInfo(request),
        });

      await saveSession(authResponse, request);
      return NextResponse.json({ ok: true, redirectTo });
    }

    if (action === "forgot-password") {
      if (!email) {
        return NextResponse.json(
          { error: "Please enter your email address." },
          { status: 400 }
        );
      }

      try {
        await workos.userManagement.createPasswordReset({ email });
      } catch (err) {
        const parsed = parseWorkosAuthError(err);
        if (parsed.status === 429 || parsed.status === 500) {
          return NextResponse.json({ error: parsed.message }, { status: parsed.status });
        }
        // Avoid revealing whether an email is registered on 400/404.
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported auth action." }, { status: 400 });
  } catch (error) {
    const parsed = parseWorkosAuthError(error);

    if (parsed.code === "email_verification_required" && parsed.pendingAuthenticationToken) {
      const response = NextResponse.json(
        {
          step: "email-verification",
          email,
          pendingAuthenticationToken: parsed.pendingAuthenticationToken,
          message: parsed.message,
        },
        { status: 202 }
      );
      if (parsed.userId) {
        const isSecure =
          request.url.startsWith("https://") ||
          (process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI || "").startsWith("https://");
        response.cookies.set(
          PENDING_VERIFICATION_COOKIE_NAME,
          sealPendingVerificationPayload({
            userId: parsed.userId,
            exp: Date.now() + 15 * 60 * 1000,
          }),
          {
            httpOnly: true,
            sameSite: "lax",
            secure: isSecure,
            path: "/",
            maxAge: 15 * 60,
          }
        );
      }
      return response;
    }

    if (
      parsed.code === "radar_email_challenge" &&
      parsed.pendingAuthenticationToken &&
      parsed.radarChallengeId
    ) {
      return NextResponse.json(
        {
          step: "radar-challenge",
          email,
          pendingAuthenticationToken: parsed.pendingAuthenticationToken,
          radarChallengeId: parsed.radarChallengeId,
          message: parsed.message,
        },
        { status: 202 }
      );
    }

    return NextResponse.json(
      {
        error: parsed.message,
        code: parsed.code,
      },
      { status: parsed.status }
    );
  }
}

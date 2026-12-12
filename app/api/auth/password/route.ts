import { getWorkOS, saveSession } from "@workos-inc/authkit-nextjs";
import { NextRequest, NextResponse } from "next/server";
import {
  getRequestClientInfo,
  getWorkosClientId,
  parseWorkosAuthError,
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
      const userId = body.userId?.trim() || "";
      if (!userId) {
        return NextResponse.json(
          { error: "Unable to resend verification code for this session. Try signing in again." },
          { status: 400 }
        );
      }
      await workos.userManagement.sendVerificationEmail({ userId });
      return NextResponse.json({ ok: true });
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
      return NextResponse.json(
        {
          step: "email-verification",
          email,
          pendingAuthenticationToken: parsed.pendingAuthenticationToken,
          userId: parsed.userId,
          message: parsed.message,
        },
        { status: 202 }
      );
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

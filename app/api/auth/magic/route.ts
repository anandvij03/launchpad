import { getWorkOS, saveSession } from "@workos-inc/authkit-nextjs";
import { NextRequest, NextResponse } from "next/server";
import {
  getRequestClientInfo,
  getWorkosClientId,
  parseWorkosAuthError,
} from "@/lib/workosAuthServer";
import { resolveSafeReturnPath } from "@/lib/workosRedirect";

interface MagicRequestBody {
  action?: "send" | "verify";
  email?: string;
  code?: string;
  redirectUrl?: string;
}

export async function POST(request: NextRequest) {
  let body: MagicRequestBody;
  try {
    body = (await request.json()) as MagicRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const action = body.action;
  const email = body.email?.trim() || "";
  const redirectTo = resolveSafeReturnPath(body.redirectUrl);
  const workos = getWorkOS();

  try {
    if (action === "send") {
      if (!email) {
        return NextResponse.json(
          { error: "Please enter your email address." },
          { status: 400 }
        );
      }

      await workos.userManagement.createMagicAuth({ email });
      return NextResponse.json({ ok: true, email });
    }

    if (action === "verify") {
      const code = body.code?.trim() || "";
      if (!email || !code) {
        return NextResponse.json(
          { error: "Email and 6-digit code are required." },
          { status: 400 }
        );
      }

      const authResponse = await workos.userManagement.authenticateWithMagicAuth({
        clientId: getWorkosClientId(),
        email,
        code,
        ...getRequestClientInfo(request),
      });

      await saveSession(authResponse, request);
      return NextResponse.json({ ok: true, redirectTo });
    }

    return NextResponse.json({ error: "Unsupported magic auth action." }, { status: 400 });
  } catch (error) {
    const parsed = parseWorkosAuthError(error);
    return NextResponse.json(
      { error: parsed.message, code: parsed.code },
      { status: parsed.status }
    );
  }
}

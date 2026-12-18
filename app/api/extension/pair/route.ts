import { withAuth } from "@workos-inc/authkit-nextjs";
import { NextRequest, NextResponse } from "next/server";
import {
  isSameOriginPostRequest,
  isValidChromeExtensionId,
  sealExtensionPairingToken,
} from "@/lib/extensionAuth";

export async function POST(request: NextRequest) {
  if (!isSameOriginPostRequest(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }

  const auth = await withAuth();
  if (!auth.user || !auth.accessToken) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  let body: { extensionId?: string };
  try {
    body = (await request.json()) as { extensionId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const extensionId = body.extensionId?.trim();
  if (!isValidChromeExtensionId(extensionId)) {
    return NextResponse.json(
      { error: "Provide a valid 32-character Chrome extension ID." },
      { status: 400 }
    );
  }

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
  if (!convexUrl) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_CONVEX_URL is not configured on this server." },
      { status: 500 }
    );
  }

  const pairingToken = sealExtensionPairingToken({
    userId: auth.user.id,
    extensionId,
  });

  return NextResponse.json({
    pairingToken,
    accessToken: auth.accessToken,
    convexUrl,
    appUrl: request.nextUrl.origin,
    user: {
      id: auth.user.id,
      email: auth.user.email,
      firstName: auth.user.firstName,
      lastName: auth.user.lastName,
    },
  });
}

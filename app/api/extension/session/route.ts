import { refreshSession, withAuth } from "@workos-inc/authkit-nextjs";
import { NextRequest, NextResponse } from "next/server";
import {
  buildExtensionCorsHeaders,
  isAllowedExtensionReferer,
  parseChromeExtensionOrigin,
  unsealExtensionPairingToken,
} from "@/lib/extensionAuth";

async function handleExtensionSession(request: NextRequest, defaultForceRefresh: boolean) {
  const rawOrigin = request.headers.get("origin");
  const extOrigin = parseChromeExtensionOrigin(rawOrigin);

  // Reject any browser web origin (http:// or https://).
  // Note: Chrome may omit `Origin` on extension GET requests when host_permissions are granted.
  if (rawOrigin && !extOrigin) {
    return NextResponse.json(
      { error: "Requests must originate from the paired Chrome extension." },
      { status: 403 }
    );
  }

  const corsHeaders = extOrigin ? buildExtensionCorsHeaders(extOrigin.origin) : undefined;
  const pairingToken = request.headers.get("x-launchpad-pairing-token");
  const pairing = unsealExtensionPairingToken(pairingToken);
  if (!pairing) {
    return NextResponse.json(
      { error: "Invalid or expired extension pairing. Reconnect from Launchpad." },
      { status: 401, headers: corsHeaders }
    );
  }

  if (extOrigin && pairing.extensionId !== extOrigin.extensionId) {
    return NextResponse.json(
      { error: "Extension ID mismatch. Reconnect from Launchpad." },
      { status: 403, headers: corsHeaders }
    );
  }

  if (!isAllowedExtensionReferer(request.headers.get("referer"), pairing.extensionId)) {
    return NextResponse.json(
      { error: "Invalid extension referer." },
      { status: 403, headers: corsHeaders }
    );
  }

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (!extOrigin && secFetchSite && secFetchSite !== "none") {
    return NextResponse.json(
      { error: "Cross-site requests are not allowed." },
      { status: 403, headers: corsHeaders }
    );
  }

  let forceRefresh = defaultForceRefresh;
  if (request.method === "POST") {
    try {
      const body = (await request.json()) as { refresh?: boolean };
      if (typeof body?.refresh === "boolean") {
        forceRefresh = body.refresh;
      }
    } catch {
      // Empty body defaults to defaultForceRefresh
    }
  }

  const auth = forceRefresh ? await refreshSession() : await withAuth();
  if (!auth.user || !auth.accessToken) {
    return NextResponse.json(
      { error: "Launchpad session expired. Sign in to Launchpad and reconnect." },
      { status: 401, headers: corsHeaders }
    );
  }

  if (auth.user.id !== pairing.userId) {
    return NextResponse.json(
      { error: "Signed-in Launchpad user does not match this paired extension." },
      { status: 403, headers: corsHeaders }
    );
  }

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
  if (!convexUrl) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_CONVEX_URL is not configured." },
      { status: 500, headers: corsHeaders }
    );
  }

  return NextResponse.json(
    {
      accessToken: auth.accessToken,
      convexUrl,
      user: {
        id: auth.user.id,
        email: auth.user.email,
        firstName: auth.user.firstName,
        lastName: auth.user.lastName,
      },
    },
    { status: 200, headers: corsHeaders }
  );
}

export async function OPTIONS(request: NextRequest) {
  const extOrigin = parseChromeExtensionOrigin(request.headers.get("origin"));
  if (!extOrigin) {
    return new NextResponse(null, { status: 403 });
  }
  return new NextResponse(null, {
    status: 204,
    headers: buildExtensionCorsHeaders(extOrigin.origin),
  });
}

export async function GET(request: NextRequest) {
  return handleExtensionSession(request, false);
}

export async function POST(request: NextRequest) {
  return handleExtensionSession(request, true);
}

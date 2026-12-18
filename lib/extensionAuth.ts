import crypto from "node:crypto";
import type { NextRequest } from "next/server";

const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;
const PAIRING_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export interface ExtensionPairingPayload {
  userId: string;
  extensionId: string;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
}

function getPairingCipherKey(): Buffer {
  const secret = process.env.WORKOS_COOKIE_PASSWORD?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("WORKOS_COOKIE_PASSWORD must be configured (32+ characters).");
  }
  return crypto
    .createHash("sha256")
    .update(`launchpad-extension-pairing:${secret}`, "utf8")
    .digest();
}

export function isValidChromeExtensionId(value?: string | null): value is string {
  return Boolean(value && EXTENSION_ID_PATTERN.test(value.trim()));
}

/**
 * Extracts and validates a `chrome-extension://<id>` Origin header.
 */
export function parseChromeExtensionOrigin(originHeader?: string | null): {
  origin: string;
  extensionId: string;
} | null {
  if (!originHeader) return null;
  const trimmed = originHeader.trim();
  const match = trimmed.match(/^chrome-extension:\/\/([a-p]{32})$/);
  if (!match) return null;
  return { origin: trimmed, extensionId: match[1] };
}

export function isAllowedExtensionReferer(
  refererHeader: string | null,
  expectedExtensionId: string
): boolean {
  if (!refererHeader) return true;
  return refererHeader.trim().startsWith(`chrome-extension://${expectedExtensionId}/`);
}

export function buildExtensionCorsHeaders(extensionOrigin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": extensionOrigin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Launchpad-Pairing-Token",
    Vary: "Origin",
  };
}

export function isSameOriginPostRequest(request: NextRequest): boolean {
  const originHeader = request.headers.get("origin");
  const hostHeader = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!originHeader || !hostHeader) {
    return true;
  }
  try {
    return new URL(originHeader).host === hostHeader.split(",")[0].trim();
  } catch {
    return false;
  }
}

export function sealExtensionPairingToken(params: {
  userId: string;
  extensionId: string;
}): string {
  if (!isValidChromeExtensionId(params.extensionId)) {
    throw new Error("Invalid Chrome extension ID.");
  }
  const now = Date.now();
  const payload: ExtensionPairingPayload = {
    userId: params.userId,
    extensionId: params.extensionId.trim(),
    issuedAt: now,
    expiresAt: now + PAIRING_TTL_MS,
    nonce: crypto.randomBytes(12).toString("base64url"),
  };
  const key = getPairingCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encoded = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(encoded), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function unsealExtensionPairingToken(token?: string | null): ExtensionPairingPayload | null {
  if (!token) return null;
  try {
    const raw = Buffer.from(token.trim(), "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", getPairingCipherKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted) as Partial<ExtensionPairingPayload>;
    if (
      typeof parsed.userId !== "string" ||
      !isValidChromeExtensionId(parsed.extensionId) ||
      typeof parsed.issuedAt !== "number" ||
      typeof parsed.expiresAt !== "number" ||
      typeof parsed.nonce !== "string" ||
      parsed.expiresAt < Date.now()
    ) {
      return null;
    }
    return parsed as ExtensionPairingPayload;
  } catch {
    return null;
  }
}

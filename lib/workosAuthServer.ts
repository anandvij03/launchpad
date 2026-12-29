import crypto from "node:crypto";
import dns from "node:dns";
import type { NextRequest } from "next/server";

// Prefer IPv4 first on Windows/dual-stack networks where broken IPv6 causes fetch timeouts.
dns.setDefaultResultOrder("ipv4first");

export const OAUTH_PKCE_COOKIE_NAME = "launchpad_oauth_pkce";
export const PENDING_VERIFICATION_COOKIE_NAME = "launchpad_pending_verify";
export const RESEND_COOLDOWN_MS = 60 * 1000;

export interface PendingVerificationPayload {
  userId: string;
  exp: number;
}

const recipientCooldowns = new Map<string, number>();
const clientCooldowns = new Map<string, number>();

export function sealPendingVerificationPayload(
  payload: PendingVerificationPayload
): string {
  const key = getCookieCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encoded = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(encoded), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function unsealPendingVerificationPayload(
  token: string
): PendingVerificationPayload | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", getCookieCipherKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted) as Partial<PendingVerificationPayload>;
    if (
      typeof parsed.userId !== "string" ||
      !parsed.userId.trim() ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { userId: parsed.userId, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function consumeResendCooldown(
  recipientKey: string,
  clientKey: string,
  cooldownMs = RESEND_COOLDOWN_MS,
  now = Date.now()
): boolean {
  const prune = (map: Map<string, number>) => {
    if (map.size > 2000) {
      for (const [k, exp] of map) {
        if (exp <= now) map.delete(k);
      }
    }
  };
  prune(recipientCooldowns);
  prune(clientCooldowns);

  const recUntil = recipientCooldowns.get(recipientKey) ?? 0;
  const cliUntil = clientKey ? (clientCooldowns.get(clientKey) ?? 0) : 0;
  if (recUntil > now || cliUntil > now) {
    return false;
  }
  recipientCooldowns.set(recipientKey, now + cooldownMs);
  if (clientKey) {
    clientCooldowns.set(clientKey, now + cooldownMs);
  }
  return true;
}

export function resetResendCooldownsForTest(): void {
  recipientCooldowns.clear();
  clientCooldowns.clear();
}

export interface OAuthPkcePayload {
  state: string;
  codeVerifier: string;
  returnTo: string;
  exp: number;
}

export interface ParsedWorkosAuthError {
  status: number;
  message: string;
  code?: string;
  pendingAuthenticationToken?: string;
  radarChallengeId?: string;
  userId?: string;
}

export function getWorkosClientId(): string {
  const clientId = process.env.WORKOS_CLIENT_ID?.trim();
  if (!clientId) {
    throw new Error("WORKOS_CLIENT_ID is not configured on the server.");
  }
  return clientId;
}

function getCookieCipherKey(): Buffer {
  const secret = process.env.WORKOS_COOKIE_PASSWORD?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("WORKOS_COOKIE_PASSWORD must be configured (32+ characters).");
  }
  return crypto.createHash("sha256").update(secret, "utf8").digest();
}

export function sealOAuthPkcePayload(payload: OAuthPkcePayload): string {
  const key = getCookieCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encoded = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(encoded), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function unsealOAuthPkcePayload(token: string): OAuthPkcePayload | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) {
      return null;
    }
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", getCookieCipherKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted) as Partial<OAuthPkcePayload>;
    if (
      typeof parsed.state !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.returnTo !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return parsed as OAuthPkcePayload;
  } catch {
    return null;
  }
}

export function getRequestClientInfo(request: NextRequest): {
  ipAddress?: string;
  userAgent?: string;
} {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress =
    forwardedFor?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    undefined;
  const userAgent = request.headers.get("user-agent")?.trim() || undefined;
  return { ipAddress, userAgent };
}

function extractFirstValidationMessage(errors: unknown): string | undefined {
  if (!Array.isArray(errors) || errors.length === 0) {
    return undefined;
  }
  const first = errors[0];
  if (first && typeof first === "object" && "message" in first && typeof first.message === "string") {
    return first.message;
  }
  return undefined;
}

export function parseWorkosAuthError(error: unknown): ParsedWorkosAuthError {
  if (!error || typeof error !== "object") {
    return { status: 500, message: "Authentication failed. Please try again." };
  }

  const errObj = error as {
    name?: string;
    status?: number;
    code?: string;
    error?: string;
    errorDescription?: string;
    message?: string;
    pendingAuthenticationToken?: string;
    radarChallengeId?: string;
    errors?: unknown[];
    rawData?: {
      code?: string;
      message?: string;
      error_description?: string;
      pending_authentication_token?: string;
      radar_challenge_id?: string;
      user?: { id?: string };
      errors?: unknown[];
    };
  };

  const code = errObj.code ?? errObj.rawData?.code ?? errObj.error;
  const pendingAuthenticationToken =
    errObj.pendingAuthenticationToken ?? errObj.rawData?.pending_authentication_token;
  const radarChallengeId = errObj.radarChallengeId ?? errObj.rawData?.radar_challenge_id;
  const userId = errObj.rawData?.user?.id;

  if (code === "email_verification_required" && pendingAuthenticationToken) {
    return {
      status: 403,
      code,
      pendingAuthenticationToken,
      userId,
      message: "Please enter the verification code sent to your email address.",
    };
  }

  if (code === "radar_email_challenge" && pendingAuthenticationToken && radarChallengeId) {
    return {
      status: 403,
      code,
      pendingAuthenticationToken,
      radarChallengeId,
      message: "For security, enter the verification code sent to your email.",
    };
  }

  if (
    code === "organization_selection_required" ||
    code === "mfa_enrollment" ||
    code === "mfa_challenge" ||
    code === "mfa_verification" ||
    code === "sso_required"
  ) {
    return {
      status: 403,
      code,
      message: "Additional verification is required. Please use Hosted AuthKit SSO below.",
    };
  }

  if (code === "email_not_available") {
    return {
      status: 409,
      code,
      message: "An account with this email already exists. Sign in with Password, Email Code, or OAuth instead.",
    };
  }

  if (code === "invalid_credentials") {
    return {
      status: 401,
      code,
      message: "Incorrect email or password.",
    };
  }

  if (errObj.name === "RateLimitExceededException" || errObj.status === 429) {
    return {
      status: 429,
      code,
      message: "Too many attempts. Please wait a moment and try again.",
    };
  }

  if (errObj.name === "NoApiKeyProvidedException") {
    return {
      status: 500,
      code,
      message: "WORKOS_API_KEY is not configured on the server.",
    };
  }

  const rawValidationMsg =
    extractFirstValidationMessage(errObj.errors) ??
    extractFirstValidationMessage(errObj.rawData?.errors);

  // Surface underlying Node fetch/TLS cause (e.g. UNABLE_TO_VERIFY_LEAF_SIGNATURE or ETIMEDOUT)
  let causeCode: string | undefined;
  let causeMsg: string | undefined;
  let cursor: unknown = (error as { cause?: unknown }).cause;
  for (let depth = 0; depth < 3 && cursor && typeof cursor === "object"; depth++) {
    const c = cursor as { code?: string; message?: string; cause?: unknown };
    if (c.code) causeCode = c.code;
    if (c.message) causeMsg = c.message;
    cursor = c.cause;
  }

  if (
    causeCode &&
    [
      "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      "SELF_SIGNED_CERT_IN_CHAIN",
      "CERT_HAS_EXPIRED",
      "DEPTH_ZERO_SELF_SIGNED_CERT",
    ].includes(causeCode)
  ) {
    return {
      status: 502,
      code: causeCode,
      message: `TLS certificate check failed reaching WorkOS (${causeCode}). On Windows, start dev server with $env:NODE_OPTIONS="--use-system-ca".`,
    };
  }

  if (errObj.message?.includes("fetch failed")) {
    console.error("[WorkOS Auth Network Error]", error);
    const detail = [causeCode, causeMsg].filter(Boolean).join(": ");
    return {
      status: 502,
      code: causeCode || "network_error",
      message: detail
        ? `Could not reach authentication server (${detail}). If on Windows, ensure NODE_OPTIONS="--use-system-ca" is set and your network allows api.workos.com.`
        : "Could not reach authentication server (fetch failed). If on Windows, ensure NODE_OPTIONS=\"--use-system-ca\" is set.",
    };
  }

  const message =
    errObj.errorDescription ||
    errObj.rawData?.error_description ||
    rawValidationMsg ||
    errObj.rawData?.message ||
    errObj.message ||
    "Authentication failed. Please try again.";

  const status = typeof errObj.status === "number" && errObj.status >= 400 && errObj.status < 600
    ? errObj.status
    : 400;

  return { status, code, message };
}

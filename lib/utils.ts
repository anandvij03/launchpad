import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
});

export function formatDate(date: number | string | Date | null | undefined): string {
  if (date === null || date === undefined || date === "") return "—";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "—";
  return DATE_FORMATTER.format(d);
}

/**
 * Formats a Unix ms timestamp (or Date/string) into a local YYYY-MM-DD string
 * for <input type="date">, avoiding UTC off-by-one shifts.
 */
export function toDateInputValue(date?: number | string | Date | null): string {
  if (date === null || date === undefined || date === "") return "";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Parses a YYYY-MM-DD <input type="date"> string at local noon (12:00:00)
 * so both local and UTC calendar dates stay aligned without timezone drift.
 */
export function fromDateInputValue(val: string): number | null {
  if (!val) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (match) {
    const [, y, m, d] = match;
    const localNoon = new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0);
    return isNaN(localNoon.getTime()) ? null : localNoon.getTime();
  }
  const parsed = new Date(val).getTime();
  return isNaN(parsed) ? null : parsed;
}

/**
 * Validates and normalizes an external URL so only safe web/mailto schemes
 * (http, https, mailto) are ever emitted into anchor href attributes.
 */
export function toSafeExternalUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:"
    ) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    // Reject explicit non-http(s)/mailto schemes like javascript:, data:, vbscript:
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return undefined;
    }
    // Upgrade bare hostnames/paths safely
    try {
      const normalized = new URL(`https://${trimmed}`);
      return normalized.toString();
    } catch {
      return undefined;
    }
  }
}

/**
 * Sanitizes a post-login return path so redirects stay strictly same-origin
 * (rejecting `//`, `/\`, control characters, or auth page loops).
 */
export function resolveSafeReturnPath(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f]/.test(trimmed)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(trimmed, "https://launchpad.local");
    if (parsed.origin !== "https://launchpad.local") {
      return "/";
    }
  } catch {
    return "/";
  }

  if (
    trimmed === "/sign-in" ||
    trimmed.startsWith("/sign-in?") ||
    trimmed === "/sign-up" ||
    trimmed.startsWith("/sign-up?")
  ) {
    return "/";
  }
  return trimmed;
}

/**
 * Strips Convex transport/stack wrappers (`[CONVEX A(...)]`, `[Request ID: ...]`,
 * `Server Error Uncaught Error:`, `at async handler (...) Called by client`) so
 * client UI shows clean, readable messages to users.
 */
export function formatUserErrorMessage(
  err: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (!err) return fallback;

  if (typeof err === "object" && err !== null && "data" in err) {
    const data = (err as { data?: unknown }).data;
    if (typeof data === "string" && data.trim()) {
      return data.trim();
    }
    if (
      typeof data === "object" &&
      data !== null &&
      "message" in data &&
      typeof (data as { message?: unknown }).message === "string"
    ) {
      const msg = (data as { message: string }).message.trim();
      if (msg) return msg;
    }
  }

  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "";
  if (!raw.trim()) return fallback;

  const cleaned = raw
    .replace(/^\[CONVEX [^\]]+\]\s*/i, "")
    .replace(/^\[Request ID: [^\]]+\]\s*/i, "")
    .replace(/^Server Error\s*/i, "")
    .replace(/^Uncaught (?:ConvexError|Error):\s*/i, "")
    .replace(/\s+at\s+(?:async\s+)?[\w$.<>]+\s+\([^)]*\)\s*(?:Called by client)?\s*$/i, "")
    .replace(/\s+Called by client\s*$/i, "")
    .trim();

  return cleaned || fallback;
}

export function isAiConfigErrorMessage(message: string): boolean {
  return /api key|ai setup|byok|ai credits|http 401|http 403|http 404|http 429|zdr|model/i.test(
    message
  );
}

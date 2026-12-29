export const ARCHIVE_SCHEMA_VERSION = 1;
export const MAX_IMPORT_JSON_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_IMPORT_FILES = 50;
export const MAX_IMPORT_FILE_BYTES = 20 * 1024 * 1024; // 20 MB per file
export const MAX_IMPORT_TOTAL_BYTES = 100 * 1024 * 1024; // 100 MB total across files
export const MAX_IMPORT_RECORDS_PER_TABLE = 5000;
export const MAX_REDIRECT_HOPS = 3;

export const IMPORTABLE_TABLE_KEYS = [
  "organizations",
  "persons",
  "programs",
  "grad_applications",
  "opportunities",
  "applications",
  "documents",
  "essay_drafts",
  "test_preps",
  "scholarships",
  "notes",
  "deadline_events",
  "recommender_messages",
] as const;

export function getApprovedArchiveOrigins(
  convexUrl?: string,
  extraOriginsCsv?: string
): string[] {
  const origins = new Set<string>();
  const candidates = [
    convexUrl,
    ...(extraOriginsCsv ? extraOriginsCsv.split(",") : []),
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:") {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed configured origin entries
    }
  }
  return [...origins];
}

export function isApprovedArchiveUrl(
  rawUrl: string,
  approvedOrigins: string[]
): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "Malformed file URL" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, reason: `Unsupported protocol (${parsed.protocol})` };
  }
  if (!approvedOrigins.includes(parsed.origin)) {
    return {
      ok: false,
      reason: `Unapproved source origin (${parsed.origin})`,
    };
  }
  return { ok: true, url: parsed };
}

export interface ValidatedArchiveResult {
  schemaVersion: number;
  tableCounts: Array<{ key: string; count: number }>;
  totalRecords: number;
  storageDocsCount: number;
  warnings: string[];
}

export function validateArchiveSchema(
  parsed: unknown,
  opts?: { maxFiles?: number; maxRecordsPerTable?: number }
): ValidatedArchiveResult {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid archive: expected a Launchpad JSON object.");
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.redacted === true) {
    throw new Error(
      "This is a shareable redacted export and cannot be imported. Export a Full Personal Archive (Unredacted JSON) first."
    );
  }

  let schemaVersion = ARCHIVE_SCHEMA_VERSION;
  if (obj.schema_version !== undefined) {
    if (
      typeof obj.schema_version !== "number" ||
      !Number.isInteger(obj.schema_version) ||
      obj.schema_version !== ARCHIVE_SCHEMA_VERSION
    ) {
      throw new Error(
        `Unsupported archive schema version (${String(obj.schema_version)}). Expected version ${ARCHIVE_SCHEMA_VERSION}.`
      );
    }
    schemaVersion = obj.schema_version;
  }

  const maxRecords = opts?.maxRecordsPerTable ?? MAX_IMPORT_RECORDS_PER_TABLE;
  const maxFiles = opts?.maxFiles ?? MAX_IMPORT_FILES;
  const tableCounts: Array<{ key: string; count: number }> = [];
  let totalRecords = 0;

  for (const key of IMPORTABLE_TABLE_KEYS) {
    const val = obj[key];
    if (val === undefined) continue;
    if (!Array.isArray(val)) {
      throw new Error(`Invalid archive: "${key}" must be an array.`);
    }
    if (val.length > maxRecords) {
      throw new Error(
        `Archive exceeds maximum allowed records for "${key}" (${val.length} > ${maxRecords}).`
      );
    }
    for (let i = 0; i < val.length; i++) {
      if (!val[i] || typeof val[i] !== "object" || Array.isArray(val[i])) {
        throw new Error(`Invalid record at "${key}[${i}]": expected an object.`);
      }
    }
    if (val.length > 0) {
      tableCounts.push({ key, count: val.length });
      totalRecords += val.length;
    }
  }

  if (totalRecords === 0) {
    throw new Error("No importable Launchpad records were found in this JSON file.");
  }

  const docs = Array.isArray(obj.documents)
    ? (obj.documents as Array<Record<string, unknown>>)
    : [];
  const storageDocsCount = docs.filter((d) =>
    Boolean(d?.storage_id && typeof d?.file_url === "string" && d.file_url.trim())
  ).length;

  const warnings: string[] = [];
  if (storageDocsCount > maxFiles) {
    throw new Error(
      `Archive contains ${storageDocsCount} embedded file downloads, exceeding the limit of ${maxFiles} files per import.`
    );
  }
  if (obj.schema_version === undefined) {
    warnings.push("Legacy archive (no schema_version field); validating as version 1.");
  }

  return {
    schemaVersion,
    tableCounts,
    totalRecords,
    storageDocsCount,
    warnings,
  };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function fetchValidatedArchiveBlob(
  rawUrl: string,
  options: {
    approvedOrigins: string[];
    maxBytes: number;
    expectedSha256?: string;
    fetchFn?: typeof fetch;
    maxRedirects?: number;
  }
): Promise<{ blob: Blob; byteLength: number; sha256: string }> {
  const fetchImpl = options.fetchFn ?? fetch;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECT_HOPS;

  let currentUrl = rawUrl;
  let response: Response | null = null;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const check = isApprovedArchiveUrl(currentUrl, options.approvedOrigins);
    if (!check.ok) {
      throw new Error(check.reason);
    }

    response = await fetchImpl(check.url.toString(), {
      method: "GET",
      redirect: "manual",
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(`Redirect (HTTP ${response.status}) missing Location header`);
      }
      if (hop === maxRedirects) {
        throw new Error(`Too many redirects (max ${maxRedirects})`);
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }

    break;
  }

  if (!response || !response.ok) {
    throw new Error(`HTTP ${response?.status ?? "error"} downloading archive file`);
  }

  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > options.maxBytes) {
      throw new Error(
        `File exceeds size limit (${declared} bytes > ${options.maxBytes} bytes)`
      );
    }
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > options.maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error(
            `File stream exceeded size limit (${options.maxBytes} bytes)`
          );
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock?.();
    }
  } else {
    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength > options.maxBytes) {
      throw new Error(
        `File exceeds size limit (${buf.byteLength} bytes > ${options.maxBytes} bytes)`
      );
    }
    chunks.push(buf);
    total = buf.byteLength;
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const computedHash = await sha256Hex(combined);
  if (options.expectedSha256) {
    const expected = options.expectedSha256.trim().toLowerCase();
    if (expected && computedHash !== expected) {
      throw new Error("File integrity check failed (SHA-256 mismatch)");
    }
  }

  const contentType = response.headers.get("content-type") || "application/octet-stream";
  return {
    blob: new Blob([combined], { type: contentType }),
    byteLength: total,
    sha256: computedHash,
  };
}

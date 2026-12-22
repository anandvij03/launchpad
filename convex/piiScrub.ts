export interface KnownPiiHints {
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface ScrubResult {
  text: string;
  redactedCount: number;
  categories: string[];
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const SECTION_HEADER_WORDS = new Set([
  "summary",
  "profile",
  "objective",
  "experience",
  "work experience",
  "employment",
  "education",
  "projects",
  "skills",
  "technical skills",
  "publications",
  "research",
  "awards",
  "honors",
  "certifications",
  "languages",
  "interests",
  "curriculum vitae",
  "resume",
  "cv",
]);

/**
 * Scrubs leading standalone candidate-name headers inside CVs when present before
 * typical contact lines or at the very start of a resume document.
 */
export function scrubCvNameHeader(text: string): { text: string; removed: number } {
  const lines = text.split("\n");
  for (let i = 0; i < Math.min(lines.length, 4); i += 1) {
    const rawLine = lines[i].trim();
    if (!rawLine) continue;
    const strippedHeading = rawLine.replace(/^#+\s*/, "").trim();
    const lower = strippedHeading.toLowerCase();
    if (SECTION_HEADER_WORDS.has(lower)) {
      break;
    }
    // Match 2 to 4 capitalized name tokens (e.g. "Jane Doe" or "Jane A. Doe")
    const words = strippedHeading.split(/\s+/);
    const looksLikeName =
      words.length >= 2 &&
      words.length <= 4 &&
      words.every((w) => /^[A-Z][a-zA-Z'’-]{0,24}\.?$/.test(w)) &&
      !/\b(?:Engineer|Developer|Manager|Scientist|Researcher|Intern|Student|University|Institute|Inc|LLC|Technologies|Resume|Vitae)\b/.test(
        strippedHeading
      );
    if (looksLikeName) {
      const prefix = rawLine.startsWith("#") ? `${rawLine.match(/^#+\s*/)?.[0] || ""}` : "";
      lines[i] = `${prefix}[REDACTED_NAME]`;
      return { text: lines.join("\n"), removed: 1 };
    }
    break;
  }
  return { text, removed: 0 };
}

/**
 * Deterministically strips private personal information (names, emails, phones,
 * street addresses, DOB, government IDs, personal social links, API secrets)
 * before text leaves Launchpad for any external AI provider or redacted export.
 */
export function scrubPrivateInfo(
  value: string,
  hints?: KnownPiiHints,
  options: { scrubLeadingCvName?: boolean } = {}
): ScrubResult {
  if (!value) {
    return { text: value, redactedCount: 0, categories: [] };
  }

  let output = value;
  let redactedCount = 0;
  const categories = new Set<string>();

  const replaceAndCount = (
    pattern: RegExp,
    replacement: string,
    category: string
  ) => {
    output = output.replace(pattern, () => {
      redactedCount += 1;
      categories.add(category);
      return replacement;
    });
  };

  if (options.scrubLeadingCvName) {
    const headerRes = scrubCvNameHeader(output);
    if (headerRes.removed > 0) {
      output = headerRes.text;
      redactedCount += headerRes.removed;
      categories.add("name");
    }
  }

  // Known workspace user identity hints
  if (hints?.email && hints.email.trim().length >= 5) {
    replaceAndCount(
      new RegExp(escapeRegExp(hints.email.trim()), "gi"),
      "[REDACTED_EMAIL]",
      "email"
    );
  }
  if (hints?.phone && hints.phone.trim().length >= 7) {
    replaceAndCount(
      new RegExp(escapeRegExp(hints.phone.trim()), "g"),
      "[REDACTED_PHONE]",
      "phone"
    );
  }
  if (hints?.fullName && hints.fullName.trim().length >= 3) {
    const cleanName = hints.fullName.trim();
    replaceAndCount(
      new RegExp(`\\b${escapeRegExp(cleanName)}\\b`, "gi"),
      "[REDACTED_NAME]",
      "name"
    );
  }

  // Secrets / API keys
  replaceAndCount(
    /\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{12,})\b/g,
    "[REDACTED_SECRET]",
    "secret"
  );

  // Emails (and mailto: prefixes)
  replaceAndCount(
    /(?:mailto:)?[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi,
    "[REDACTED_EMAIL]",
    "email"
  );

  // Personal LinkedIn & social profile handles
  replaceAndCount(
    /https?:\/\/(?:www\.)?linkedin\.com\/in\/[^\s)\],;>]+/gi,
    "[REDACTED_LINKEDIN]",
    "social"
  );
  replaceAndCount(
    /https?:\/\/(?:www\.)?(?:x\.com|twitter\.com|instagram\.com|facebook\.com)\/[A-Za-z0-9_.]{2,40}\/?/gi,
    "[REDACTED_SOCIAL]",
    "social"
  );

  // Sensitive personal identifiers (US SSN, Indian PAN, 12-digit Aadhaar, labeled passport/ID/DOB)
  replaceAndCount(/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_ID]", "id");
  replaceAndCount(/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[REDACTED_ID]", "id");
  replaceAndCount(/\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/g, "[REDACTED_ID]", "id");
  replaceAndCount(
    /\b(?:passport|driver'?s?\s*licen[cs]e|national\s*id|ssn|sin|tin|tax\s*id)\s*(?:#|no\.?|number)?\s*[:\-]\s*[A-Z0-9-]{5,20}\b/gi,
    "[REDACTED_ID]",
    "id"
  );
  replaceAndCount(
    /\b(?:date\s*of\s*birth|dob|birthdate)\s*[:\-]\s*[^\n,;]{4,30}/gi,
    "DOB: [REDACTED_DOB]",
    "dob"
  );

  // Labeled physical/mailing addresses and explicit street addresses
  replaceAndCount(
    /\b(?:home\s*address|mailing\s*address|street\s*address|address)\s*[:\-]\s*[^\n]{6,120}/gi,
    "Address: [REDACTED_ADDRESS]",
    "address"
  );
  replaceAndCount(
    /\b\d{1,5}\s+[A-Za-z0-9.'-]{2,24}(?:\s+[A-Za-z0-9.'-]{1,20}){0,3}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct|Parkway|Pkwy|Apartment|Apt|Suite|Ste)\b\.?(?:\s*(?:#|Unit|Apt|Suite)?\s*[A-Za-z0-9-]+)?/g,
    "[REDACTED_ADDRESS]",
    "address"
  );

  // Labeled phone / mobile / WhatsApp numbers first (catches unformatted 8-15 digit numbers)
  replaceAndCount(
    /\b(?:tel|telephone|phone|mobile|mob|cell|whatsapp)\s*[:\-]\s*\+?\d[\d\s().-]{7,18}\d\b/gi,
    "Phone: [REDACTED_PHONE]",
    "phone"
  );

  // Formatted / international phone numbers (avoids matching 4-digit years, ranges like 2022-2026, or GPAs)
  replaceAndCount(
    /(?:\+\d{1,3}[\s.-](?:\(\d{1,4}\)[\s.-]?)?\d{2,5}[\s.-]\d{3,5}(?:[\s.-]\d{3,4})?|\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{4}|\b\d{3}[\s.-]\d{3}[\s.-]\d{4})\b/g,
    "[REDACTED_PHONE]",
    "phone"
  );

  return {
    text: output,
    redactedCount,
    categories: [...categories],
  };
}

export type ScrubbableContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

export function scrubAiPayload(
  systemPrompt: string,
  userContent: ScrubbableContent,
  hints?: KnownPiiHints,
  options: { scrubLeadingCvName?: boolean } = {}
): {
  systemPrompt: string;
  userContent: ScrubbableContent;
  redactedCount: number;
  categories: string[];
} {
  const categories = new Set<string>();
  let redactedCount = 0;

  const sys = scrubPrivateInfo(systemPrompt, hints);
  redactedCount += sys.redactedCount;
  sys.categories.forEach((c) => categories.add(c));

  if (typeof userContent === "string") {
    const usr = scrubPrivateInfo(userContent, hints, options);
    redactedCount += usr.redactedCount;
    usr.categories.forEach((c) => categories.add(c));
    return {
      systemPrompt: sys.text,
      userContent: usr.text,
      redactedCount,
      categories: [...categories],
    };
  }

  const scrubbedParts = userContent.map((part) => {
    if (part.type !== "text") return part;
    const res = scrubPrivateInfo(part.text, hints, options);
    redactedCount += res.redactedCount;
    res.categories.forEach((c) => categories.add(c));
    return { type: "text" as const, text: res.text };
  });

  return {
    systemPrompt: sys.text,
    userContent: scrubbedParts,
    redactedCount,
    categories: [...categories],
  };
}

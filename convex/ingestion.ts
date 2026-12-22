import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import {
  isPrivateOrDisallowedHost,
  runWorkspaceAiJson,
} from "./aiClient";

const MAX_TEXT_CHARS = 12_000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function stripHtmlToReadableText(html: string): string {
  const metaParts: string[] = [];

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    metaParts.push(`Page Title: ${titleMatch[1].replace(/\s+/g, " ").trim()}`);
  }

  const ldJsonMatches = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const match of ldJsonMatches) {
    const block = match[1]?.trim();
    if (block) {
      metaParts.push(`Structured JSON-LD:\n${block.slice(0, 4000)}`);
    }
  }

  const bodyText = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return [...metaParts, bodyText].filter(Boolean).join("\n\n").slice(0, MAX_TEXT_CHARS);
}

async function fetchPublicUrlContent(rawUrl: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Please enter a valid URL starting with https:// or http://.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  if (isPrivateOrDisallowedHost(parsed.hostname)) {
    throw new Error("Local or private network URLs are not allowed.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; LaunchpadBot/1.0; +https://launchpad.app)",
        Accept: "text/html,application/xhtml+xml,application/json,text/plain;q=0.9,*/*;q=0.8",
      },
    });

    if (!response.ok) {
      throw new Error(
        `Could not read that URL (HTTP ${response.status}). Many job boards block automated fetches — paste the job text or drop a screenshot instead.`
      );
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    const rawBody = await response.text();
    if (!rawBody.trim()) {
      throw new Error(
        "The page returned empty content (likely client-rendered). Paste the text or upload a screenshot instead."
      );
    }

    const cleanText = contentType.includes("html")
      ? stripHtmlToReadableText(rawBody)
      : rawBody.slice(0, MAX_TEXT_CHARS);

    if (cleanText.length < 60) {
      throw new Error(
        "Not enough readable text on that URL (likely behind login or JavaScript rendering). Paste the posting text or upload a screenshot instead."
      );
    }

    return cleanText;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Timed out waiting for that URL. Paste the text or drop a screenshot instead.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

const OPPORTUNITY_SYSTEM_PROMPT = `Extract structured job/internship/research opportunity details from the supplied text or image.
Return strict JSON matching:
{
  "title": "string (concise role title)",
  "organization_name": "string (company, lab, or university name; empty string if unknown)",
  "organization_type": "company" | "university" | "research_lab" | "government",
  "organization_location": "string (city, country or Remote; empty string if unknown)",
  "organization_website": "string (https://... if visible/obvious, else empty string)",
  "type": "internship" | "job" | "capstone" | "undergrad_thesis",
  "source": "career_page" | "linkedin" | "professor_outreach" | "iaeste_daad_program" | "cold_email" | "manual_other",
  "application_deadline_iso": "YYYY-MM-DD or null if not stated",
  "website": "string (application URL if present, else empty string)",
  "jd_text": "string (clean summary/extracted job description, responsibilities, and requirements)"
}
Only invent nothing: leave unknown strings empty and dates null.`;

const PROGRAM_SYSTEM_PROMPT = `Extract structured graduate program (MS/PhD/diploma) admissions details from the supplied text or image.
Return strict JSON matching:
{
  "university": "string (institution name; empty string if unknown)",
  "location": "string (city/country; empty string if unknown)",
  "university_website": "string (https://... or empty string)",
  "program_name": "string (e.g. M.S. in Computer Science, or empty string)",
  "department": "string (department or field name, e.g. Computer Science)",
  "degree_type": "string (e.g. MS, PhD, MEng, MBA)",
  "funding_type": "funded_assistantship" | "self_funded" | "mixed_unclear",
  "application_opening_iso": "YYYY-MM-DD or null",
  "application_deadline_iso": "YYYY-MM-DD or null",
  "scholarship_deadline_iso": "YYYY-MM-DD or null",
  "program_website": "string (program URL or empty string)",
  "tier": "reach" | "match" | "safety",
  "lor_count": "number or null",
  "ranking_note": "string (short note on requirements/GPA/GRE/TOEFL if mentioned, else empty string)"
}
Leave unstated strings empty and unknown numbers/dates null.`;

function normalizeIsoDate(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function normalizeOpportunityPayload(raw: Record<string, unknown>, fallbackUrl?: string) {
  const validOppTypes = new Set(["internship", "job", "capstone", "undergrad_thesis"]);
  const validOrgTypes = new Set(["company", "university", "research_lab", "government"]);
  const validSources = new Set([
    "career_page",
    "linkedin",
    "professor_outreach",
    "iaeste_daad_program",
    "cold_email",
    "manual_other",
  ]);

  const oppType = validOppTypes.has(String(raw.type)) ? String(raw.type) : "job";
  const orgType = validOrgTypes.has(String(raw.organization_type))
    ? String(raw.organization_type)
    : "company";
  let source = validSources.has(String(raw.source)) ? String(raw.source) : "manual_other";
  if (fallbackUrl && source === "manual_other") {
    source = fallbackUrl.toLowerCase().includes("linkedin.com") ? "linkedin" : "career_page";
  }

  return {
    title: typeof raw.title === "string" ? raw.title.trim() : "",
    organization_name: typeof raw.organization_name === "string" ? raw.organization_name.trim() : "",
    organization_type: orgType as "company" | "university" | "research_lab" | "government",
    organization_location:
      typeof raw.organization_location === "string" ? raw.organization_location.trim() : "",
    organization_website:
      typeof raw.organization_website === "string" ? raw.organization_website.trim() : "",
    type: oppType as "internship" | "job" | "capstone" | "undergrad_thesis",
    source: source as
      | "career_page"
      | "linkedin"
      | "professor_outreach"
      | "iaeste_daad_program"
      | "cold_email"
      | "manual_other",
    application_deadline_iso: normalizeIsoDate(raw.application_deadline_iso),
    website:
      (typeof raw.website === "string" && raw.website.trim()) || fallbackUrl?.trim() || "",
    jd_text: typeof raw.jd_text === "string" ? raw.jd_text.trim() : "",
  };
}

function normalizeProgramPayload(raw: Record<string, unknown>, fallbackUrl?: string) {
  const validFunding = new Set(["funded_assistantship", "self_funded", "mixed_unclear"]);
  const validTier = new Set(["reach", "match", "safety"]);
  const lorParsed = typeof raw.lor_count === "number" && Number.isFinite(raw.lor_count)
    ? Math.max(0, Math.min(10, Math.round(raw.lor_count)))
    : null;

  return {
    university: typeof raw.university === "string" ? raw.university.trim() : "",
    location: typeof raw.location === "string" ? raw.location.trim() : "",
    university_website:
      typeof raw.university_website === "string" ? raw.university_website.trim() : "",
    program_name: typeof raw.program_name === "string" ? raw.program_name.trim() : "",
    department: typeof raw.department === "string" ? raw.department.trim() : "",
    degree_type: typeof raw.degree_type === "string" ? raw.degree_type.trim() : "",
    funding_type: (validFunding.has(String(raw.funding_type))
      ? String(raw.funding_type)
      : "mixed_unclear") as "funded_assistantship" | "self_funded" | "mixed_unclear",
    application_opening_iso: normalizeIsoDate(raw.application_opening_iso),
    application_deadline_iso: normalizeIsoDate(raw.application_deadline_iso),
    scholarship_deadline_iso: normalizeIsoDate(raw.scholarship_deadline_iso),
    program_website:
      (typeof raw.program_website === "string" && raw.program_website.trim()) ||
      fallbackUrl?.trim() ||
      "",
    tier: (validTier.has(String(raw.tier)) ? String(raw.tier) : "match") as
      | "reach"
      | "match"
      | "safety",
    lor_count: lorParsed,
    ranking_note: typeof raw.ranking_note === "string" ? raw.ranking_note.trim() : "",
  };
}

export const extractOpportunityFromInput = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    url: v.optional(v.string()),
    rawText: v.optional(v.string()),
    skipUrlFetch: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.ai.verifyWorkspaceEditor, {
      workspace_id: args.workspace_id,
    });

    const trimmedUrl = args.url?.trim() || "";
    const trimmedText = args.rawText?.trim() || "";
    if (!trimmedUrl && !trimmedText) {
      throw new Error("Paste a job posting URL or job description text to extract.");
    }

    let sourceContent = trimmedText;
    if (trimmedUrl) {
      if (args.skipUrlFetch && trimmedText) {
        sourceContent = `Posting URL: ${trimmedUrl}\n\nCaptured Page Content:\n${trimmedText}`;
      } else {
        const fetched = await fetchPublicUrlContent(trimmedUrl);
        sourceContent = trimmedText
          ? `Posting URL: ${trimmedUrl}\n\nUser Notes/Text:\n${trimmedText}\n\nFetched Page Content:\n${fetched}`
          : `Posting URL: ${trimmedUrl}\n\nFetched Page Content:\n${fetched}`;
      }
    }

    const extracted = await runWorkspaceAiJson<Record<string, unknown>>(ctx, {
      workspace_id: args.workspace_id,
      title: "Launchpad Opportunity Extraction",
      systemPrompt: OPPORTUNITY_SYSTEM_PROMPT,
      userContent: sourceContent.slice(0, MAX_TEXT_CHARS),
      creditCost: 1,
    });

    return normalizeOpportunityPayload(extracted, trimmedUrl || undefined);
  },
});

export const extractProgramFromInput = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    url: v.optional(v.string()),
    rawText: v.optional(v.string()),
    skipUrlFetch: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.ai.verifyWorkspaceEditor, {
      workspace_id: args.workspace_id,
    });

    const trimmedUrl = args.url?.trim() || "";
    const trimmedText = args.rawText?.trim() || "";
    if (!trimmedUrl && !trimmedText) {
      throw new Error("Paste a program URL or admissions details text to extract.");
    }

    let sourceContent = trimmedText;
    if (trimmedUrl) {
      if (args.skipUrlFetch && trimmedText) {
        sourceContent = `Program URL: ${trimmedUrl}\n\nCaptured Page Content:\n${trimmedText}`;
      } else {
        const fetched = await fetchPublicUrlContent(trimmedUrl);
        sourceContent = trimmedText
          ? `Program URL: ${trimmedUrl}\n\nUser Notes/Text:\n${trimmedText}\n\nFetched Page Content:\n${fetched}`
          : `Program URL: ${trimmedUrl}\n\nFetched Page Content:\n${fetched}`;
      }
    }

    const extracted = await runWorkspaceAiJson<Record<string, unknown>>(ctx, {
      workspace_id: args.workspace_id,
      title: "Launchpad Program Extraction",
      systemPrompt: PROGRAM_SYSTEM_PROMPT,
      userContent: sourceContent.slice(0, MAX_TEXT_CHARS),
      creditCost: 1,
    });

    return normalizeProgramPayload(extracted, trimmedUrl || undefined);
  },
});

export const processImage = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    storage_id: v.id("_storage"),
    targetMode: v.optional(v.union(v.literal("opportunity"), v.literal("program"))),
    keepFile: v.optional(v.boolean()),
    fallbackUrl: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<any> => {
    const access: { workspace_id: Id<"workspaces"> } = await ctx.runQuery(
      internal.documents.verifyWorkspaceStorageAccess,
      {
        workspace_id: args.workspace_id,
        storage_id: args.storage_id,
        allowExistingDocument: false,
      }
    );
    const resolvedWorkspaceId = access.workspace_id;

    const targetMode = args.targetMode ?? "opportunity";

    try {
      const fileUrl = await ctx.storage.getUrl(args.storage_id);
      if (!fileUrl) {
        throw new Error("Uploaded screenshot could not be found.");
      }

      const fileResponse = await fetch(fileUrl);
      if (!fileResponse.ok) {
        throw new Error("Failed to read uploaded screenshot bytes.");
      }

      const rawMime = (fileResponse.headers.get("content-type") || "image/png")
        .split(";")[0]
        .trim()
        .toLowerCase();
      if (!ALLOWED_IMAGE_MIME.has(rawMime)) {
        throw new Error(
          "Please upload a PNG, JPG, WEBP, or GIF screenshot. For PDF text, copy and paste the text under Smart Paste."
        );
      }

      const arrayBuffer = await fileResponse.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
        throw new Error("Screenshot must be 8 MB or smaller.");
      }

      const base64Image = arrayBufferToBase64(arrayBuffer);
      const dataUrl = `data:${rawMime};base64,${base64Image}`;

      const extracted = await runWorkspaceAiJson<Record<string, unknown>>(ctx, {
        workspace_id: resolvedWorkspaceId,
        title:
          targetMode === "program"
            ? "Launchpad Vision Program Extraction"
            : "Launchpad Vision Opportunity Extraction",
        systemPrompt:
          targetMode === "program" ? PROGRAM_SYSTEM_PROMPT : OPPORTUNITY_SYSTEM_PROMPT,
        userContent: [
          {
            type: "text",
            text:
              targetMode === "program"
                ? "Extract the graduate program details from this screenshot into the requested JSON structure."
                : "Extract the job, internship, or research opportunity details from this screenshot into the requested JSON structure.",
          },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
        creditCost: 2,
      });

      if (targetMode === "program") {
        return {
          targetMode: "program" as const,
          program: normalizeProgramPayload(extracted, args.fallbackUrl),
        };
      }
      return {
        targetMode: "opportunity" as const,
        opportunity: normalizeOpportunityPayload(extracted, args.fallbackUrl),
      };
    } finally {
      if (!args.keepFile) {
        await ctx
          .runMutation(internal.documents.cleanupUnusedStorageUpload, {
            workspace_id: resolvedWorkspaceId,
            storage_id: args.storage_id,
          })
          .catch(() => {});
      }
    }
  },
});

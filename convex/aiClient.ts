import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { ConvexError } from "convex/values";
import { scrubAiPayload } from "./piiScrub";
import {
  assertAiInputWithinLimit,
  MAX_AI_OUTPUT_TOKENS,
  sanitizeProviderErrorClass,
} from "./aiValidation";

export type AiProviderId = "openrouter" | "openai" | "gemini" | "custom";

export const PROVIDER_DISPLAY_NAMES: Record<AiProviderId, string> = {
  openrouter: "OpenRouter",
  openai: "OpenAI",
  gemini: "Google Gemini",
  custom: "custom endpoint",
};

export const DEFAULT_MODEL_BY_PROVIDER: Record<AiProviderId, string> = {
  openrouter: "openai/gpt-6-luna",
  openai: "gpt-6-luna",
  gemini: "gemini-3.5-flash-lite",
  custom: "gpt-6-luna",
};

const PLATFORM_FALLBACK_OPENROUTER_MODELS = [
  "openai/gpt-6-luna",
  "google/gemini-3.5-flash-lite",
] as const;

export function resolvePlatformAiFromEnv(): {
  provider: AiProviderId;
  apiKey: string;
  model: string;
} | null {
  const openrouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (openrouterKey) {
    return {
      provider: "openrouter",
      apiKey: openrouterKey,
      model: process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL_BY_PROVIDER.openrouter,
    };
  }
  const geminiKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim();
  if (geminiKey) {
    return {
      provider: "gemini",
      apiKey: geminiKey,
      model: process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL_BY_PROVIDER.gemini,
    };
  }
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    return {
      provider: "openai",
      apiKey: openaiKey,
      model: process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL_BY_PROVIDER.openai,
    };
  }
  return null;
}

export type AiMessageContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

export function isPrivateOrDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, aStr, bStr] = ipv4Match;
    const a = Number(aStr);
    const b = Number(bStr);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

export function resolveChatCompletionsEndpoint(
  provider: AiProviderId,
  customBaseUrl?: string
): string {
  if (provider === "openrouter") {
    return "https://openrouter.ai/api/v1/chat/completions";
  }
  if (provider === "openai") {
    return "https://api.openai.com/v1/chat/completions";
  }
  if (provider === "gemini") {
    return "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
  }

  const raw = (customBaseUrl || "").trim();
  if (!raw) {
    throw new ConvexError("Custom provider base URL is required when using a Custom endpoint.");
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ConvexError("Custom base URL must be a valid https:// or http:// URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new ConvexError("Custom base URL must use https:// or http://.");
  }
  if (isPrivateOrDisallowedHost(parsed.hostname)) {
    throw new ConvexError(
      "Localhost and private LAN URLs cannot be reached directly from Convex cloud actions. Expose via an HTTPS tunnel or use OpenRouter / OpenAI / Gemini."
    );
  }

  const normalized = parsed.toString().replace(/\/+$/, "");
  return normalized.endsWith("/chat/completions")
    ? normalized
    : `${normalized}/chat/completions`;
}

function extractRawErrorDetail(rawBody: string): string {
  const trimmed = rawBody.trim();
  if (!trimmed) return "";
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: {
        message?: string;
        metadata?: { raw?: string; provider_name?: string };
      };
      message?: string;
    };
    const metaRaw = parsed?.error?.metadata?.raw;
    const msg = parsed?.error?.message || parsed?.message;
    if (typeof metaRaw === "string" && metaRaw.trim()) {
      return metaRaw.trim();
    }
    if (typeof msg === "string" && msg.trim()) {
      return msg.trim();
    }
  } catch {
    // Plain-text upstream error body
  }
  return trimmed.slice(0, 220);
}

export function formatAiProviderError({
  provider,
  status,
  rawBody,
  isByok,
  model,
}: {
  provider: AiProviderId;
  status: number;
  rawBody: string;
  isByok: boolean;
  model: string;
}): string {
  const detail = extractRawErrorDetail(rawBody);
  const lower = detail.toLowerCase();
  const providerName = PROVIDER_DISPLAY_NAMES[provider];

  if (status === 401 || status === 403) {
    return isByok
      ? `Your ${providerName} API key was rejected (HTTP ${status}). Check your key and model access in Settings → AI Setup.`
      : `Platform AI provider credentials were rejected (HTTP ${status}). Add a BYOK key in Settings → AI Setup.`;
  }

  if (
    status === 404 &&
    provider === "openrouter" &&
    (lower.includes("data policy") ||
      lower.includes("zero data retention") ||
      lower.includes("zdr") ||
      lower.includes("no endpoints found"))
  ) {
    return `No OpenRouter ZDR endpoint matched "${model}" (HTTP 404). Many models (especially :free tiers) do not offer Zero Data Retention. Pick a ZDR-supported model or uncheck "Require ZDR endpoints only" in Settings → AI Setup.`;
  }

  if (status === 404) {
    return `Model "${model}" or endpoint was not found (HTTP 404) on ${providerName}. Verify the exact Model ID in Settings → AI Setup.`;
  }

  if (status === 429) {
    const isFreeModel = model.includes(":free");
    if (isFreeModel) {
      return `Upstream rate limit on free model "${model}" (HTTP 429). Free OpenRouter endpoints share capacity and throttle frequently — retry in a moment, pick a paid/dedicated model, or switch providers.`;
    }
    if (detail) {
      return `${providerName} rate limit exceeded (HTTP 429): ${detail.slice(0, 180)}`;
    }
    return `${providerName} rate limit exceeded (HTTP 429). Wait a moment or check your ${providerName} quota.`;
  }

  if (status >= 500) {
    return `Upstream ${providerName} service is temporarily unavailable (HTTP ${status}). Retry shortly or switch models in Settings → AI Setup.`;
  }

  return detail
    ? `AI request failed on ${providerName} (HTTP ${status}): ${detail.slice(0, 180)}`
    : `AI request failed on ${providerName} (HTTP ${status}). Verify your model ID and configuration.`;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function performChatCompletion({
  endpoint,
  apiKey,
  model,
  provider,
  title,
  systemPrompt,
  userContent,
  includeResponseFormat,
  openrouterRequireZdr = true,
  maxTokens,
  timeoutMs = 35_000,
}: {
  endpoint: string;
  apiKey?: string;
  model: string;
  provider: AiProviderId;
  title: string;
  systemPrompt: string;
  userContent: AiMessageContent;
  includeResponseFormat: boolean;
  openrouterRequireZdr?: boolean;
  maxTokens?: number;
  timeoutMs?: number;
}) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  if (provider === "openrouter") {
    headers["HTTP-Referer"] =
      process.env.OPENROUTER_SITE_URL?.trim() ||
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      "https://launchpad.app";
    headers["X-Title"] = title;
  }

  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent },
    ],
  };

  if (typeof maxTokens === "number") {
    body.max_tokens = Math.min(MAX_AI_OUTPUT_TOKENS, Math.max(1, Math.round(maxTokens)));
  } else {
    body.max_tokens = MAX_AI_OUTPUT_TOKENS;
  }
  if (includeResponseFormat) {
    body.response_format = { type: "json_object" };
  }
  if (provider === "openrouter" && openrouterRequireZdr) {
    // Only enforce strict ZDR routing when selected so non-ZDR / :free models work when opted out
    body.provider = {
      data_collection: "deny",
      zdr: true,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(endpoint, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify(body),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ConvexError(
        `Request to ${PROVIDER_DISPLAY_NAMES[provider]} timed out after ${Math.round(timeoutMs / 1000)}s. Please retry or try a faster model.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export interface AiRunResult<T> {
  data: T;
  piiScrubbedCount: number;
  piiCategories: string[];
}

export async function runWorkspaceAiJsonWithPrivacy<T = any>(
  ctx: ActionCtx,
  {
    workspace_id,
    title,
    systemPrompt,
    userContent,
    creditCost = 1,
    modelOverride,
    scrubLeadingCvName = false,
  }: {
    workspace_id?: Id<"workspaces">;
    title: string;
    systemPrompt: string;
    userContent: AiMessageContent;
    creditCost?: number;
    modelOverride?: string;
    scrubLeadingCvName?: boolean;
  }
): Promise<AiRunResult<T>> {
  const exec = await ctx.runMutation(
    internal.aiSettings.resolveAndConsumeAiExecution,
    {
      workspace_id,
      creditCost,
    }
  );

  const releaseGuards = async () => {
    if (exec.userScopeKey || exec.globalSlotAcquired) {
      await ctx
        .runMutation(internal.aiSettings.releaseAiExecutionSlot, {
          userScopeKey: exec.userScopeKey,
          releaseGlobal: exec.globalSlotAcquired,
        })
        .catch(() => {});
    }
  };

  try {
    assertAiInputWithinLimit("System prompt", systemPrompt);
    if (typeof userContent === "string") {
      assertAiInputWithinLimit("Prompt input", userContent);
    } else {
      for (const part of userContent) {
        if (part.type === "text") {
          assertAiInputWithinLimit("Prompt input", part.text);
        }
      }
    }
  } catch (inputErr) {
    if (exec.deductedCredits > 0) {
      await ctx.runMutation(internal.aiSettings.refundAiCredits, {
        workspaceId: exec.workspaceId,
        amount: exec.deductedCredits,
      }).catch(() => {});
    }
    await releaseGuards();
    throw new ConvexError(
      inputErr instanceof Error ? inputErr.message : "Prompt input exceeds allowed size."
    );
  }

  const scrubbed = scrubAiPayload(systemPrompt, userContent, exec.piiHints, {
    scrubLeadingCvName,
  });

  const isByok = exec.mode === "byok";
  const platformEnv = !isByok ? resolvePlatformAiFromEnv() : null;
  const provider: AiProviderId = isByok
    ? exec.provider
    : (platformEnv?.provider ?? exec.provider);
  const endpoint = resolveChatCompletionsEndpoint(provider, exec.baseUrl);
  const apiKey = isByok ? exec.apiKey : platformEnv?.apiKey;
  const primaryModel =
    (isByok ? exec.model : modelOverride || platformEnv?.model) ||
    DEFAULT_MODEL_BY_PROVIDER[provider];
  const openrouterRequireZdr = isByok ? exec.openrouterRequireZdr : provider === "openrouter";

  if (!apiKey && provider !== "custom") {
    if (exec.deductedCredits > 0) {
      await ctx.runMutation(internal.aiSettings.refundAiCredits, {
        workspaceId: exec.workspaceId,
        amount: exec.deductedCredits,
      });
    }
    await releaseGuards();
    throw new ConvexError(
      isByok
        ? "No API key saved for your BYOK provider. Add your key in Settings → AI Setup."
        : "Launchpad platform AI credits are currently unavailable on this server. Add your own API key in Settings → AI Setup to run AI features."
    );
  }

  const candidateModels =
    !isByok && !modelOverride && provider === "openrouter"
      ? Array.from(
          new Set([primaryModel, ...PLATFORM_FALLBACK_OPENROUTER_MODELS])
        )
      : [primaryModel];

  try {
    let response: Response | null = null;
    let activeModel = candidateModels[0];
    let lastErrorText = "";

    for (let i = 0; i < candidateModels.length; i++) {
      activeModel = candidateModels[i];
      response = await performChatCompletion({
        endpoint,
        apiKey,
        model: activeModel,
        provider,
        title,
        systemPrompt: scrubbed.systemPrompt,
        userContent: scrubbed.userContent,
        includeResponseFormat: true,
        openrouterRequireZdr,
      });

      // Some custom OpenAI-compatible endpoints don't implement response_format: json_object
      if (!response.ok && response.status === 400 && provider === "custom") {
        response = await performChatCompletion({
          endpoint,
          apiKey,
          model: activeModel,
          provider,
          title,
          systemPrompt: scrubbed.systemPrompt,
          userContent: scrubbed.userContent,
          includeResponseFormat: false,
          openrouterRequireZdr,
        });
      }

      if (response.ok) break;

      lastErrorText = await response.text().catch(() => "");

      // Retry once on transient 429/5xx if no fallback model remains, or step to fallback
      if (isRetryableStatus(response.status)) {
        if (i < candidateModels.length - 1) {
          await sleep(400);
          continue;
        }
        await sleep(850);
        const retryResponse = await performChatCompletion({
          endpoint,
          apiKey,
          model: activeModel,
          provider,
          title,
          systemPrompt: scrubbed.systemPrompt,
          userContent: scrubbed.userContent,
          includeResponseFormat: provider !== "custom",
          openrouterRequireZdr,
        });
        response = retryResponse;
        if (response.ok) break;
        lastErrorText = await response.text().catch(() => "");
      }
      break;
    }

    if (!response || !response.ok) {
      const status = response?.status ?? 502;
      // Fix #10: Log only sanitized provider diagnostics (never submitted text or raw response bodies)
      console.error("AI Provider Error", {
        provider,
        model: activeModel,
        title,
        status,
        errorClass: sanitizeProviderErrorClass(status),
      });
      throw new ConvexError(
        formatAiProviderError({
          provider,
          status,
          rawBody: lastErrorText,
          isByok,
          model: activeModel,
        })
      );
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new ConvexError("AI model returned an empty response. Try running again or switching models.");
    }

    const cleaned = content.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    let parsedJson: T;
    try {
      parsedJson = JSON.parse(cleaned) as T;
    } catch {
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsedJson = JSON.parse(jsonMatch[0]) as T;
        } catch {
          console.error("Invalid JSON from AI", {
            provider,
            model: activeModel,
            title,
            errorClass: "invalid_json",
          });
          throw new ConvexError("AI model returned an unexpected format instead of JSON. Retry or try a different model in Settings → AI Setup.");
        }
      } else {
        console.error("Invalid JSON from AI", {
          provider,
          model: activeModel,
          title,
          errorClass: "invalid_json",
        });
        throw new ConvexError("AI model returned an unexpected format instead of JSON. Retry or try a different model in Settings → AI Setup.");
      }
    }

    return {
      data: parsedJson,
      piiScrubbedCount: scrubbed.redactedCount,
      piiCategories: scrubbed.categories,
    };
  } catch (err) {
    if (exec.deductedCredits > 0) {
      await ctx.runMutation(internal.aiSettings.refundAiCredits, {
        workspaceId: exec.workspaceId,
        amount: exec.deductedCredits,
      }).catch(() => {});
    }
    throw err;
  } finally {
    await releaseGuards();
  }
}

export async function runWorkspaceAiJson<T = any>(
  ctx: ActionCtx,
  args: {
    workspace_id?: Id<"workspaces">;
    title: string;
    systemPrompt: string;
    userContent: AiMessageContent;
    creditCost?: number;
    modelOverride?: string;
    scrubLeadingCvName?: boolean;
  }
): Promise<T> {
  const result = await runWorkspaceAiJsonWithPrivacy<T>(ctx, args);
  return result.data;
}

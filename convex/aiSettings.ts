import { action, internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { ConvexError, v } from "convex/values";
import { resolveTargetWorkspace } from "./authHelpers";
import {
  type AiProviderId,
  DEFAULT_MODEL_BY_PROVIDER,
  formatAiProviderError,
  performChatCompletion,
  resolveChatCompletionsEndpoint,
  resolvePlatformAiFromEnv,
} from "./aiClient";

export const DEFAULT_FREE_AI_CREDITS = 25;
export const MAX_USER_CONCURRENT_AI = 2;
export const MAX_GLOBAL_CONCURRENT_AI = 12;
export const MAX_USER_DAILY_CREDITS_CALLS = 60;
export const MAX_USER_DAILY_BYOK_CALLS = 200;
export const MAX_GLOBAL_DAILY_PLATFORM_CALLS = 500;
const CONCURRENCY_LOCK_TTL_MS = 60_000;

function utcDayKey(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 10);
}

async function consumeGuardSlot(
  ctx: any,
  scopeKey: string,
  opts: { maxConcurrent: number; maxDaily: number; now: number; label: string }
) {
  const day = utcDayKey(opts.now);
  const existing = await ctx.db
    .query("ai_usage_guards")
    .withIndex("by_scope_key", (q: any) => q.eq("scope_key", scopeKey))
    .first();

  const activeRequests =
    existing && existing.active_lock_expires_at > opts.now
      ? existing.active_requests
      : 0;
  const dailyRequests =
    existing && existing.day_key === day ? existing.daily_requests : 0;

  if (activeRequests >= opts.maxConcurrent) {
    throw new ConvexError(
      `Too many concurrent AI requests (${opts.label}). Please wait for the current request to finish.`
    );
  }
  if (dailyRequests >= opts.maxDaily) {
    throw new ConvexError(
      `Daily AI request budget reached (${opts.label}). Please try again tomorrow.`
    );
  }

  const patch = {
    active_requests: activeRequests + 1,
    active_lock_expires_at: opts.now + CONCURRENCY_LOCK_TTL_MS,
    day_key: day,
    daily_requests: dailyRequests + 1,
    updated_at: opts.now,
  };
  if (existing) {
    await ctx.db.patch(existing._id, patch);
  } else {
    await ctx.db.insert("ai_usage_guards", {
      scope_key: scopeKey,
      ...patch,
    });
  }
}

export const releaseAiExecutionSlot = internalMutation({
  args: {
    userScopeKey: v.optional(v.string()),
    releaseGlobal: v.optional(v.boolean()),
  },
  handler: async (ctx, { userScopeKey, releaseGlobal }) => {
    const keys = [
      ...(userScopeKey ? [userScopeKey] : []),
      ...(releaseGlobal ? ["global"] : []),
    ];
    const now = Date.now();
    for (const key of keys) {
      const existing = await ctx.db
        .query("ai_usage_guards")
        .withIndex("by_scope_key", (q) => q.eq("scope_key", key))
        .first();
      if (!existing) continue;
      await ctx.db.patch(existing._id, {
        active_requests: Math.max(0, existing.active_requests - 1),
        updated_at: now,
      });
    }
  },
});

function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) {
    return `••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
}

export const getAiAccessStatus = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace, role } = await resolveTargetWorkspace(
      ctx,
      workspace_id,
      "viewer"
    );

    const record = await ctx.db
      .query("workspace_ai_settings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .first();

    const mode = record?.mode ?? "credits";
    const provider: AiProviderId = record?.byok_provider ?? "openrouter";
    const hasByokKey = Boolean(record?.byok_api_key);
    const hasCustomUrl = Boolean(record?.byok_base_url?.trim());
    const isUnlimited =
      mode === "byok" && (hasByokKey || (provider === "custom" && hasCustomUrl));
    const creditsRemaining = record?.credits_remaining ?? DEFAULT_FREE_AI_CREDITS;
    const platformAiAvailable = Boolean(resolvePlatformAiFromEnv());
    const aiConfigured = isUnlimited || (platformAiAvailable && creditsRemaining > 0);
    const aiStatusReason:
      | "ready"
      | "no_server_key"
      | "no_credits"
      | "missing_byok_key" = aiConfigured
      ? "ready"
      : mode === "byok"
        ? "missing_byok_key"
        : !platformAiAvailable
          ? "no_server_key"
          : "no_credits";

    return {
      caller_role: role,
      mode,
      byok_provider: provider,
      has_byok_key: hasByokKey,
      byok_key_preview: record?.byok_key_preview ?? null,
      byok_base_url: record?.byok_base_url ?? "",
      byok_model: record?.byok_model ?? DEFAULT_MODEL_BY_PROVIDER[provider],
      byok_openrouter_zdr: record?.byok_openrouter_zdr ?? true,
      credits_remaining: creditsRemaining,
      credits_total_included: DEFAULT_FREE_AI_CREDITS,
      credits_used: record?.credits_used ?? 0,
      is_unlimited: isUnlimited,
      platform_ai_available: platformAiAvailable,
      ai_configured: aiConfigured,
      ai_status_reason: aiStatusReason,
    };
  },
});

export const saveAiAccessConfig = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    mode: v.union(v.literal("credits"), v.literal("byok")),
    byok_provider: v.optional(
      v.union(
        v.literal("openrouter"),
        v.literal("openai"),
        v.literal("gemini"),
        v.literal("custom")
      )
    ),
    new_api_key: v.optional(v.string()),
    clear_api_key: v.optional(v.boolean()),
    byok_base_url: v.optional(v.string()),
    byok_model: v.optional(v.string()),
    byok_openrouter_zdr: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(
      ctx,
      args.workspace_id,
      "owner"
    );

    const existing = await ctx.db
      .query("workspace_ai_settings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .first();

    const provider: AiProviderId =
      args.byok_provider ?? existing?.byok_provider ?? "openrouter";
    const cleanedUrl =
      args.byok_base_url !== undefined
        ? args.byok_base_url.trim()
        : (existing?.byok_base_url ?? "");
    const cleanedModel =
      args.byok_model !== undefined
        ? args.byok_model.trim()
        : (existing?.byok_model ?? "");
    const openrouterZdr =
      args.byok_openrouter_zdr !== undefined
        ? args.byok_openrouter_zdr
        : (existing?.byok_openrouter_zdr ?? true);

    if (args.mode === "byok" && provider === "custom") {
      // Validates protocol & blocks localhost/private LAN URLs upfront
      resolveChatCompletionsEndpoint("custom", cleanedUrl);
    }

    let nextKey = existing?.byok_api_key;
    let nextPreview = existing?.byok_key_preview;

    if (args.clear_api_key) {
      nextKey = undefined;
      nextPreview = undefined;
    } else if (args.new_api_key && args.new_api_key.trim()) {
      nextKey = args.new_api_key.trim();
      if (provider !== "custom") {
        if (nextKey.startsWith("AIza") && provider !== "gemini") {
          throw new ConvexError(
            'That looks like a Google Gemini key ("AIza..."). Switch AI Provider to Google Gemini before saving.'
          );
        }
        if (nextKey.startsWith("sk-or-") && provider !== "openrouter") {
          throw new ConvexError(
            'That looks like an OpenRouter key ("sk-or-..."). Switch AI Provider to OpenRouter before saving.'
          );
        }
        if (nextKey.startsWith("sk-proj-") && provider !== "openai") {
          throw new ConvexError(
            'That looks like an OpenAI Direct key ("sk-proj-..."). Switch AI Provider to OpenAI Direct before saving.'
          );
        }
      }
      nextPreview = maskApiKey(nextKey);
    }

    if (args.mode === "byok" && provider !== "custom" && !nextKey) {
      throw new ConvexError(
        `Enter an API key for ${provider} before enabling BYOK mode.`
      );
    }

    const now = Date.now();
    const effectiveMode =
      args.clear_api_key && args.mode === "byok" && provider !== "custom"
        ? "credits"
        : args.mode;

    if (existing) {
      await ctx.db.patch(existing._id, {
        mode: effectiveMode,
        byok_provider: provider,
        byok_api_key: nextKey,
        byok_key_preview: nextPreview,
        byok_base_url: provider === "custom" ? cleanedUrl : undefined,
        byok_model: cleanedModel || undefined,
        byok_openrouter_zdr: openrouterZdr,
        updated_at: now,
      });
    } else {
      await ctx.db.insert("workspace_ai_settings", {
        workspace_id: workspace._id,
        mode: effectiveMode,
        byok_provider: provider,
        byok_api_key: nextKey,
        byok_key_preview: nextPreview,
        byok_base_url: provider === "custom" ? cleanedUrl : undefined,
        byok_model: cleanedModel || undefined,
        byok_openrouter_zdr: openrouterZdr,
        credits_remaining: DEFAULT_FREE_AI_CREDITS,
        credits_used: 0,
        updated_at: now,
      });
    }

    return { ok: true, mode: effectiveMode };
  },
});

export const resolveAndConsumeAiExecution = internalMutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    creditCost: v.number(),
  },
  handler: async (ctx, { workspace_id, creditCost }) => {
    const { workspace, user } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    const now = Date.now();
    const userScopeKey = `user:${user.subject}`;

    let record = await ctx.db
      .query("workspace_ai_settings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .first();

    if (!record) {
      const id = await ctx.db.insert("workspace_ai_settings", {
        workspace_id: workspace._id,
        mode: "credits",
        credits_remaining: DEFAULT_FREE_AI_CREDITS,
        credits_used: 0,
        updated_at: now,
      });
      record = (await ctx.db.get(id))!;
    }

    const userSettings = await ctx.db
      .query("userSettings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .first();
    const piiHints = {
      fullName: userSettings?.full_name,
      email: userSettings?.email,
      phone: userSettings?.phone,
    };

    const provider: AiProviderId = record.byok_provider ?? "openrouter";
    const byokReady =
      record.mode === "byok" &&
      (Boolean(record.byok_api_key) ||
        (provider === "custom" && Boolean(record.byok_base_url?.trim())));

    if (byokReady) {
      if (creditCost > 0) {
        await consumeGuardSlot(ctx, userScopeKey, {
          maxConcurrent: MAX_USER_CONCURRENT_AI,
          maxDaily: MAX_USER_DAILY_BYOK_CALLS,
          now,
          label: "per-user",
        });
      }
      return {
        workspaceId: workspace._id,
        mode: "byok" as const,
        provider,
        apiKey: record.byok_api_key,
        baseUrl: record.byok_base_url,
        model: record.byok_model || DEFAULT_MODEL_BY_PROVIDER[provider],
        openrouterRequireZdr: record.byok_openrouter_zdr ?? true,
        deductedCredits: 0,
        piiHints,
        userScopeKey: creditCost > 0 ? userScopeKey : undefined,
        globalSlotAcquired: false,
      };
    }

    const cost = Math.max(0, Math.round(creditCost));
    if (cost > 0 && !resolvePlatformAiFromEnv()) {
      throw new ConvexError(
        "AI is not configured yet for this workspace. Add your own OpenRouter, OpenAI, or Gemini key in Settings → AI & Credits."
      );
    }
    if (record.credits_remaining < cost) {
      throw new ConvexError(
        `Insufficient Launchpad AI credits (${record.credits_remaining} left, ${cost} needed). Add your own OpenRouter, OpenAI, Gemini, or custom API key in Settings → AI & Credits for unlimited runs.`
      );
    }

    if (cost > 0) {
      const configuredGlobalCap = Number(process.env.MAX_GLOBAL_DAILY_AI_CALLS);
      const maxGlobalDaily =
        Number.isFinite(configuredGlobalCap) && configuredGlobalCap > 0
          ? Math.floor(configuredGlobalCap)
          : MAX_GLOBAL_DAILY_PLATFORM_CALLS;
      await consumeGuardSlot(ctx, userScopeKey, {
        maxConcurrent: MAX_USER_CONCURRENT_AI,
        maxDaily: MAX_USER_DAILY_CREDITS_CALLS,
        now,
        label: "per-user",
      });
      await consumeGuardSlot(ctx, "global", {
        maxConcurrent: MAX_GLOBAL_CONCURRENT_AI,
        maxDaily: maxGlobalDaily,
        now,
        label: "service-wide",
      });
      await ctx.db.patch(record._id, {
        credits_remaining: record.credits_remaining - cost,
        credits_used: record.credits_used + cost,
        updated_at: now,
      });
    }

    return {
      workspaceId: workspace._id,
      mode: "credits" as const,
      provider: "openrouter" as const,
      apiKey: undefined,
      baseUrl: undefined,
      model: DEFAULT_MODEL_BY_PROVIDER.openrouter,
      openrouterRequireZdr: true,
      deductedCredits: cost,
      piiHints,
      userScopeKey: cost > 0 ? userScopeKey : undefined,
      globalSlotAcquired: cost > 0,
    };
  },
});

export const refundAiCredits = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    amount: v.number(),
  },
  handler: async (ctx, { workspaceId, amount }) => {
    if (amount <= 0) return;
    const record = await ctx.db
      .query("workspace_ai_settings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId))
      .first();
    if (!record) return;
    await ctx.db.patch(record._id, {
      credits_remaining: record.credits_remaining + amount,
      credits_used: Math.max(0, record.credits_used - amount),
      updated_at: Date.now(),
    });
  },
});

export type TestAiConnectionResult =
  | {
      ok: true;
      mode: "byok" | "credits";
      provider: AiProviderId;
      model: string;
      latencyMs: number;
    }
  | {
      ok: false;
      error: string;
      statusCode?: number;
      mode: "byok" | "credits";
      provider: AiProviderId;
      model: string;
      latencyMs: number;
    };

export const testAiConnection = action({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (
    ctx,
    { workspace_id }
  ): Promise<TestAiConnectionResult> => {
    const start = Date.now();
    // Tests saved config without deducting workspace credits (`creditCost: 0`)
    const exec: {
      mode: "byok" | "credits";
      provider: AiProviderId;
      apiKey?: string;
      baseUrl?: string;
      model: string;
      openrouterRequireZdr: boolean;
    } = await ctx.runMutation(
      internal.aiSettings.resolveAndConsumeAiExecution,
      { workspace_id, creditCost: 0 }
    );

    const isByok = exec.mode === "byok";
    const platformEnv = !isByok ? resolvePlatformAiFromEnv() : null;
    const provider: AiProviderId = isByok
      ? exec.provider
      : (platformEnv?.provider ?? exec.provider);
    const model =
      (isByok ? exec.model : platformEnv?.model) ||
      DEFAULT_MODEL_BY_PROVIDER[provider];
    const apiKey = isByok ? exec.apiKey : platformEnv?.apiKey;
    const openrouterRequireZdr = isByok
      ? exec.openrouterRequireZdr
      : provider === "openrouter";

    let endpoint: string;
    try {
      endpoint = resolveChatCompletionsEndpoint(provider, exec.baseUrl);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Invalid endpoint URL.",
        mode: exec.mode,
        provider,
        model,
        latencyMs: Date.now() - start,
      };
    }

    if (!apiKey && provider !== "custom") {
      return {
        ok: false,
        error: isByok
          ? "No API key configured for BYOK mode."
          : "AI is not configured on this server (no OPENROUTER_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY env var). Switch to BYOK to use your own key.",
        mode: exec.mode,
        provider,
        model,
        latencyMs: Date.now() - start,
      };
    }

    try {
      const res = await performChatCompletion({
        endpoint,
        apiKey,
        model,
        provider,
        title: "Launchpad Connection Test",
        systemPrompt: 'Reply with valid JSON: {"ok": true}',
        userContent: "ping",
        includeResponseFormat: false,
        openrouterRequireZdr,
        maxTokens: 20,
        timeoutMs: 15_000,
      });

      if (!res.ok) {
        const rawBody = await res.text().catch(() => "");
        return {
          ok: false,
          statusCode: res.status,
          error: formatAiProviderError({
            provider,
            status: res.status,
            rawBody,
            isByok,
            model,
          }),
          mode: exec.mode,
          provider,
          model,
          latencyMs: Date.now() - start,
        };
      }

      return {
        ok: true,
        mode: exec.mode,
        provider,
        model,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Network error while contacting AI provider.",
        mode: exec.mode,
        provider,
        model,
        latencyMs: Date.now() - start,
      };
    }
  },
});

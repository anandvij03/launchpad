"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import {
  useWorkspace,
  useWorkspaceAction,
  useWorkspaceMutation,
  useWorkspaceQuery,
} from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/form";
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { cn, formatUserErrorMessage } from "@/lib/utils";

type ProviderId = "openrouter" | "openai" | "gemini" | "custom";

type AiAccessStatus = {
  caller_role: "owner" | "editor" | "viewer";
  mode: "credits" | "byok";
  byok_provider: ProviderId;
  has_byok_key: boolean;
  byok_key_preview: string | null;
  byok_base_url: string;
  byok_model: string;
  byok_openrouter_zdr: boolean;
  credits_remaining: number;
  credits_total_included: number;
  credits_used: number;
  is_unlimited: boolean;
  platform_ai_available: boolean;
  ai_configured: boolean;
  ai_status_reason?: "ready" | "no_server_key" | "no_credits" | "missing_byok_key";
};

const PROVIDER_DEFAULTS: Record<
  ProviderId,
  {
    label: string;
    defaultModel: string;
    presets: { id: string; label: string }[];
    placeholderKey: string;
    hint: string;
  }
> = {
  openrouter: {
    label: "OpenRouter (Multi-Model Router)",
    defaultModel: "openai/gpt-6-luna",
    presets: [
      { id: "openai/gpt-6-luna", label: "GPT-6 Luna" },
      { id: "google/gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite" },
      { id: "openrouter/auto", label: "Auto Router" },
      { id: "openrouter/free", label: "Free Router (Non-ZDR)" },
    ],
    placeholderKey: "sk-or-v1-...",
    hint: "Routes across OpenAI, Gemini, Claude, and open models with optional ZDR filtering.",
  },
  openai: {
    label: "OpenAI Direct",
    defaultModel: "gpt-6-luna",
    presets: [
      { id: "gpt-6-luna", label: "GPT-6 Luna (Fast)" },
      { id: "gpt-6.1-terra", label: "GPT-6.1 Terra (Vision/Writing)" },
      { id: "gpt-6.2-sol", label: "GPT-6.2 Sol (Balanced)" },
    ],
    placeholderKey: "sk-proj-...",
    hint: "Direct OpenAI API key for fast extraction, vision parsing, and SOP feedback.",
  },
  gemini: {
    label: "Google Gemini",
    defaultModel: "gemini-3.5-flash-lite",
    presets: [
      { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite" },
      { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
    ],
    placeholderKey: "AIza...",
    hint: "Google AI Studio key via Gemini OpenAI-compatible endpoint.",
  },
  custom: {
    label: "Custom OpenAI-Compatible Endpoint",
    defaultModel: "gpt-6-luna",
    presets: [{ id: "gpt-6-luna", label: "Default" }],
    placeholderKey: "Optional API key",
    hint: "Public HTTPS URL (e.g. Groq, Together, or tunneled Ollama/vLLM).",
  },
};

function AiAccessForm({
  status,
  isOwner,
}: {
  status: AiAccessStatus;
  isOwner: boolean;
}) {
  const saveConfig = useWorkspaceMutation(api.aiSettings.saveAiAccessConfig);
  const testConnection = useWorkspaceAction(api.aiSettings.testAiConnection);

  const [mode, setMode] = useState<"credits" | "byok">(status.mode);
  const [provider, setProvider] = useState<ProviderId>(status.byok_provider);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(status.byok_base_url || "");
  const [model, setModel] = useState(
    status.byok_model || PROVIDER_DEFAULTS[status.byok_provider].defaultModel
  );
  const [openrouterZdr, setOpenrouterZdr] = useState(
    status.byok_openrouter_zdr
  );

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const resolvedModel = model.trim() || PROVIDER_DEFAULTS[provider].defaultModel;
  const hasUnsavedChanges =
    mode !== status.mode ||
    provider !== status.byok_provider ||
    Boolean(apiKeyInput.trim()) ||
    (provider === "custom" && baseUrl.trim() !== (status.byok_base_url || "")) ||
    resolvedModel !==
      (status.byok_model || PROVIDER_DEFAULTS[status.byok_provider].defaultModel) ||
    (provider === "openrouter" && openrouterZdr !== status.byok_openrouter_zdr);

  const handleProviderChange = (nextProvider: ProviderId) => {
    const prevDefault = PROVIDER_DEFAULTS[provider].defaultModel;
    const prevKnown = PROVIDER_DEFAULTS[provider].presets.some(
      (p) => p.id === model.trim()
    );
    setProvider(nextProvider);
    if (!model.trim() || model.trim() === prevDefault || prevKnown) {
      setModel(PROVIDER_DEFAULTS[nextProvider].defaultModel);
    }
    setFeedback(null);
  };

  const persistCurrentForm = async () => {
    await saveConfig({
      mode,
      byok_provider: provider,
      new_api_key: apiKeyInput.trim() || undefined,
      byok_base_url: provider === "custom" ? baseUrl.trim() : undefined,
      byok_model: resolvedModel,
      byok_openrouter_zdr:
        provider === "openrouter" ? openrouterZdr : undefined,
    });
    setApiKeyInput("");
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await persistCurrentForm();
      setFeedback({
        type: "success",
        text:
          mode === "byok"
            ? "Saved BYOK configuration. AI features now run on your own key with zero credit deductions."
            : "Switched to Launchpad included credits mode.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatUserErrorMessage(err, "Failed to save AI configuration."),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await saveConfig({
        mode: "credits",
        clear_api_key: true,
      });
      setMode("credits");
      setApiKeyInput("");
      setFeedback({
        type: "success",
        text: "Cleared saved BYOK key and reverted to Launchpad credits.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatUserErrorMessage(err, "Failed to clear API key."),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      if (hasUnsavedChanges) {
        await persistCurrentForm();
      }
      const res = await testConnection({});
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error,
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Connected (${res.mode.toUpperCase()} · ${res.provider} / ${res.model}) in ${res.latencyMs}ms.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatUserErrorMessage(err, "Connection test failed."),
      });
    } finally {
      setTesting(false);
    }
  };

  const creditPct = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (status.credits_remaining / Math.max(1, status.credits_total_included)) *
          100
      )
    )
  );

  return (
    <section
      id="ai-settings"
      className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            AI &amp; Credits
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Extraction, fit scoring, SOPs, and CVs.
          </p>
        </div>

        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border self-start sm:self-auto",
            status.is_unlimited
              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
              : status.ai_configured
                ? "bg-primary/10 text-primary border-primary/30"
                : "bg-amber-500/10 text-amber-400 border-amber-500/30"
          )}
        >
          {status.is_unlimited ? (
            <>
              <KeyRound className="h-3.5 w-3.5" />
              <span>BYOK Active · Unlimited</span>
            </>
          ) : status.ai_configured ? (
            <>
              <Coins className="h-3.5 w-3.5" />
              <span>
                {status.credits_remaining} / {status.credits_total_included} Credits Left
              </span>
            </>
          ) : (
            <>
              <AlertCircle className="h-3.5 w-3.5" />
              <span>AI Not Configured</span>
            </>
          )}
        </span>
      </div>

      {/* Mode cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          disabled={!isOwner}
          onClick={() => {
            setMode("credits");
            setFeedback(null);
          }}
          className={cn(
            "text-left rounded-xl border p-4 space-y-2 transition-colors",
            mode === "credits"
              ? "border-primary bg-primary/5"
              : "border-border/60 bg-background/40 hover:bg-secondary/30",
            !isOwner && "opacity-75 cursor-not-allowed"
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold flex items-center gap-1.5">
              <Coins className="h-4 w-4 text-primary" />
              Included Credits
            </span>
            <span className="text-[11px] font-mono text-muted-foreground">
              {status.credits_remaining} left
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {status.credits_total_included} free credits (1 text/CV/SOP, 2 screenshot).
          </p>
          <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${creditPct}%` }}
            />
          </div>
        </button>

        <button
          type="button"
          disabled={!isOwner}
          onClick={() => {
            setMode("byok");
            setFeedback(null);
          }}
          className={cn(
            "text-left rounded-xl border p-4 space-y-2 transition-colors",
            mode === "byok"
              ? "border-emerald-500/60 bg-emerald-500/5"
              : "border-border/60 bg-background/40 hover:bg-secondary/30",
            !isOwner && "opacity-75 cursor-not-allowed"
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold flex items-center gap-1.5">
              <KeyRound className="h-4 w-4 text-emerald-400" />
              Your API key (BYOK)
            </span>
            {status.has_byok_key && (
              <span className="text-[11px] font-mono text-emerald-400">
                {status.byok_key_preview}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            OpenRouter, OpenAI, Gemini, or custom endpoint. Unlimited runs billed to your key.
          </p>
        </button>
      </div>

      {!status.platform_ai_available && mode === "credits" && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            No platform API key configured on this server. Add{" "}
            <strong>your own key</strong> below to use AI features.
          </span>
        </div>
      )}

      {mode === "byok" && (
        <div className="rounded-xl border border-border/70 bg-background/40 p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground block">
                AI Provider
              </label>
              <Select
                disabled={!isOwner || saving}
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as ProviderId)}
              >
                <option value="openrouter">{PROVIDER_DEFAULTS.openrouter.label}</option>
                <option value="openai">{PROVIDER_DEFAULTS.openai.label}</option>
                <option value="gemini">{PROVIDER_DEFAULTS.gemini.label}</option>
                <option value="custom">{PROVIDER_DEFAULTS.custom.label}</option>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {PROVIDER_DEFAULTS[provider].hint}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground block">
                Model ID
              </label>
              <Input
                disabled={!isOwner || saving}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={PROVIDER_DEFAULTS[provider].defaultModel}
              />
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {PROVIDER_DEFAULTS[provider].presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!isOwner || saving}
                    onClick={() => {
                      setModel(preset.id);
                      if (preset.id.endsWith(":free") || preset.id === "openrouter/free") {
                        setOpenrouterZdr(false);
                      }
                      setFeedback(null);
                    }}
                    className={cn(
                      "px-2 py-0.5 rounded border text-[10px] transition-colors",
                      model.trim() === preset.id
                        ? "border-primary/60 bg-primary/10 text-primary font-medium"
                        : "border-border/60 bg-secondary/30 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {provider === "openrouter" && (
            <div className="rounded-lg border border-border/70 bg-secondary/20 p-3 space-y-2">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={!isOwner || saving}
                  checked={openrouterZdr}
                  onChange={(e) => {
                    setOpenrouterZdr(e.target.checked);
                    setFeedback(null);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                />
                <span className="text-xs leading-relaxed">
                  <span className="font-medium text-foreground block">
                    Require Zero Data Retention (ZDR) endpoints only
                  </span>
                  <span className="text-[11px] text-muted-foreground block">
                    Sends <code>provider.zdr: true</code> and <code>data_collection: &quot;deny&quot;</code> so OpenRouter filters to zero-retention providers. Uncheck if using non-ZDR or <code>:free</code> models.
                  </span>
                </span>
              </label>

              <div className="flex items-start gap-2 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200/90">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  <strong>ZDR Disclaimer:</strong> Not all OpenRouter models or free endpoints support Zero Data Retention. ZDR applies only when ZDR routing is selected <em>and</em> a ZDR-eligible model/endpoint is chosen. Please be mindful when selecting models for sensitive essays or application records.
                </span>
              </div>
            </div>
          )}

          {provider === "custom" && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground block">
                Endpoint Base URL
              </label>
              <Input
                type="url"
                disabled={!isOwner || saving}
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.groq.com/openai/v1"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground block">
              API Key{" "}
              {status.has_byok_key && (
                <span className="text-emerald-400 font-normal">
                  (Saved: {status.byok_key_preview} — enter a new key only to replace)
                </span>
              )}
            </label>
            <div className="relative">
              <Input
                type={showKey ? "text" : "password"}
                disabled={!isOwner || saving}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  status.has_byok_key
                    ? "Leave blank to keep existing saved key"
                    : PROVIDER_DEFAULTS[provider].placeholderKey
                }
                className="pr-9"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showKey ? "Hide API key" : "Show API key"}
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Stored server-side per workspace and never returned to the browser after saving.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={cn(
            "rounded-lg border px-3 py-2 text-xs flex items-start gap-2",
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
          )}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {isOwner ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={handleSave}
              disabled={saving || testing}
              size="sm"
              className="gap-1.5"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save AI Settings</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleTest}
              disabled={saving || testing}
              className="gap-1.5"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5" />
              )}
              <span>{hasUnsavedChanges ? "Save & Test Connection" : "Test Saved Config"}</span>
            </Button>
          </div>

          {status.has_byok_key && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearKey}
              disabled={saving || testing}
              className="text-destructive hover:text-destructive gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Key</span>
            </Button>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only the workspace owner can modify BYOK keys. Usage remaining: {status.credits_remaining} credits.
        </p>
      )}
    </section>
  );
}

export function AiAccessSection() {
  const { isOwner } = useWorkspace();
  const status = useWorkspaceQuery(api.aiSettings.getAiAccessStatus) as
    | AiAccessStatus
    | undefined;

  if (!status) {
    return (
      <div
        id="ai-settings"
        className="bg-card border border-border rounded-xl p-6 text-xs text-muted-foreground"
      >
        Loading AI access settings...
      </div>
    );
  }

  // Key on loaded status fields avoids setState-in-effect warnings while staying synced if cleared remotely
  const formKey = `${status.mode}:${status.byok_provider}:${status.byok_model}:${status.byok_base_url}:${status.byok_openrouter_zdr}:${status.has_byok_key}`;

  return <AiAccessForm key={formKey} status={status} isOwner={isOwner} />;
}

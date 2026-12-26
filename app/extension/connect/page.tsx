"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Puzzle,
  ShieldCheck,
} from "lucide-react";

interface PairResponse {
  pairingToken: string;
  accessToken: string;
  convexUrl: string;
  appUrl: string;
  user: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
  };
}

declare global {
  interface Window {
    chrome?: {
      runtime?: {
        sendMessage?: (
          extensionId: string,
          message: unknown,
          callback?: (response: unknown) => void
        ) => void;
        lastError?: { message?: string };
      };
    };
  }
}

const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;

function ExtensionConnectContent() {
  const searchParams = useSearchParams();
  const initialExtId = searchParams.get("ext_id") || "";

  const [extensionId, setExtensionId] = useState(initialExtId);
  const [isPairing, setIsPairing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pairedPayload, setPairedPayload] = useState<PairResponse | null>(null);
  const [autoHandoffDone, setAutoHandoffDone] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const normalizedExtId = extensionId.trim();
  const isExtIdValid = EXTENSION_ID_PATTERN.test(normalizedExtId);

  const fallbackConnectionCode = useMemo(() => {
    if (!pairedPayload) return "";
    const json = JSON.stringify({
      appUrl: pairedPayload.appUrl,
      pairingToken: pairedPayload.pairingToken,
      convexUrl: pairedPayload.convexUrl,
    });
    return btoa(json);
  }, [pairedPayload]);

  async function trySendToExtension(extId: string, payload: PairResponse): Promise<boolean> {
    const sendMessage = window.chrome?.runtime?.sendMessage;
    if (!sendMessage) return false;

    return await new Promise<boolean>((resolve) => {
      try {
        sendMessage(
          extId,
          {
            type: "LAUNCHPAD_PAIR_SUCCESS",
            payload,
          },
          (response: unknown) => {
            if (window.chrome?.runtime?.lastError) {
              resolve(false);
              return;
            }
            const ok =
              response !== null &&
              typeof response === "object" &&
              "ok" in response &&
              (response as { ok?: unknown }).ok === true;
            resolve(ok);
          }
        );
      } catch {
        resolve(false);
      }
    });
  }

  async function handleAuthorize() {
    setError(null);
    setAutoHandoffDone(false);

    if (!isExtIdValid) {
      setError(
        "Enter the 32-character Chrome Extension ID (open the Launchpad Side Panel or chrome://extensions to find it)."
      );
      return;
    }

    setIsPairing(true);
    try {
      const response = await fetch("/api/extension/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extensionId: normalizedExtId }),
      });

      const data = (await response.json()) as PairResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Failed to authorize Chrome extension.");
      }

      setPairedPayload(data);
      const sent = await trySendToExtension(normalizedExtId, data);
      setAutoHandoffDone(sent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to pair Chrome extension.");
    } finally {
      setIsPairing(false);
    }
  }

  async function handleCopyCode() {
    if (!fallbackConnectionCode) return;
    await navigator.clipboard.writeText(fallbackConnectionCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg bg-card border border-border rounded-2xl p-7 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size="lg" showWordmark={false} />
            <div>
              <h1 className="text-lg font-bold tracking-tight">Pair Chrome Extension</h1>
              <p className="text-xs text-muted-foreground">
                Link the extension to your Launchpad workspace.
              </p>
            </div>
          </div>
          <Puzzle className="h-5 w-5 text-primary" />
        </div>

        <div className="rounded-xl bg-muted/40 border border-border/70 p-4 text-xs text-muted-foreground space-y-1.5">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Uses your active session
          </div>
          <p>
            No separate login. Signing out of Launchpad revokes extension access.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="ext-id-input" className="text-xs font-medium text-foreground block">
            Chrome Extension ID
          </label>
          <Input
            id="ext-id-input"
            placeholder="32-character ID (e.g. abcdefghijklmnopabcdefghijklmnop)"
            value={extensionId}
            onChange={(e) => setExtensionId(e.target.value)}
            className="font-mono text-xs"
          />
          <p className="text-[11px] text-muted-foreground">
            Click Connect from the side panel to auto-fill.
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {pairedPayload && autoHandoffDone && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Extension connected as {pairedPayload.user.email}</p>
              <p>
                Close this tab and clip from the Chrome side panel.
              </p>
            </div>
          </div>
        )}

        {pairedPayload && !autoHandoffDone && (
          <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs">
            <p className="font-medium text-foreground">
              Authorization created for <span className="font-semibold">{pairedPayload.user.email}</span>,
              but automatic handoff was blocked on this domain.
            </p>
            <p className="text-muted-foreground">
              Copy this one-time connection code and paste it into the extension&rsquo;s{" "}
              <span className="font-medium text-foreground">Manual Code</span> field:
            </p>
            <div className="flex gap-2">
              <Input readOnly value={fallbackConnectionCode} className="font-mono text-[11px]" />
              <Button type="button" variant="outline" size="sm" onClick={handleCopyCode}>
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <Link
            href="/settings"
            className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            Back to Settings
            <ExternalLink className="h-3 w-3" />
          </Link>
          <Button onClick={handleAuthorize} disabled={isPairing || !isExtIdValid}>
            {isPairing ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Authorizing...
              </>
            ) : pairedPayload ? (
              "Re-authorize Extension"
            ) : (
              "Authorize Chrome Extension"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function ExtensionConnectPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-background flex items-center justify-center text-sm text-muted-foreground">
          Loading extension pairing...
        </div>
      }
    >
      <ExtensionConnectContent />
    </Suspense>
  );
}

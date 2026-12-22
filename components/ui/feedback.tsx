"use client";

import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { Dialog } from "./dialog";
import { Button } from "./button";
import { cn } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

interface FeedbackContextValue {
  toast: {
    success: (message: string) => void;
    error: (message: string) => void;
    info: (message: string) => void;
  };
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const nextIdRef = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (kind: ToastKind, message: string) => {
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
      window.setTimeout(() => dismissToast(id), kind === "error" ? 6000 : 3800);
    },
    [dismissToast]
  );

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setPendingConfirm((current) => {
        if (current) current.resolve(false);
        return { ...options, resolve };
      });
    });
  }, []);

  const closeConfirm = useCallback((accepted: boolean) => {
    setPendingConfirm((current) => {
      if (current) {
        current.resolve(accepted);
      }
      return null;
    });
  }, []);

  const value = useMemo<FeedbackContextValue>(
    () => ({
      toast: {
        success: (msg) => pushToast("success", msg),
        error: (msg) => pushToast("error", msg),
        info: (msg) => pushToast("info", msg),
      },
      confirm,
    }),
    [pushToast, confirm]
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      {/* Accessible toast stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none print:hidden"
        >
          {toasts.map((item) => (
            <div
              key={item.id}
              role={item.kind === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md transition-all",
                item.kind === "success" && "bg-card/95 border-emerald-500/40 text-foreground",
                item.kind === "error" && "bg-card/95 border-destructive/50 text-foreground",
                item.kind === "info" && "bg-card/95 border-border text-foreground"
              )}
            >
              {item.kind === "success" && (
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              )}
              {item.kind === "error" && (
                <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              )}
              {item.kind === "info" && (
                <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              )}
              <span className="flex-1 leading-relaxed">{item.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                className="text-muted-foreground hover:text-foreground shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Confirmation dialog */}
      <Dialog
        open={Boolean(pendingConfirm)}
        onClose={() => closeConfirm(false)}
        title={pendingConfirm?.title || "Confirm action"}
        description={pendingConfirm?.description}
        className="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => closeConfirm(false)}>
            {pendingConfirm?.cancelLabel || "Cancel"}
          </Button>
          <Button
            variant={pendingConfirm?.destructive ? "destructive" : "default"}
            size="sm"
            onClick={() => closeConfirm(true)}
          >
            {pendingConfirm?.confirmLabel || "Confirm"}
          </Button>
        </div>
      </Dialog>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error("useFeedback must be used within FeedbackProvider");
  }
  return ctx;
}

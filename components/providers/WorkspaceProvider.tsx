"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

function decodeJwtRoutingClaims(token?: string | null): { iss?: string; aud?: string | string[] } | null {
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "="));
    const parsed = JSON.parse(json) as { iss?: string; aud?: string | string[] };
    return { iss: parsed.iss, aud: parsed.aud };
  } catch {
    return null;
  }
}

export type WorkspaceRole = "owner" | "editor" | "viewer";

export interface AccessibleWorkspace {
  _id: Id<"workspaces">;
  name: string;
  owner_user_id: string;
  owner_email: string;
  owner_username?: string;
  role: WorkspaceRole;
  isPersonal: boolean;
  created_at: number;
  terms_accepted_at?: number;
  policy_version?: string;
}

interface WorkspaceContextValue {
  workspaces: AccessibleWorkspace[];
  activeWorkspace: AccessibleWorkspace | null;
  activeWorkspaceId: Id<"workspaces"> | null;
  role: WorkspaceRole;
  isOwner: boolean;
  canEdit: boolean;
  isLoading: boolean;
  authError: string | null;
  setActiveWorkspaceId: (id: Id<"workspaces">) => void;
  retryWorkspaceInit: () => void;
}

const ACTIVE_WORKSPACE_KEY = "launchpad_active_workspace_id";

const WorkspaceContext = createContext<WorkspaceContextValue>({
  workspaces: [],
  activeWorkspace: null,
  activeWorkspaceId: null,
  role: "owner",
  isOwner: true,
  canEdit: true,
  isLoading: true,
  authError: null,
  setActiveWorkspaceId: () => {},
  retryWorkspaceInit: () => {},
});

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const { getAccessToken } = useAccessToken();
  const ensurePersonalWorkspace = useMutation(api.workspaces.ensurePersonalWorkspace);
  const workspaces = useQuery(
    api.workspaces.listAccessibleWorkspaces,
    isAuthenticated ? {} : "skip"
  );

  const selectedId = useSyncExternalStore(
    (onStoreChange) => {
      const handler = () => onStoreChange();
      window.addEventListener("storage", handler);
      window.addEventListener("launchpad:workspace-change", handler);
      return () => {
        window.removeEventListener("storage", handler);
        window.removeEventListener("launchpad:workspace-change", handler);
      };
    },
    () => {
      try {
        return localStorage.getItem(ACTIVE_WORKSPACE_KEY);
      } catch {
        return null;
      }
    },
    () => null
  );
  const [authErrorState, setAuthErrorState] = useState<{
    kind: "jwt" | "init";
    message: string;
  } | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const ensuredOnceRef = useRef(false);

  // Surface a clear error if WorkOS signed in but Convex refuses/never receives a valid JWT
  useEffect(() => {
    if (isAuthenticated || isAuthLoading) return;

    const timer = setTimeout(async () => {
      let diagnostic = "";
      try {
        const token = await getAccessToken();
        const claims = decodeJwtRoutingClaims(token);
        if (claims?.iss || claims?.aud) {
          diagnostic = ` [Token iss: ${claims.iss || "none"}${claims.aud ? `, aud: ${JSON.stringify(claims.aud)}` : ""}; Convex: ${process.env.NEXT_PUBLIC_CONVEX_URL || "unset"}]`;
        }
      } catch {
        // ignore diagnostic decode errors
      }
      setAuthErrorState((prev) =>
        prev || {
          kind: "jwt",
          message: `Convex authentication did not complete. Verify WORKOS_CLIENT_ID in Convex matches this environment and that convex/auth.config.ts is deployed (npx convex deploy for prod).${diagnostic}`,
        }
      );
    }, 4500);

    return () => clearTimeout(timer);
  }, [isAuthenticated, isAuthLoading, getAccessToken, retryTick]);

  // Ensure the signed-in user has their personal workspace and claim any email invites
  useEffect(() => {
    if (!isAuthenticated || ensuredOnceRef.current) return;
    ensuredOnceRef.current = true;
    let acceptedPolicyVersion: string | undefined;
    try {
      acceptedPolicyVersion = localStorage.getItem("launchpad_pending_consent_v") || undefined;
    } catch {
      // ignore storage errors
    }
    ensurePersonalWorkspace(acceptedPolicyVersion ? { acceptedPolicyVersion } : {})
      .then(() => {
        setAuthErrorState(null);
        if (acceptedPolicyVersion) {
          try {
            localStorage.removeItem("launchpad_pending_consent_v");
          } catch {
            // ignore
          }
        }
      })
      .catch((err) => {
        ensuredOnceRef.current = false;
        setAuthErrorState({
          kind: "init",
          message: err?.message || "Failed to initialize workspace.",
        });
      });
  }, [isAuthenticated, ensurePersonalWorkspace, retryTick]);

  const retryWorkspaceInit = useCallback(() => {
    ensuredOnceRef.current = false;
    setAuthErrorState(null);
    setRetryTick((t) => t + 1);
  }, []);

  const authError =
    authErrorState?.kind === "jwt" && isAuthenticated
      ? null
      : authErrorState?.message ?? null;

  const activeWorkspace = useMemo<AccessibleWorkspace | null>(() => {
    if (!workspaces || workspaces.length === 0) return null;
    if (selectedId) {
      const match = workspaces.find((w) => String(w._id) === selectedId);
      if (match) return match;
    }
    return workspaces.find((w) => w.isPersonal) || workspaces[0];
  }, [workspaces, selectedId]);

  // Keep localStorage aligned if active workspace falls back after revocation
  useEffect(() => {
    if (!activeWorkspace) return;
    const activeStr = String(activeWorkspace._id);
    if (selectedId !== activeStr) {
      try {
        localStorage.setItem(ACTIVE_WORKSPACE_KEY, activeStr);
        window.dispatchEvent(new Event("launchpad:workspace-change"));
      } catch {
        // ignore
      }
    }
  }, [activeWorkspace, selectedId]);

  const setActiveWorkspaceId = useCallback((id: Id<"workspaces">) => {
    const idStr = String(id);
    try {
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, idStr);
      window.dispatchEvent(new Event("launchpad:workspace-change"));
    } catch {
      // ignore
    }
  }, []);

  const role: WorkspaceRole = activeWorkspace?.role || "owner";
  const value = useMemo<WorkspaceContextValue>(
    () => ({
      workspaces: workspaces || [],
      activeWorkspace,
      activeWorkspaceId: activeWorkspace?._id || null,
      role,
      isOwner: role === "owner",
      canEdit: role === "owner" || role === "editor",
      isLoading: isAuthLoading || (isAuthenticated && workspaces === undefined),
      authError,
      setActiveWorkspaceId,
      retryWorkspaceInit,
    }),
    [
      workspaces,
      activeWorkspace,
      role,
      isAuthLoading,
      isAuthenticated,
      authError,
      setActiveWorkspaceId,
      retryWorkspaceInit,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}

type ArgsWithoutWorkspace<A> = Omit<A, "workspace_id">;
type OptionalRestArgsIfEmpty<A> = Record<string, never> extends A ? [args?: A] : [args: A];

/**
 * Queries Convex scoped to the active workspace, automatically skipping until
 * WorkOS AuthKit authentication and workspace resolution finish.
 */
export function useWorkspaceQuery<Q extends FunctionReference<"query">>(
  queryRef: Q,
  args?: ArgsWithoutWorkspace<FunctionArgs<Q>> | "skip"
): FunctionReturnType<Q> | undefined {
  const { isAuthenticated } = useConvexAuth();
  const { activeWorkspaceId } = useWorkspace();

  const shouldSkip = args === "skip" || !isAuthenticated || !activeWorkspaceId;
  const mergedArgs = shouldSkip
    ? ("skip" as const)
    : ({
        ...((args as Record<string, unknown> | undefined) ?? {}),
        workspace_id: activeWorkspaceId,
      } as FunctionArgs<Q>);

  return useQuery(queryRef, mergedArgs as any);
}

/**
 * Wraps a Convex mutation to automatically include the active `workspace_id`.
 */
export function useWorkspaceMutation<M extends FunctionReference<"mutation">>(
  mutationRef: M
): (
  ...args: OptionalRestArgsIfEmpty<ArgsWithoutWorkspace<FunctionArgs<M>>>
) => Promise<FunctionReturnType<M>> {
  const { activeWorkspaceId } = useWorkspace();
  const mutate = useMutation(mutationRef);

  return useCallback(
    (
      ...args: OptionalRestArgsIfEmpty<ArgsWithoutWorkspace<FunctionArgs<M>>>
    ): Promise<FunctionReturnType<M>> => {
      if (!activeWorkspaceId) {
        return Promise.reject(
          new Error("Workspace is still initializing. Please try again in a moment.")
        );
      }
      const payload = {
        ...((args[0] as Record<string, unknown> | undefined) ?? {}),
        workspace_id: activeWorkspaceId,
      };
      return mutate(payload as any);
    },
    [mutate, activeWorkspaceId]
  );
}

/**
 * Wraps a Convex action to automatically include the active `workspace_id`.
 */
export function useWorkspaceAction<A extends FunctionReference<"action">>(
  actionRef: A
): (
  ...args: OptionalRestArgsIfEmpty<ArgsWithoutWorkspace<FunctionArgs<A>>>
) => Promise<FunctionReturnType<A>> {
  const { activeWorkspaceId } = useWorkspace();
  const runAction = useAction(actionRef);

  return useCallback(
    (
      ...args: OptionalRestArgsIfEmpty<ArgsWithoutWorkspace<FunctionArgs<A>>>
    ): Promise<FunctionReturnType<A>> => {
      if (!activeWorkspaceId) {
        return Promise.reject(
          new Error("Workspace is still initializing. Please try again in a moment.")
        );
      }
      const payload = {
        ...((args[0] as Record<string, unknown> | undefined) ?? {}),
        workspace_id: activeWorkspaceId,
      };
      return runAction(payload as any);
    },
    [runAction, activeWorkspaceId]
  );
}

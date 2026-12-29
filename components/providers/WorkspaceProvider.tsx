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
import {
  getUseCaseConfig,
  type EnabledTracks,
  type UseCase,
  type UseCaseConfig,
  type ViewScope,
} from "@/lib/useCaseConfig";

function decodeJwtRoutingClaims(token?: string | null): { iss?: string; aud?: string | string[]; exp?: number } | null {
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "="));
    const parsed = JSON.parse(json) as { iss?: string; aud?: string | string[]; exp?: number };
    return { iss: parsed.iss, aud: parsed.aud, exp: parsed.exp };
  } catch {
    return null;
  }
}

export type WorkspaceRole = "owner" | "editor" | "viewer";

export interface AccessibleWorkspace {
  _id: Id<"workspaces">;
  name: string;
  owner_display_name?: string;
  owner_user_id: string;
  owner_email: string;
  owner_username?: string;
  role: WorkspaceRole;
  isPersonal: boolean;
  created_at: number;
  terms_accepted_at?: number;
  policy_version?: string;
}

export interface WorkspaceAuthErrorDetails {
  kind: "jwt" | "init";
  title: string;
  message: string;
  diagnostic?: string;
}

interface WorkspaceContextValue {
  workspaces: AccessibleWorkspace[];
  activeWorkspace: AccessibleWorkspace | null;
  activeWorkspaceId: Id<"workspaces"> | null;
  role: WorkspaceRole;
  isOwner: boolean;
  canEdit: boolean;
  useCase: UseCase;
  enabledTracks: EnabledTracks;
  useCaseConfig: UseCaseConfig;
  isProfileLoading: boolean;
  hasCompletedOnboarding: boolean;
  viewScope: ViewScope;
  selectedCohortIds: Id<"workspaces">[];
  isLoading: boolean;
  isRetrying: boolean;
  authError: string | null;
  authErrorDetails: WorkspaceAuthErrorDetails | null;
  setActiveWorkspaceId: (id: Id<"workspaces">) => void;
  setViewScope: (scope: ViewScope) => void;
  setSelectedCohortIds: (ids: Id<"workspaces">[]) => void;
  setUseCase: (
    nextUseCase: UseCase,
    defaultScope?: ViewScope,
    enabledTracks?: EnabledTracks
  ) => Promise<void>;
  openClientWorkspace: (id: Id<"workspaces">) => void;
  retryWorkspaceInit: () => void;
}

const ACTIVE_WORKSPACE_KEY = "launchpad_active_workspace_id";
const VIEW_SCOPE_KEY = "launchpad_view_scope";
const COHORT_IDS_KEY = "launchpad_cohort_ids";
const ENABLED_TRACKS_KEY = "launchpad_enabled_tracks";
const DEFAULT_USE_CASE_CONFIG = getUseCaseConfig("personal");

const WorkspaceContext = createContext<WorkspaceContextValue>({
  workspaces: [],
  activeWorkspace: null,
  activeWorkspaceId: null,
  role: "owner",
  isOwner: true,
  canEdit: true,
  useCase: "personal",
  enabledTracks: "both",
  useCaseConfig: DEFAULT_USE_CASE_CONFIG,
  isProfileLoading: false,
  hasCompletedOnboarding: true,
  viewScope: "workspace",
  selectedCohortIds: [],
  isLoading: true,
  isRetrying: false,
  authError: null,
  authErrorDetails: null,
  setActiveWorkspaceId: () => {},
  setViewScope: () => {},
  setSelectedCohortIds: () => {},
  setUseCase: async () => {},
  openClientWorkspace: () => {},
  retryWorkspaceInit: () => {},
});

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const { getAccessToken, refresh } = useAccessToken();
  const ensurePersonalWorkspace = useMutation(api.workspaces.ensurePersonalWorkspace);
  const setUseCaseMutation = useMutation(api.userProfile.setUseCase);
  const workspaces = useQuery(
    api.workspaces.listAccessibleWorkspaces,
    isAuthenticated ? {} : "skip"
  );
  const myProfile = useQuery(
    api.userProfile.getMyProfile,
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
  const [authErrorState, setAuthErrorState] =
    useState<WorkspaceAuthErrorDetails | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const ensuredOnceRef = useRef(false);

  // Gracefully attempt a silent WorkOS token refresh before surfacing an auth timeout
  useEffect(() => {
    if (isAuthenticated || isAuthLoading) return;

    let cancelled = false;
    let finalTimer: ReturnType<typeof setTimeout> | undefined;

    const refreshTimer = setTimeout(async () => {
      if (cancelled) return;
      try {
        await refresh();
      } catch {
        // handled by final diagnostic check if session stays unauthenticated
      }

      if (cancelled) return;
      finalTimer = setTimeout(async () => {
        if (cancelled) return;
        let diagnostic = `code=AUTH_SYNC_TIMEOUT`;
        try {
          const token = await getAccessToken();
          const claims = decodeJwtRoutingClaims(token);
          const expired =
            typeof claims?.exp === "number"
              ? claims.exp <= Math.floor(Date.now() / 1000)
              : undefined;
          diagnostic = [
            `code=AUTH_SYNC_TIMEOUT`,
            claims?.iss ? `iss=${claims.iss}` : "token=missing",
            claims?.aud ? `aud=${JSON.stringify(claims.aud)}` : null,
            expired !== undefined ? `expired=${expired}` : null,
            process.env.NEXT_PUBLIC_CONVEX_URL
              ? `backend=${process.env.NEXT_PUBLIC_CONVEX_URL}`
              : null,
          ]
            .filter(Boolean)
            .join(" · ");
        } catch {
          // ignore diagnostic decode errors
        }

        setAuthErrorState((prev) =>
          prev || {
            kind: "jwt",
            title: "Unable to verify your session",
            message:
              "Your sign-in session may have expired or is temporarily out of sync. Refresh your session below, or sign in again to continue.",
            diagnostic,
          }
        );
      }, 5500);
    }, 3500);

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer);
      if (finalTimer) clearTimeout(finalTimer);
    };
  }, [isAuthenticated, isAuthLoading, getAccessToken, refresh, retryTick]);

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
          title: "Couldn't load your workspace",
          message:
            "We ran into a temporary issue loading your workspace data. Try refreshing your session or signing back in.",
          diagnostic: err?.message || "WORKSPACE_INIT_FAILED",
        });
      });
  }, [isAuthenticated, ensurePersonalWorkspace, retryTick]);

  const retryWorkspaceInit = useCallback(async () => {
    setIsRetrying(true);
    ensuredOnceRef.current = false;
    setAuthErrorState(null);
    try {
      await refresh();
    } catch {
      // Retry flow continues so user gets fresh feedback if refresh fails
    } finally {
      setRetryTick((t) => t + 1);
      setIsRetrying(false);
    }
  }, [refresh]);

  const authErrorDetails =
    authErrorState?.kind === "jwt" && isAuthenticated
      ? null
      : authErrorState;
  const authError = authErrorDetails?.message ?? null;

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

  const storedScope = useSyncExternalStore(
    (onStoreChange) => {
      const handler = () => onStoreChange();
      window.addEventListener("storage", handler);
      window.addEventListener("launchpad:view-scope-change", handler);
      return () => {
        window.removeEventListener("storage", handler);
        window.removeEventListener("launchpad:view-scope-change", handler);
      };
    },
    () => {
      try {
        const val = localStorage.getItem(VIEW_SCOPE_KEY);
        return val === "cohort" || val === "workspace" ? val : null;
      } catch {
        return null;
      }
    },
    () => null
  );

  const storedCohortIdsRaw = useSyncExternalStore(
    (onStoreChange) => {
      const handler = () => onStoreChange();
      window.addEventListener("storage", handler);
      window.addEventListener("launchpad:cohort-ids-change", handler);
      return () => {
        window.removeEventListener("storage", handler);
        window.removeEventListener("launchpad:cohort-ids-change", handler);
      };
    },
    () => {
      try {
        return localStorage.getItem(COHORT_IDS_KEY);
      } catch {
        return null;
      }
    },
    () => null
  );

  const setActiveWorkspaceId = useCallback((id: Id<"workspaces">) => {
    const idStr = String(id);
    try {
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, idStr);
      window.dispatchEvent(new Event("launchpad:workspace-change"));
    } catch {
      // ignore
    }
  }, []);

  const setViewScope = useCallback((scope: ViewScope) => {
    try {
      localStorage.setItem(VIEW_SCOPE_KEY, scope);
      window.dispatchEvent(new Event("launchpad:view-scope-change"));
    } catch {
      // ignore
    }
  }, []);

  const setSelectedCohortIds = useCallback((ids: Id<"workspaces">[]) => {
    try {
      localStorage.setItem(COHORT_IDS_KEY, JSON.stringify(ids));
      window.dispatchEvent(new Event("launchpad:cohort-ids-change"));
    } catch {
      // ignore
    }
  }, []);

  const openClientWorkspace = useCallback(
    (id: Id<"workspaces">) => {
      setActiveWorkspaceId(id);
      setViewScope("workspace");
    },
    [setActiveWorkspaceId, setViewScope]
  );

  const storedEnabledTracks = useSyncExternalStore(
    (onStoreChange) => {
      const handler = () => onStoreChange();
      window.addEventListener("storage", handler);
      window.addEventListener("launchpad:enabled-tracks-change", handler);
      return () => {
        window.removeEventListener("storage", handler);
        window.removeEventListener("launchpad:enabled-tracks-change", handler);
      };
    },
    () => {
      try {
        const val = localStorage.getItem(ENABLED_TRACKS_KEY);
        return val === "both" || val === "academia" || val === "industry"
          ? val
          : null;
      } catch {
        return null;
      }
    },
    () => null
  );

  const setUseCase = useCallback(
    async (
      nextUseCase: UseCase,
      defaultScope?: ViewScope,
      nextEnabledTracks?: EnabledTracks
    ) => {
      const resolvedScope: ViewScope =
        nextUseCase === "personal" ? "workspace" : defaultScope ?? "cohort";
      const resolvedTracks: EnabledTracks =
        nextUseCase === "personal"
          ? nextEnabledTracks ?? "both"
          : nextUseCase === "admissions_counselor"
          ? "academia"
          : nextUseCase === "job_agent"
          ? "industry"
          : "both";
      try {
        await setUseCaseMutation({
          use_case: nextUseCase,
          enabled_tracks: resolvedTracks,
          default_view_scope: resolvedScope,
        });
      } catch (err: any) {
        const msg = String(err?.message || "");
        if (
          msg.includes("ArgumentValidationError") &&
          msg.includes("enabled_tracks")
        ) {
          // Backend hasn't pushed `enabled_tracks` yet — persist core use case remotely
          // and keep track preference synced locally until `npx convex dev` runs.
          await setUseCaseMutation({
            use_case: nextUseCase,
            default_view_scope: resolvedScope,
          });
        } else {
          throw err;
        }
      }
      try {
        localStorage.setItem(ENABLED_TRACKS_KEY, resolvedTracks);
        window.dispatchEvent(new Event("launchpad:enabled-tracks-change"));
      } catch {
        // ignore
      }
      setViewScope(resolvedScope);
    },
    [setUseCaseMutation, setViewScope]
  );

  const useCase: UseCase = myProfile?.use_case ?? "personal";
  const enabledTracks: EnabledTracks =
    useCase === "personal"
      ? myProfile?.enabled_tracks ?? storedEnabledTracks ?? "both"
      : useCase === "admissions_counselor"
      ? "academia"
      : useCase === "job_agent"
      ? "industry"
      : "both";
  const useCaseConfig = useMemo(
    () => getUseCaseConfig(useCase, enabledTracks),
    [useCase, enabledTracks]
  );
  const isProfileLoading = isAuthenticated && myProfile === undefined;
  const hasCompletedOnboarding =
    !isAuthenticated || isProfileLoading
      ? true
      : Boolean(myProfile?.onboarding_completed_at);

  const viewScope: ViewScope = useMemo(() => {
    if (!useCaseConfig.isMultiClient) return "workspace";
    if (storedScope === "cohort" || storedScope === "workspace") {
      return storedScope;
    }
    return myProfile?.default_view_scope ?? "cohort";
  }, [useCaseConfig.isMultiClient, storedScope, myProfile?.default_view_scope]);

  const selectedCohortIds = useMemo<Id<"workspaces">[]>(() => {
    if (!storedCohortIdsRaw || !workspaces) return [];
    try {
      const parsed = JSON.parse(storedCohortIdsRaw);
      if (!Array.isArray(parsed)) return [];
      const accessible = new Set(workspaces.map((w) => String(w._id)));
      return parsed.filter(
        (id): id is Id<"workspaces"> =>
          typeof id === "string" && accessible.has(id)
      );
    } catch {
      return [];
    }
  }, [storedCohortIdsRaw, workspaces]);

  const role: WorkspaceRole = activeWorkspace?.role || "owner";
  const value = useMemo<WorkspaceContextValue>(
    () => ({
      workspaces: workspaces || [],
      activeWorkspace,
      activeWorkspaceId: activeWorkspace?._id || null,
      role,
      isOwner: role === "owner",
      canEdit: role === "owner" || role === "editor",
      useCase,
      enabledTracks,
      useCaseConfig,
      isProfileLoading,
      hasCompletedOnboarding,
      viewScope,
      selectedCohortIds,
      isLoading: isAuthLoading || (isAuthenticated && workspaces === undefined),
      isRetrying,
      authError,
      authErrorDetails,
      setActiveWorkspaceId,
      setViewScope,
      setSelectedCohortIds,
      setUseCase,
      openClientWorkspace,
      retryWorkspaceInit,
    }),
    [
      workspaces,
      activeWorkspace,
      role,
      useCase,
      enabledTracks,
      useCaseConfig,
      isProfileLoading,
      hasCompletedOnboarding,
      viewScope,
      selectedCohortIds,
      isAuthLoading,
      isAuthenticated,
      isRetrying,
      authError,
      authErrorDetails,
      setActiveWorkspaceId,
      setViewScope,
      setSelectedCohortIds,
      setUseCase,
      openClientWorkspace,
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

"use client";

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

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
});

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const ensurePersonalWorkspace = useMutation(api.workspaces.ensurePersonalWorkspace);
  const workspaces = useQuery(
    api.workspaces.listAccessibleWorkspaces,
    isAuthenticated ? {} : "skip"
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const ensuredOnceRef = useRef(false);

  // Hydrate previously selected workspace ID from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_WORKSPACE_KEY);
      if (saved) setSelectedId(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Ensure the signed-in user has their personal workspace and claim any email invites
  useEffect(() => {
    if (!isAuthenticated || ensuredOnceRef.current) return;
    ensuredOnceRef.current = true;
    ensurePersonalWorkspace({})
      .then(() => setAuthError(null))
      .catch((err) => {
        ensuredOnceRef.current = false;
        setAuthError(err?.message || "Failed to initialize workspace.");
      });
  }, [isAuthenticated, ensurePersonalWorkspace]);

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
      setSelectedId(activeStr);
      try {
        localStorage.setItem(ACTIVE_WORKSPACE_KEY, activeStr);
      } catch {
        // ignore
      }
    }
  }, [activeWorkspace, selectedId]);

  const setActiveWorkspaceId = (id: Id<"workspaces">) => {
    const idStr = String(id);
    setSelectedId(idStr);
    try {
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, idStr);
    } catch {
      // ignore
    }
  };

  const role: WorkspaceRole = activeWorkspace?.role || "owner";
  const value: WorkspaceContextValue = {
    workspaces: workspaces || [],
    activeWorkspace,
    activeWorkspaceId: activeWorkspace?._id || null,
    role,
    isOwner: role === "owner",
    canEdit: role === "owner" || role === "editor",
    isLoading: isAuthLoading || (isAuthenticated && workspaces === undefined),
    authError,
    setActiveWorkspaceId,
  };

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}

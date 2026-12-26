"use client";

import { ReactNode, useCallback, useState } from "react";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
import {
  AuthKitProvider,
  useAccessToken,
  useAuth,
} from "@workos-inc/authkit-nextjs/components";

function isJwtExpiredOrExpiring(token?: string | null, skewSeconds = 15): boolean {
  if (!token) return true;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "="));
    const parsed = JSON.parse(json) as { exp?: number };
    if (typeof parsed.exp !== "number") return false;
    return parsed.exp <= Math.floor(Date.now() / 1000) + skewSeconds;
  } catch {
    return false;
  }
}

function useAuthFromAuthKit() {
  const { user, loading: isLoading } = useAuth();
  const { getAccessToken, refresh } = useAccessToken();

  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken?: boolean } = {}): Promise<string | null> => {
      if (!user) {
        return null;
      }
      try {
        if (forceRefreshToken) {
          return (await refresh()) ?? null;
        }
        const token = await getAccessToken();
        if (!token || isJwtExpiredOrExpiring(token)) {
          return (await refresh()) ?? token ?? null;
        }
        return token;
      } catch (error) {
        console.error("Failed to fetch WorkOS access token, trying refresh:", error);
        try {
          return (await refresh()) ?? null;
        } catch (refreshError) {
          console.error("Terminal WorkOS token refresh failure:", refreshError);
          return null;
        }
      }
    },
    [user, refresh, getAccessToken]
  );

  return {
    isLoading,
    isAuthenticated: Boolean(user),
    fetchAccessToken,
  };
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const [convex] = useState(
    () => new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL as string)
  );

  return (
    <AuthKitProvider>
      <ConvexProviderWithAuth client={convex} useAuth={useAuthFromAuthKit}>
        {children}
      </ConvexProviderWithAuth>
    </AuthKitProvider>
  );
}

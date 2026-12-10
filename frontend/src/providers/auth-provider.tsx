'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, fetchMe, signOutUser } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { User } from '@/types/api';

const TOKEN_STORAGE_KEY = 'backend_test_access_token';

interface AuthContextValue {
  token: string | null;
  user: User | null;
  isHydrated: boolean;
  isLoadingUser: boolean;
  setSession: (accessToken: string, user?: User) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (stored) {
      setToken(stored);
    }
    setIsHydrated(true);
  }, []);

  const logout = useCallback(async () => {
    setIsLoggingOut(true);
    try {
      await queryClient.cancelQueries();
      const currentToken = token ?? window.localStorage.getItem(TOKEN_STORAGE_KEY);
      await signOutUser(currentToken).catch(() => {});
    } finally {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      setToken(null);
      queryClient.clear();
      queryClient.setQueryData(queryKeys.me(null), null);
      setIsLoggingOut(false);
    }
  }, [queryClient, token]);

  const setSession = useCallback(
    (accessToken: string, user?: User) => {
      if (accessToken) {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
        setToken(accessToken);
      }
      if (user) {
        queryClient.setQueryData(queryKeys.me(accessToken || null), {
          data: user,
          token: accessToken || undefined,
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.me(accessToken || null) });
    },
    [queryClient]
  );

  const meQuery = useQuery({
    queryKey: queryKeys.me(token),
    queryFn: () => fetchMe(token),
    enabled: isHydrated && !isLoggingOut,
    staleTime: 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    if (!meQuery.isSuccess) return;
    if (meQuery.data === null && token) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      setToken(null);
    } else if (meQuery.data?.token && !token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, meQuery.data.token);
      setToken(meQuery.data.token);
    }
  }, [meQuery.isSuccess, meQuery.data, token]);

  useEffect(() => {
    if (meQuery.error instanceof ApiError && meQuery.error.status === 401) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      setToken(null);
      queryClient.clear();
    }
  }, [meQuery.error, queryClient]);

  const value: AuthContextValue = {
    token,
    user: meQuery.data?.data ?? null,
    isHydrated,
    isLoadingUser: isHydrated && meQuery.isLoading,
    setSession,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

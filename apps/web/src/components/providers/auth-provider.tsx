'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import type { AuthUser } from '@poli-erp/shared';
import { api } from '@/lib/api/client';
import {
  clearStoredSession,
  getStoredRefreshToken,
  getStoredToken,
  getStoredUser,
  persistSession,
} from '@/lib/auth/session';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: (redirectTo?: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = getStoredUser();
    const storedToken = getStoredToken();

    if (storedUser && storedToken) {
      setUser(storedUser);
      setAccessToken(storedToken);
    } else {
      clearStoredSession();
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const onRefreshed = (event: Event) => {
      const token = (event as CustomEvent<{ accessToken?: string }>).detail
        ?.accessToken;
      if (token) setAccessToken(token);
    };
    window.addEventListener('poli-auth-refreshed', onRefreshed);
    return () => window.removeEventListener('poli-auth-refreshed', onRefreshed);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.auth.login({ email, password });
    const loggedUser = response.user as AuthUser;
    persistSession(
      response.accessToken,
      response.refreshToken,
      loggedUser,
    );
    setUser(loggedUser);
    setAccessToken(response.accessToken);
    return loggedUser;
  }, []);

  const logout = useCallback(async (redirectTo = '/login') => {
    const refreshToken = getStoredRefreshToken();
    if (refreshToken) {
      try {
        await api.auth.logout(refreshToken);
      } catch {
        // El cierre local no debe bloquearse si el servidor no responde.
      }
    }
    clearStoredSession();
    setUser(null);
    setAccessToken(null);
    router.push(redirectTo);
  }, [router]);

  const value = useMemo(
    () => ({ user, accessToken, loading, login, logout }),
    [user, accessToken, loading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return context;
}

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiClientError } from '../../services/authApi';
import type { AuthUserSummary, SystemRole } from '../../types/auth';

const ADMIN_AUTH_BASE = '/api/v1/admin/auth';

let cachedAdminCsrfToken: string | null = null;

async function ensureAdminCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedAdminCsrfToken && !forceRefresh) return cachedAdminCsrfToken;
  const res = await fetch(`${ADMIN_AUTH_BASE}/csrf-token`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const payload = (await res.json()) as { success?: boolean; data?: { csrfToken: string } };
  if (!res.ok || !payload.data?.csrfToken) {
    throw new ApiClientError('Failed to obtain administrative CSRF token.', res.status, 'CSRF_FETCH_FAILED');
  }
  cachedAdminCsrfToken = payload.data.csrfToken;
  return cachedAdminCsrfToken;
}

async function adminAuthRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['X-CSRF-Token'] = await ensureAdminCsrfToken();

  let res = await fetch(`${ADMIN_AUTH_BASE}${path}`, {
    method,
    credentials: 'include',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  if (res.status === 403 && method !== 'GET') {
    const errJson = (await res.clone().json().catch(() => null)) as { error?: { code?: string } } | null;
    if (errJson?.error?.code === 'CSRF_TOKEN_INVALID') {
      headers['X-CSRF-Token'] = await ensureAdminCsrfToken(true);
      res = await fetch(`${ADMIN_AUTH_BASE}${path}`, {
        method,
        credentials: 'include',
        headers,
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      });
    }
  }

  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    error?: { code?: string; message?: string };
  } | null;

  if (!res.ok || !json?.success) {
    throw new ApiClientError(
      json?.error?.message || `Administrative authentication failed (${res.status})`,
      res.status,
      json?.error?.code || 'ADMIN_AUTH_FAILED',
    );
  }
  return json.data as T;
}

interface AdminAuthContextValue {
  user: AuthUserSummary | null;
  loading: boolean;
  sessionErrorCode: string | null;
  login: (email: string, password: string) => Promise<AuthUserSummary>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  hasRole: (role: SystemRole) => boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionErrorCode, setSessionErrorCode] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminAuthRequest<{ user: AuthUserSummary }>('/me');
      setUser(data.user);
      setSessionErrorCode(null);
    } catch (err) {
      setUser(null);
      if (err instanceof ApiClientError) {
        setSessionErrorCode(err.code);
      } else {
        setSessionErrorCode('UNAUTHORIZED');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await adminAuthRequest<{ user: AuthUserSummary; csrfToken: string }>('/login', {
      method: 'POST',
      body: { email, password },
    });
    if (data.csrfToken) cachedAdminCsrfToken = data.csrfToken;
    setUser(data.user);
    setSessionErrorCode(null);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await adminAuthRequest('/logout', { method: 'POST' });
    } finally {
      cachedAdminCsrfToken = null;
      setUser(null);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await adminAuthRequest('/logout-all', { method: 'POST' });
    } finally {
      cachedAdminCsrfToken = null;
      setUser(null);
    }
  }, []);

  const hasRole = useCallback(
    (role: SystemRole) => Boolean(user?.roles.includes(role)),
    [user],
  );

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.roles.includes('super_admin')) return true;
      return user.permissions.includes(permission);
    },
    [user],
  );

  const hasAnyPermission = useCallback(
    (...permissions: string[]) => {
      if (!user) return false;
      if (user.roles.includes('super_admin')) return true;
      return permissions.some((p) => user.permissions.includes(p));
    },
    [user],
  );

  return (
    <AdminAuthContext.Provider
      value={{
        user,
        loading,
        sessionErrorCode,
        login,
        logout,
        logoutAll,
        refreshAuth,
        hasRole,
        hasPermission,
        hasAnyPermission,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  }
  return ctx;
}

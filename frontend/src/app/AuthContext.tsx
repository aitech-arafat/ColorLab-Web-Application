import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchSystemOverview } from '../services/api';
import { ApiClientError, authApi } from '../services/authApi';
import type { AuthUserSummary, SystemRole } from '../types/auth';

interface AuthContextValue {
  user: AuthUserSummary | null;
  loading: boolean;
  databaseStatus: string;
  smtpConfigured: boolean;
  sessionErrorCode: string | null;
  setUser: React.Dispatch<React.SetStateAction<AuthUserSummary | null>>;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  hasRole: (role: SystemRole) => boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [databaseStatus, setDatabaseStatus] = useState<string>('checking');
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(false);
  const [sessionErrorCode, setSessionErrorCode] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const overview = await fetchSystemOverview().catch(() => null);
      if (overview?.data?.platform) {
        setDatabaseStatus(overview.data.platform.databaseStatus);
        setSmtpConfigured(Boolean(overview.data.platform.smtpConfigured));
      }

      const meData = await authApi.me();
      setUser(meData.user);
      setSessionErrorCode(null);
      setDatabaseStatus('ready');
    } catch (err) {
      setUser(null);
      if (err instanceof ApiClientError) {
        setSessionErrorCode(err.code);
        if (err.code === 'DATABASE_NOT_CONFIGURED') {
          setDatabaseStatus('not_configured');
        } else if (err.code === 'INSTALLATION_REQUIRED') {
          setDatabaseStatus('not_installed');
        } else if (err.code === 'PENDING_MIGRATIONS') {
          setDatabaseStatus('pending_migrations');
        } else if (err.code === 'DATABASE_UNREACHABLE') {
          setDatabaseStatus('unreachable');
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      authApi.clearCsrfCache();
      setUser(null);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await authApi.logoutAll();
    } finally {
      authApi.clearCsrfCache();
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
    <AuthContext.Provider
      value={{
        user,
        loading,
        databaseStatus,
        smtpConfigured,
        sessionErrorCode,
        setUser,
        refreshAuth,
        logout,
        logoutAll,
        hasRole,
        hasPermission,
        hasAnyPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthBridgeProvider({
  value,
  children,
}: {
  value: AuthContextValue;
  children: React.ReactNode;
}) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

import React, { Suspense, lazy, useMemo } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthBridgeProvider } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { SeoHead } from '../../components/SeoHead';
import { resolveAdminUrl } from '../shared/adminPath';
import { AdminAuthProvider, useAdminAuth } from './AdminAuthContext';
import { AdminLoginPage } from './AdminLoginPage';

const AdminPortalFoundationPage = lazy(() =>
  import('../../pages/PortalFoundationPage').then((m) => ({
    default: m.AdminPortalFoundationPage,
  })),
);

function AdminLoadingFallback() {
  const { language } = useLanguage();
  return (
    <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm text-slate-600">
        {language === 'en'
          ? 'Loading administration workspace...'
          : 'প্রশাসন প্যানেল লোড হচ্ছে...'}
      </div>
    </div>
  );
}

/**
 * Bridges the isolated AdminAuthContext (`cl_admin_sid`) into the existing AuthContext
 * hook interface exclusively within the Admin application shell so all ERP views
 * run on the isolated admin session without touching customer `/api/v1/auth/me`.
 */
function AdminAuthContextBridge({ children }: { children: React.ReactNode }) {
  const adminAuth = useAdminAuth();

  const bridgedValue = useMemo(
    () => ({
      user: adminAuth.user,
      loading: adminAuth.loading,
      databaseStatus: 'ready',
      smtpConfigured: true,
      sessionErrorCode: adminAuth.sessionErrorCode,
      setUser: () => undefined,
      refreshAuth: adminAuth.refreshAuth,
      logout: adminAuth.logout,
      logoutAll: adminAuth.logoutAll,
      hasRole: adminAuth.hasRole,
      hasPermission: adminAuth.hasPermission,
      hasAnyPermission: adminAuth.hasAnyPermission,
    }),
    [adminAuth],
  );

  return <AuthBridgeProvider value={bridgedValue}>{children}</AuthBridgeProvider>;
}

function AdminProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAdminAuth();
  const location = useLocation();
  const loginUrl = resolveAdminUrl('/login');

  if (loading) {
    return <AdminLoadingFallback />;
  }

  if (!user) {
    return <Navigate to={loginUrl} state={{ from: location.pathname }} replace />;
  }

  if (user.status === 'suspended') {
    return <Navigate to="/account-suspended" replace />;
  }

  if (user.roles.every((r) => r === 'customer')) {
    return <Navigate to={loginUrl} replace />;
  }

  return <>{children}</>;
}

/**
 * Isolated Administration Application Shell.
 * Runs its own ErrorBoundary, AdminAuthProvider (cl_admin_sid cookie),
 * loading fallback, login route, and lazy-loaded ERP portal tree.
 */
export function AdminApp() {
  return (
    <ErrorBoundary>
      <AdminAuthProvider>
        <SeoHead
          title="Administration Workspace"
          description="Restricted ColorLab Printers administration workspace."
          noIndex
        />
        <Routes>
          <Route path="login" element={<AdminLoginPage />} />
          <Route
            path="*"
            element={
              <AdminProtectedRoute>
                <AdminAuthContextBridge>
                  <Suspense fallback={<AdminLoadingFallback />}>
                    <AdminPortalFoundationPage />
                  </Suspense>
                </AdminAuthContextBridge>
              </AdminProtectedRoute>
            }
          />
        </Routes>
      </AdminAuthProvider>
    </ErrorBoundary>
  );
}

export default AdminApp;

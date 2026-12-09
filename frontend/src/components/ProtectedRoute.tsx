import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { useLanguage } from '../app/LanguageContext';
import type { SystemRole } from '../types/auth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: SystemRole[];
  excludeRoles?: SystemRole[];
  requiredAnyPermissions?: string[];
}

export function ProtectedRoute({
  children,
  allowedRoles,
  excludeRoles,
  requiredAnyPermissions,
}: ProtectedRouteProps) {
  const { user, loading, sessionErrorCode, hasAnyPermission } = useAuth();
  const { language } = useLanguage();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm text-slate-600">
          {language === 'en' ? 'Verifying session...' : 'সেশন যাচাই করা হচ্ছে...'}
        </div>
      </div>
    );
  }

  if (!user) {
    if (sessionErrorCode === 'SESSION_EXPIRED' || sessionErrorCode === 'SESSION_REVOKED') {
      return <Navigate to="/session-expired" state={{ from: location.pathname }} replace />;
    }
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user.status === 'suspended') {
    return <Navigate to="/account-suspended" replace />;
  }

  if (excludeRoles && user.roles.every((role) => excludeRoles.includes(role))) {
    return <Navigate to="/access-denied" replace />;
  }

  if (allowedRoles && !user.roles.some((role) => allowedRoles.includes(role))) {
    return <Navigate to="/access-denied" replace />;
  }

  if (
    requiredAnyPermissions &&
    requiredAnyPermissions.length > 0 &&
    !hasAnyPermission(...requiredAnyPermissions)
  ) {
    return <Navigate to="/access-denied" replace />;
  }

  return <>{children}</>;
}

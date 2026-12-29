import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { ProtectedRoute } from '../../components/ProtectedRoute';
import { SeoHead } from '../../components/SeoHead';

const CustomerPortalFoundationPage = lazy(() =>
  import('../../pages/PortalFoundationPage').then((m) => ({
    default: m.CustomerPortalFoundationPage,
  })),
);

function CustomerLoadingFallback() {
  const { language } = useLanguage();
  return (
    <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm text-slate-600">
        {language === 'en' ? 'Loading customer account...' : 'কাস্টমার অ্যাকাউন্ট লোড হচ্ছে...'}
      </div>
    </div>
  );
}

/**
 * Isolated Customer Portal Application Shell mounted at `/my-account`.
 * Strictly separated from the administration panel with zero admin navigation links.
 */
export function CustomerPortalApp() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SeoHead
          title="My Account"
          description="ColorLab Printers customer account, orders, quotations, and artwork approvals."
          noIndex
        />
        <Routes>
          <Route
            path="*"
            element={
              <ProtectedRoute>
                <Suspense fallback={<CustomerLoadingFallback />}>
                  <CustomerPortalFoundationPage />
                </Suspense>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default CustomerPortalApp;

import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LanguageProvider, useLanguage } from './app/LanguageContext';
import { PublicSettingsProvider } from './app/PublicSettingsContext';
import { getAdminBasePath } from './applications/shared/adminPath';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InstallWizardPage } from './pages/install/InstallWizardPage';

const StorefrontApp = lazy(() =>
  import('./applications/storefront/StorefrontApp').then((m) => ({
    default: m.StorefrontApp,
  })),
);
const CustomerPortalApp = lazy(() =>
  import('./applications/customer/CustomerPortalApp').then((m) => ({
    default: m.CustomerPortalApp,
  })),
);
const AdminApp = lazy(() =>
  import('./applications/admin/AdminApp').then((m) => ({
    default: m.AdminApp,
  })),
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [pathname]);
  return null;
}

function LocaleRouteSync() {
  const { pathname } = useLocation();
  const { language, setLanguage } = useLanguage();
  useEffect(() => {
    if (pathname === '/bn' || pathname.startsWith('/bn/')) {
      if (language !== 'bn') setLanguage('bn');
    } else if (pathname === '/en' || pathname.startsWith('/en/')) {
      if (language !== 'en') setLanguage('en');
    }
  }, [pathname, language, setLanguage]);
  return null;
}

function ShellLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
      <div className="text-sm text-slate-600">Loading ColorLab Printers...</div>
    </div>
  );
}

/**
 * Root Application Dispatcher.
 * Separates the platform into independent lazy-loaded application shells:
 *  - Public Storefront (`/`, `/bn/*`, `/en/*`)
 *  - Customer Portal (`/my-account/*`, with legacy `/customer` redirect)
 *  - Administration Application (`${ADMIN_BASE_PATH}/*`, default `/clp-admin`)
 *  - Installation Wizard (`/install`)
 */
export function AppRoutes() {
  const adminBasePath = getAdminBasePath();

  return (
    <>
      <ScrollToTop />
      <LocaleRouteSync />
      <Suspense fallback={<ShellLoadingFallback />}>
        <Routes>
          <Route path="/install" element={<InstallWizardPage />} />
          <Route path="/my-account/*" element={<CustomerPortalApp />} />
          <Route path="/customer" element={<Navigate to="/my-account" replace />} />
          <Route path={`${adminBasePath}/*`} element={<AdminApp />} />
          <Route path="/bn/*" element={<StorefrontApp />} />
          <Route path="/en/*" element={<StorefrontApp />} />
          <Route path="*" element={<StorefrontApp />} />
        </Routes>
      </Suspense>
    </>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <PublicSettingsProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </PublicSettingsProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}

export default App;

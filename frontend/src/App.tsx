import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './app/AuthContext';
import { CartProvider } from './app/CartContext';
import { LanguageProvider, useLanguage } from './app/LanguageContext';
import { PublicSettingsProvider } from './app/PublicSettingsContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { SkeletonBox } from './components/ui/Primitives';
import { PublicLayout } from './layouts/PublicLayout';
import { HomePage } from './pages/HomePage';
import {
  AdminPortalFoundationPage,
  CustomerPortalFoundationPage,
} from './pages/PortalFoundationPage';
import { InstallWizardPage } from './pages/install/InstallWizardPage';
import {
  AccountStatusPage,
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResendVerificationPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/auth/AuthPages';

const ProductsCataloguePage = lazy(() =>
  import('./pages/public/ProductsCataloguePage').then((m) => ({
    default: m.ProductsCataloguePage,
  })),
);
const CategoriesPage = lazy(() =>
  import('./pages/public/CategoriesPage').then((m) => ({
    default: m.CategoriesPage,
  })),
);
const CategoryDetailsPage = lazy(() =>
  import('./pages/public/CategoryDetailsPage').then((m) => ({
    default: m.CategoryDetailsPage,
  })),
);
const ProductDetailsPage = lazy(() =>
  import('./pages/public/ProductDetailsPage').then((m) => ({
    default: m.ProductDetailsPage,
  })),
);
const ServicesPage = lazy(() =>
  import('./pages/public/ServicesPage').then((m) => ({
    default: m.ServicesPage,
  })),
);
const RequestQuotePage = lazy(() =>
  import('./pages/public/RequestQuotePage').then((m) => ({
    default: m.RequestQuotePage,
  })),
);
const CartPage = lazy(() =>
  import('./pages/public/CartPage').then((m) => ({
    default: m.CartPage,
  })),
);
const CheckoutPage = lazy(() =>
  import('./pages/public/CheckoutPage').then((m) => ({
    default: m.CheckoutPage,
  })),
);
const AboutPage = lazy(() =>
  import('./pages/public/AboutContactFaqPages').then((m) => ({
    default: m.AboutPage,
  })),
);
const ContactPage = lazy(() =>
  import('./pages/public/AboutContactFaqPages').then((m) => ({
    default: m.ContactPage,
  })),
);
const FaqPage = lazy(() =>
  import('./pages/public/AboutContactFaqPages').then((m) => ({
    default: m.FaqPage,
  })),
);
const HelpSupportPage = lazy(() =>
  import('./pages/public/AboutContactFaqPages').then((m) => ({
    default: m.HelpSupportPage,
  })),
);
const PolicyPage = lazy(() =>
  import('./pages/public/PolicyPages').then((m) => ({
    default: m.PolicyPage,
  })),
);
const TrackOrderPage = lazy(() =>
  import('./pages/public/TrackOrderPage').then((m) => ({
    default: m.TrackOrderPage,
  })),
);
const NotFoundPage = lazy(() =>
  import('./pages/public/PolicyPages').then((m) => ({
    default: m.NotFoundPage,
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

function PageLoadingFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <SkeletonBox className="h-10 w-64" />
      <SkeletonBox className="h-64 w-full" />
    </div>
  );
}

function PublicRouteTree() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/products" element={<ProductsCataloguePage />} />
      <Route path="/products/:slug" element={<ProductDetailsPage />} />
      <Route path="/categories" element={<CategoriesPage />} />
      <Route path="/categories/:slug" element={<CategoryDetailsPage />} />
      <Route path="/services" element={<ServicesPage mode="services" />} />
      <Route path="/custom-printing" element={<ServicesPage mode="custom-printing" />} />
      <Route path="/how-it-works" element={<ServicesPage mode="how-it-works" />} />
      <Route path="/request-quote" element={<RequestQuotePage />} />
      <Route path="/cart" element={<CartPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/faq" element={<FaqPage />} />
      <Route path="/help" element={<HelpSupportPage />} />
      <Route path="/track-order" element={<TrackOrderPage />} />
      <Route path="/delivery-information" element={<PolicyPage kind="delivery" />} />
      <Route path="/cancellation-refund-policy" element={<PolicyPage kind="refund" />} />
      <Route path="/artwork-guidelines" element={<PolicyPage kind="artwork" />} />
      <Route path="/privacy" element={<PolicyPage kind="privacy" />} />
      <Route path="/terms" element={<PolicyPage kind="terms" />} />

      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/resend-verification" element={<ResendVerificationPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/account-suspended" element={<AccountStatusPage kind="suspended" />} />
      <Route path="/access-denied" element={<AccountStatusPage kind="access-denied" />} />
      <Route path="/session-expired" element={<AccountStatusPage kind="session-expired" />} />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <LocaleRouteSync />
      <Routes>
        <Route path="/install" element={<InstallWizardPage />} />
        <Route
          path="/customer"
          element={
            <ProtectedRoute>
              <CustomerPortalFoundationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute excludeRoles={['customer']}>
              <AdminPortalFoundationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute excludeRoles={['customer']}>
              <AdminPortalFoundationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/bn/*"
          element={
            <PublicLayout>
              <Suspense fallback={<PageLoadingFallback />}>
                <PublicRouteTree />
              </Suspense>
            </PublicLayout>
          }
        />
        <Route
          path="/en/*"
          element={
            <PublicLayout>
              <Suspense fallback={<PageLoadingFallback />}>
                <PublicRouteTree />
              </Suspense>
            </PublicLayout>
          }
        />
        <Route
          path="*"
          element={
            <PublicLayout>
              <Suspense fallback={<PageLoadingFallback />}>
                <PublicRouteTree />
              </Suspense>
            </PublicLayout>
          }
        />
      </Routes>
    </>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <PublicSettingsProvider>
          <AuthProvider>
            <CartProvider>
              <BrowserRouter>
                <AppRoutes />
              </BrowserRouter>
            </CartProvider>
          </AuthProvider>
        </PublicSettingsProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}

export default App;

import React, { Component, Suspense, lazy, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Database, Loader2, Lock, ScrollText } from 'lucide-react';
import { useLanguage } from '../app/LanguageContext';
import { getAdminBasePath, resolveAdminUrl } from '../applications/shared/adminPath';
import { CustomerLayout, type CustomerSectionKey } from '../layouts/CustomerLayout';
import { AdminLayout, type AdminSectionKey } from '../layouts/AdminLayout';

// Module-level lazy imports for real Phase 18 frontend code splitting
const AccountSecurityPanel = lazy(() =>
  import('./AccountSecurityPanel').then((m) => ({ default: m.AccountSecurityPanel })),
);
const ArtworkManagementView = lazy(() =>
  import('./admin/ArtworkManagementView').then((m) => ({ default: m.ArtworkManagementView })),
);
const AuditLogViewerView = lazy(() =>
  import('./admin/AuditLogViewerView').then((m) => ({ default: m.AuditLogViewerView })),
);
const CategoryManagementView = lazy(() =>
  import('./admin/CategoryManagementView').then((m) => ({ default: m.CategoryManagementView })),
);
const CouponManagementView = lazy(() =>
  import('./admin/CouponManagementView').then((m) => ({ default: m.CouponManagementView })),
);
const CrmWorkspaceView = lazy(() =>
  import('./admin/CrmWorkspaceView').then((m) => ({ default: m.CrmWorkspaceView })),
);
const CustomerGroupsView = lazy(() =>
  import('./admin/CustomerGroupsView').then((m) => ({ default: m.CustomerGroupsView })),
);
const CustomerProfileView = lazy(() =>
  import('./admin/CustomerProfileView').then((m) => ({ default: m.CustomerProfileView })),
);
const CustomersDirectoryView = lazy(() =>
  import('./admin/CustomersDirectoryView').then((m) => ({ default: m.CustomersDirectoryView })),
);
const ErpDashboardView = lazy(() =>
  import('./admin/ErpDashboardView').then((m) => ({ default: m.ErpDashboardView })),
);
const InventoryManagementView = lazy(() =>
  import('./admin/InventoryManagementView').then((m) => ({ default: m.InventoryManagementView })),
);
const ModuleManagerView = lazy(() =>
  import('./admin/modules/ModuleManagerView').then((m) => ({ default: m.ModuleManagerView })),
);
const AppearanceManagerView = lazy(() =>
  import('./admin/themes/AppearanceManagerView').then((m) => ({ default: m.AppearanceManagerView })),
);
const UpdatesManagerView = lazy(() =>
  import('./admin/updates/UpdatesManagerView').then((m) => ({ default: m.UpdatesManagerView })),
);
const NotificationCenterView = lazy(() =>
  import('./admin/NotificationCenterView').then((m) => ({ default: m.NotificationCenterView })),
);
const OperationalReportsView = lazy(() =>
  import('./admin/OperationalReportsView').then((m) => ({ default: m.OperationalReportsView })),
);
const OrderManagementView = lazy(() =>
  import('./admin/OrderManagementView').then((m) => ({ default: m.OrderManagementView })),
);
const PricingManagementView = lazy(() =>
  import('./admin/PricingManagementView').then((m) => ({ default: m.PricingManagementView })),
);
const ProductManagementView = lazy(() =>
  import('./admin/ProductManagementView').then((m) => ({ default: m.ProductManagementView })),
);
const ProductionManagementView = lazy(() =>
  import('./admin/ProductionManagementView').then((m) => ({ default: m.ProductionManagementView })),
);
const PurchaseManagementView = lazy(() =>
  import('./admin/PurchaseManagementView').then((m) => ({ default: m.PurchaseManagementView })),
);
const QuotationManagementView = lazy(() =>
  import('./admin/QuotationManagementView').then((m) => ({ default: m.QuotationManagementView })),
);
const RoleMatrixView = lazy(() =>
  import('./admin/RoleMatrixView').then((m) => ({ default: m.RoleMatrixView })),
);
const SeoManagerView = lazy(() =>
  import('./admin/SeoManagerView').then((m) => ({ default: m.SeoManagerView })),
);
const SupplierManagementView = lazy(() =>
  import('./admin/SupplierManagementView').then((m) => ({ default: m.SupplierManagementView })),
);
const SystemSettingsView = lazy(() =>
  import('./admin/SystemSettingsView').then((m) => ({ default: m.SystemSettingsView })),
);
const UserManagementView = lazy(() =>
  import('./admin/UserManagementView').then((m) => ({ default: m.UserManagementView })),
);
const AccountingManagementView = lazy(() =>
  import('./admin/accounting/AccountingManagementView').then((m) => ({
    default: m.AccountingManagementView,
  })),
);
const DeliveryManagementView = lazy(() =>
  import('./admin/delivery/DeliveryManagementView').then((m) => ({
    default: m.DeliveryManagementView,
  })),
);
const DeliveryStaffWorkspaceView = lazy(() =>
  import('./admin/delivery/DeliveryStaffWorkspaceView').then((m) => ({
    default: m.DeliveryStaffWorkspaceView,
  })),
);
const WarehouseManagementView = lazy(() =>
  import('./admin/WarehouseManagementView').then((m) => ({ default: m.WarehouseManagementView })),
);
const CustomerAddressesView = lazy(() =>
  import('./customer/CustomerAddressesView').then((m) => ({ default: m.CustomerAddressesView })),
);
const CustomerArtworkView = lazy(() =>
  import('./customer/CustomerArtworkView').then((m) => ({ default: m.CustomerArtworkView })),
);
const CustomerDeliveriesView = lazy(() =>
  import('./customer/CustomerDeliveriesView').then((m) => ({ default: m.CustomerDeliveriesView })),
);
const CustomerInvoicesView = lazy(() =>
  import('./customer/CustomerInvoicesView').then((m) => ({ default: m.CustomerInvoicesView })),
);
const CustomerOrdersView = lazy(() =>
  import('./customer/CustomerOrdersView').then((m) => ({ default: m.CustomerOrdersView })),
);
const CustomerOverviewView = lazy(() =>
  import('./customer/CustomerOverviewView').then((m) => ({ default: m.CustomerOverviewView })),
);
const CustomerPaymentsView = lazy(() =>
  import('./customer/CustomerPaymentsView').then((m) => ({ default: m.CustomerPaymentsView })),
);
const CustomerQuotationsView = lazy(() =>
  import('./customer/CustomerQuotationsView').then((m) => ({ default: m.CustomerQuotationsView })),
);

function ModuleChunkFallback() {
  return (
    <div className="flex items-center justify-center py-20 text-slate-500 gap-2 text-sm">
      <Loader2 className="w-4 h-4 animate-spin text-[#F28C28]" />
      <span>Loading module...</span>
    </div>
  );
}

class ModuleErrorBoundary extends Component<
  { moduleKey: string; children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { moduleKey: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Module failed to render.' };
  }

  componentDidUpdate(prevProps: { moduleKey: string }) {
    if (prevProps.moduleKey !== this.props.moduleKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-xl bg-white border border-red-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-red-700 font-semibold">
            <AlertTriangle className="w-5 h-5" />
            <span>Module Rendering Error</span>
          </div>
          <p className="text-sm text-slate-600">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-3.5 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-medium cursor-pointer"
          >
            Retry Module
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const CUSTOMER_PHASE_MAP: Record<CustomerSectionKey, { titleEn: string; titleBn: string; phase: string }> = {
  overview: { titleEn: 'Customer Dashboard Overview', titleBn: 'কাস্টমার ড্যাশবোর্ড', phase: 'Phase 09' },
  orders: { titleEn: 'Order Placement & Timeline Tracking', titleBn: 'অর্ডার ও ট্র্যাকিং', phase: 'Phase 07' },
  deliveries: { titleEn: 'My Deliveries & Tracking', titleBn: 'আমার ডেলিভারি', phase: 'Phase 13' },
  quotations: { titleEn: 'Custom Quotations', titleBn: 'কাস্টম কোটেশন', phase: 'Phase 07' },
  artwork: { titleEn: 'Artwork Upload & Proof Approval', titleBn: 'আর্টওয়ার্ক আপলোড ও অনুমোদন', phase: 'Phase 08' },
  payments: { titleEn: 'Payment History & Receipts', titleBn: 'পেমেন্ট ইতিহাস', phase: 'Phase 12' },
  invoices: { titleEn: 'Bilingual PDF Invoices', titleBn: 'পিডিএফ ইনভয়েস', phase: 'Phase 12' },
  addresses: { titleEn: 'Saved Delivery Addresses', titleBn: 'সংরক্ষিত ঠিকানা', phase: 'Phase 07' },
  settings: { titleEn: 'Profile & Password Settings', titleBn: 'প্রোফাইল ও পাসওয়ার্ড', phase: 'Phase 03' },
};

const ADMIN_PHASE_MAP: Record<AdminSectionKey, { titleEn: string; titleBn: string; phase: string }> = {
  dashboard: { titleEn: 'Live MySQL Business KPIs', titleBn: 'লাইভ বিজনেস পরিসংখ্যান', phase: 'Phase 09' },
  notifications: { titleEn: 'Notifications Management & Templates', titleBn: 'নোটিফিকেশন ও টেমপ্লেট ব্যবস্থাপনা', phase: 'Phase 14' },
  orders: { titleEn: 'Orders Management', titleBn: 'অর্ডার ব্যবস্থাপনা', phase: 'Phase 07' },
  quotations: { titleEn: 'Custom Quotations', titleBn: 'কাস্টম কোটেশন', phase: 'Phase 07' },
  coupons: { titleEn: 'Coupons & Promo Codes', titleBn: 'কুপন ও অফার', phase: 'Phase 07' },
  customers: { titleEn: 'Customer Directory & CRM 360°', titleBn: 'কাস্টমার তালিকা ও প্রোফাইল', phase: 'Phase 09' },
  customer_groups: { titleEn: 'Customer Groups & Tiers', titleBn: 'কাস্টমার গ্রুপ ও শ্রেণীবিভাগ', phase: 'Phase 09' },
  crm: { titleEn: 'CRM Inquiries, Follow-ups & Issues', titleBn: 'সিআরএম অনুসন্ধান ও ফলো-আপ', phase: 'Phase 09' },
  categories: { titleEn: 'Editable Category Management', titleBn: 'ক্যাটাগরি ব্যবস্থাপনা', phase: 'Phase 05' },
  products: { titleEn: 'Bilingual Product Specifications', titleBn: 'পণ্য ও স্পেসিফিকেশন', phase: 'Phase 05' },
  pricing: { titleEn: 'Database-Driven Pricing Rules', titleBn: 'ডায়নামিক প্রাইসিং নিয়ম', phase: 'Phase 06' },
  artwork: { titleEn: 'Designer Review & Revisions', titleBn: 'ডিজাইনার রিভিউ ও রিভিশন', phase: 'Phase 08' },
  production: { titleEn: 'Job Cards, 10 Stages & Wastage', titleBn: 'জব কার্ড ও প্রোডাকশন', phase: 'Phase 10' },
  inventory: { titleEn: 'Inventory, Stock Ledger & Barcodes', titleBn: 'ইনভেন্টরি ও স্টক লেজার', phase: 'Phase 11' },
  warehouses: { titleEn: 'Warehouses, Bins & Staff Scoping', titleBn: 'ওয়্যারহাউস ও বিন ব্যবস্থাপনা', phase: 'Phase 11' },
  suppliers: { titleEn: 'Supplier Directory & Scorecards', titleBn: 'সাপ্লায়ার ব্যবস্থাপনা', phase: 'Phase 11' },
  purchases: { titleEn: 'Purchase Orders, GRN & 3-Way Match', titleBn: 'ক্রয় ও জিআরএন ব্যবস্থাপনা', phase: 'Phase 11' },
  accounting: { titleEn: 'Double-Entry Accounting & Payments', titleBn: 'ডাবল-এন্ট্রি অ্যাকাউন্টিং', phase: 'Phase 12' },
  delivery: { titleEn: 'Delivery Zones & Shipments', titleBn: 'ডেলিভারি ব্যবস্থাপনা', phase: 'Phase 13' },
  delivery_my_work: { titleEn: 'My Assigned Deliveries', titleBn: 'আমার ডেলিভারি কাজ', phase: 'Phase 13' },
  staff: { titleEn: 'Users & Staff Management', titleBn: 'ব্যবহারকারী ও স্টাফ', phase: 'Phase 03' },
  roles: { titleEn: '11-Role RBAC Permissions', titleBn: '১১টি রোল পারমিশন', phase: 'Phase 03' },
  reports: { titleEn: 'Centralized Reports & Exports', titleBn: 'সেন্ট্রালাইজড রিপোর্ট ও এক্সপোর্ট', phase: 'Phase 14' },
  audit_logs: { titleEn: 'Unified Security & Activity Audit Logs', titleBn: 'নিরাপত্তা ও অডিট লগ', phase: 'Phase 09' },
  seo: { titleEn: 'SEO Manager & Technical SEO', titleBn: 'এসইও ম্যানেজার ও টেকনিক্যাল এসইও', phase: 'Phase 16.1' },
  modules: { titleEn: 'Module Manager', titleBn: 'মডিউল ম্যানেজার', phase: 'Phase 18' },
  appearance: { titleEn: 'Appearance & Themes', titleBn: 'অ্যাপিয়ারেন্স ও থিম', phase: 'Phase 19' },
  updates: { titleEn: 'Central Update Center', titleBn: 'কেন্দ্রীয় আপডেট সেন্টার', phase: 'Phase 20' },
  settings: { titleEn: 'System Settings & Configuration', titleBn: 'সিস্টেম সেটিংস', phase: 'Phase 14' },
  profile: { titleEn: 'My Profile & Active Sessions', titleBn: 'প্রোফাইল ও সক্রিয় সেশন', phase: 'Phase 03' },
};

function resolveCustomerSectionFromSearch(search: string): CustomerSectionKey {
  const params = new URLSearchParams(search);
  const tab = params.get('tab') as CustomerSectionKey | null;
  return tab && tab in CUSTOMER_PHASE_MAP ? tab : 'overview';
}

export function CustomerPortalFoundationPage() {
  const { language } = useLanguage();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [section, setSection] = useState<CustomerSectionKey>(() =>
    resolveCustomerSectionFromSearch(search),
  );

  useEffect(() => {
    setSection(resolveCustomerSectionFromSearch(search));
  }, [search]);

  const handleSelectSection = (nextSection: CustomerSectionKey) => {
    setSection(nextSection);
    navigate(nextSection === 'overview' ? '/my-account' : `/my-account?tab=${nextSection}`);
  };

  const meta = CUSTOMER_PHASE_MAP[section];

  return (
    <CustomerLayout activeSection={section} onSelectSection={handleSelectSection}>
      <ModuleErrorBoundary moduleKey={`customer:${section}`}>
        <Suspense fallback={<ModuleChunkFallback />}>
          {section === 'overview' ? (
            <CustomerOverviewView />
          ) : section === 'orders' ? (
            <CustomerOrdersView />
          ) : section === 'deliveries' ? (
            <CustomerDeliveriesView />
          ) : section === 'quotations' ? (
            <CustomerQuotationsView />
          ) : section === 'artwork' ? (
            <CustomerArtworkView />
          ) : section === 'payments' ? (
            <CustomerPaymentsView />
          ) : section === 'invoices' ? (
            <CustomerInvoicesView />
          ) : section === 'addresses' ? (
            <CustomerAddressesView />
          ) : section === 'settings' ? (
            <AccountSecurityPanel />
          ) : (
            <div className="max-w-2xl bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-3 text-[#142B4A]">
                <Lock className="w-5 h-5 text-[#F28C28]" />
                <h2 className="text-xl font-bold">
                  {language === 'en' ? meta.titleEn : meta.titleBn}
                </h2>
              </div>
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectSection('overview')}
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer"
                >
                  {language === 'en' ? 'Back to Overview' : 'ড্যাশবোর্ডে ফিরুন'}
                </button>
                <Link
                  to="/"
                  className="inline-flex items-center px-4 py-2 rounded-lg border border-slate-300 text-[#142B4A] text-sm font-medium"
                >
                  {language === 'en' ? 'Back to Storefront' : 'হোম পেজে ফিরে যান'}
                </Link>
              </div>
            </div>
          )}
        </Suspense>
      </ModuleErrorBoundary>
    </CustomerLayout>
  );
}

const ADMIN_SLUG_MAP: Record<string, AdminSectionKey> = {
  '': 'dashboard',
  dashboard: 'dashboard',
  notifications: 'notifications',
  orders: 'orders',
  quotations: 'quotations',
  coupons: 'coupons',
  customers: 'customers',
  'customer-groups': 'customer_groups',
  crm: 'crm',
  categories: 'categories',
  products: 'products',
  pricing: 'pricing',
  artwork: 'artwork',
  production: 'production',
  inventory: 'inventory',
  warehouses: 'warehouses',
  suppliers: 'suppliers',
  purchases: 'purchases',
  accounting: 'accounting',
  delivery: 'delivery',
  staff: 'staff',
  roles: 'roles',
  reports: 'reports',
  'audit-logs': 'audit_logs',
  seo: 'seo',
  modules: 'modules',
  appearance: 'appearance',
  updates: 'updates',
  settings: 'settings',
  profile: 'profile',
};

function stripAdminPrefix(pathname: string): string {
  const base = getAdminBasePath();
  if (pathname === base) return '';
  if (pathname.startsWith(`${base}/`)) return pathname.slice(base.length + 1);
  return pathname.replace(/^\/+/, '');
}

function resolveAdminSectionFromPath(pathname: string): AdminSectionKey {
  const clean = stripAdminPrefix(pathname);
  if (/^delivery\/my-work(\/|$)/.test(clean)) return 'delivery_my_work';
  const slug = clean.split('/')[0] || '';
  return ADMIN_SLUG_MAP[slug] || 'dashboard';
}

function isCustomerProfileRoute(pathname: string): boolean {
  const clean = stripAdminPrefix(pathname);
  return /^customers\/\d+(\/|$)/.test(clean);
}

export function AdminPortalFoundationPage() {
  const { language } = useLanguage();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [section, setSection] = useState<AdminSectionKey>(() =>
    resolveAdminSectionFromPath(pathname),
  );

  useEffect(() => {
    setSection(resolveAdminSectionFromPath(pathname));
  }, [pathname]);

  const showCustomerProfile = isCustomerProfileRoute(pathname);
  const meta = ADMIN_PHASE_MAP[section];

  return (
    <AdminLayout activeSection={section} onSelectSection={setSection}>
      <ModuleErrorBoundary moduleKey={showCustomerProfile ? 'customer_profile' : `admin:${section}`}>
        <Suspense fallback={<ModuleChunkFallback />}>
          {showCustomerProfile ? (
            <CustomerProfileView />
          ) : section === 'dashboard' ? (
            <ErpDashboardView />
          ) : section === 'notifications' ? (
            <NotificationCenterView />
          ) : section === 'reports' ? (
            <OperationalReportsView />
          ) : section === 'customers' ? (
            <CustomersDirectoryView />
          ) : section === 'customer_groups' ? (
            <CustomerGroupsView />
          ) : section === 'crm' ? (
            <CrmWorkspaceView />
          ) : section === 'orders' ? (
            <OrderManagementView />
          ) : section === 'quotations' ? (
            <QuotationManagementView />
          ) : section === 'coupons' ? (
            <CouponManagementView />
          ) : section === 'categories' ? (
            <CategoryManagementView />
          ) : section === 'products' ? (
            <ProductManagementView />
          ) : section === 'pricing' ? (
            <PricingManagementView />
          ) : section === 'artwork' ? (
            <ArtworkManagementView />
          ) : section === 'production' ? (
            <ProductionManagementView />
          ) : section === 'inventory' ? (
            <InventoryManagementView />
          ) : section === 'warehouses' ? (
            <WarehouseManagementView />
          ) : section === 'suppliers' ? (
            <SupplierManagementView />
          ) : section === 'purchases' ? (
            <PurchaseManagementView />
          ) : section === 'accounting' ? (
            <AccountingManagementView />
          ) : section === 'delivery' ? (
            <DeliveryManagementView />
          ) : section === 'delivery_my_work' ? (
            <DeliveryStaffWorkspaceView />
          ) : section === 'staff' ? (
            <UserManagementView />
          ) : section === 'roles' ? (
            <RoleMatrixView />
          ) : section === 'audit_logs' ? (
            <AuditLogViewerView />
          ) : section === 'seo' ? (
            <SeoManagerView />
          ) : section === 'modules' ? (
            <ModuleManagerView />
          ) : section === 'appearance' ? (
            <AppearanceManagerView />
          ) : section === 'updates' ? (
            <UpdatesManagerView />
          ) : section === 'settings' ? (
            <SystemSettingsView />
          ) : section === 'profile' ? (
            <AccountSecurityPanel />
          ) : (
            <div className="max-w-2xl bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-3 text-[#142B4A]">
                <Database className="w-5 h-5 text-[#F28C28]" />
                <h2 className="text-xl font-bold">
                  {language === 'en' ? meta.titleEn : meta.titleBn}
                </h2>
              </div>
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => navigate(resolveAdminUrl())}
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer"
                >
                  {language === 'en' ? 'Open ERP Dashboard' : 'ড্যাশবোর্ড খুলুন'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(resolveAdminUrl('/audit-logs'))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-[#142B4A] text-sm font-medium cursor-pointer"
                >
                  <ScrollText className="w-4 h-4 text-[#F28C28]" />
                  <span>{language === 'en' ? 'Open Audit Logs' : 'অডিট লগ খুলুন'}</span>
                </button>
              </div>
            </div>
          )}
        </Suspense>
      </ModuleErrorBoundary>
    </AdminLayout>
  );
}

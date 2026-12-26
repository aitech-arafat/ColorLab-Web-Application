import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Database, Lock, ScrollText } from 'lucide-react';
import { useLanguage } from '../app/LanguageContext';
import { CustomerLayout, type CustomerSectionKey } from '../layouts/CustomerLayout';
import { AdminLayout, type AdminSectionKey } from '../layouts/AdminLayout';
import { AccountSecurityPanel } from './AccountSecurityPanel';
import { ArtworkManagementView } from './admin/ArtworkManagementView';
import { AuditLogViewerView } from './admin/AuditLogViewerView';
import { CategoryManagementView } from './admin/CategoryManagementView';
import { CouponManagementView } from './admin/CouponManagementView';
import { CrmWorkspaceView } from './admin/CrmWorkspaceView';
import { CustomerGroupsView } from './admin/CustomerGroupsView';
import { CustomerProfileView } from './admin/CustomerProfileView';
import { CustomersDirectoryView } from './admin/CustomersDirectoryView';
import { ErpDashboardView } from './admin/ErpDashboardView';
import { InventoryManagementView } from './admin/InventoryManagementView';
import { NotificationCenterView } from './admin/NotificationCenterView';
import { OperationalReportsView } from './admin/OperationalReportsView';
import { OrderManagementView } from './admin/OrderManagementView';
import { PricingManagementView } from './admin/PricingManagementView';
import { ProductManagementView } from './admin/ProductManagementView';
import { ProductionManagementView } from './admin/ProductionManagementView';
import { PurchaseManagementView } from './admin/PurchaseManagementView';
import { QuotationManagementView } from './admin/QuotationManagementView';
import { RoleMatrixView } from './admin/RoleMatrixView';
import { SeoManagerView } from './admin/SeoManagerView';
import { SupplierManagementView } from './admin/SupplierManagementView';
import { SystemSettingsView } from './admin/SystemSettingsView';
import { UserManagementView } from './admin/UserManagementView';
import { AccountingManagementView } from './admin/accounting/AccountingManagementView';
import { DeliveryManagementView } from './admin/delivery/DeliveryManagementView';
import { DeliveryStaffWorkspaceView } from './admin/delivery/DeliveryStaffWorkspaceView';
import { WarehouseManagementView } from './admin/WarehouseManagementView';
import { CustomerAddressesView } from './customer/CustomerAddressesView';
import { CustomerArtworkView } from './customer/CustomerArtworkView';
import { CustomerDeliveriesView } from './customer/CustomerDeliveriesView';
import { CustomerInvoicesView } from './customer/CustomerInvoicesView';
import { CustomerOrdersView } from './customer/CustomerOrdersView';
import { CustomerOverviewView } from './customer/CustomerOverviewView';
import { CustomerPaymentsView } from './customer/CustomerPaymentsView';
import { CustomerQuotationsView } from './customer/CustomerQuotationsView';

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
    navigate(nextSection === 'overview' ? '/customer' : `/customer?tab=${nextSection}`);
  };

  const meta = CUSTOMER_PHASE_MAP[section];

  return (
    <CustomerLayout activeSection={section} onSelectSection={handleSelectSection}>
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
          <p className="text-sm text-slate-600 leading-relaxed">
            {language === 'en'
              ? `This customer module activates in ${meta.phase} with double-entry ledger & PDF invoice generation backed exclusively by live MySQL tables.`
              : `এই কাস্টমার মডিউলটি ${meta.phase}-এ সক্রিয় হবে এবং সরাসরি MySQL ডাটাবেজ থেকে ডাবল-এন্ট্রি লেজার ও পিডিএফ ইনভয়েস প্রদর্শন করবে।`}
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleSelectSection('overview')}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer"
            >
              {language === 'en' ? 'Back to Overview' : 'ড্যাশবোর্ডে ফিরুন'}
            </button>
            <button
              type="button"
              onClick={() => handleSelectSection('orders')}
              className="px-4 py-2 rounded-lg border border-slate-300 text-[#142B4A] text-sm font-medium cursor-pointer"
            >
              {language === 'en' ? 'View My Orders' : 'আমার অর্ডার দেখুন'}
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
  settings: 'settings',
  profile: 'profile',
};

function resolveAdminSectionFromPath(pathname: string): AdminSectionKey {
  if (/^\/admin\/delivery\/my-work(\/|$)/.test(pathname)) return 'delivery_my_work';
  const clean = pathname.replace(/^\/admin\/?/, '');
  const slug = clean.split('/')[0] || '';
  return ADMIN_SLUG_MAP[slug] || 'dashboard';
}

function isCustomerProfileRoute(pathname: string): boolean {
  return /^\/admin\/customers\/\d+(\/|$)/.test(pathname);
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
          <p className="text-sm text-slate-600 leading-relaxed">
            {language === 'en'
              ? `This ERP module activates in ${meta.phase} with live MySQL tables and strict RBAC enforcement.`
              : `এই ইআরপি মডিউলটি ${meta.phase}-এ সক্রিয় হবে।`}
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer"
            >
              {language === 'en' ? 'Open ERP Dashboard' : 'ড্যাশবোর্ড খুলুন'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/audit-logs')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-[#142B4A] text-sm font-medium cursor-pointer"
            >
              <ScrollText className="w-4 h-4 text-[#F28C28]" />
              <span>{language === 'en' ? 'Open Audit Logs' : 'অডিট লগ খুলুন'}</span>
            </button>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

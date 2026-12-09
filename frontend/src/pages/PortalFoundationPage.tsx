import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, Lock } from 'lucide-react';
import { useLanguage } from '../app/LanguageContext';
import { CustomerLayout, type CustomerSectionKey } from '../layouts/CustomerLayout';
import { AdminLayout, type AdminSectionKey } from '../layouts/AdminLayout';
import { AccountSecurityPanel } from './AccountSecurityPanel';
import { UserManagementView } from './admin/UserManagementView';
import { RoleMatrixView } from './admin/RoleMatrixView';

const CUSTOMER_PHASE_MAP: Record<CustomerSectionKey, { titleEn: string; titleBn: string; phase: string }> = {
  overview: { titleEn: 'Customer Dashboard Overview', titleBn: 'কাস্টমার ড্যাশবোর্ড', phase: 'Phase 09' },
  orders: { titleEn: 'Order Placement & Timeline Tracking', titleBn: 'অর্ডার ও ট্র্যাকিং', phase: 'Phase 07' },
  artwork: { titleEn: 'Artwork Upload & Proof Approval', titleBn: 'আর্টওয়ার্ক আপলোড ও অনুমোদন', phase: 'Phase 08' },
  payments: { titleEn: 'Payment History & Receipts', titleBn: 'পেমেন্ট ইতিহাস', phase: 'Phase 12' },
  invoices: { titleEn: 'Bilingual PDF Invoices', titleBn: 'পিডিএফ ইনভয়েস', phase: 'Phase 12' },
  addresses: { titleEn: 'Saved Delivery Addresses', titleBn: 'সংরক্ষিত ঠিকানা', phase: 'Phase 09' },
  settings: { titleEn: 'Profile & Password Settings', titleBn: 'প্রোফাইল ও পাসওয়ার্ড', phase: 'Phase 03' },
};

const ADMIN_PHASE_MAP: Record<AdminSectionKey, { titleEn: string; titleBn: string; phase: string }> = {
  dashboard: { titleEn: 'Live MySQL Business KPIs', titleBn: 'লাইভ বিজনেস পরিসংখ্যান', phase: 'Phase 09' },
  orders: { titleEn: 'Order Workflow & Quotations', titleBn: 'অর্ডার ওয়ার্কফ্লো ও কোটেশন', phase: 'Phase 06–07' },
  customers: { titleEn: 'Customer Directory & Ledgers', titleBn: 'কাস্টমার তালিকা ও লেজার', phase: 'Phase 09' },
  categories: { titleEn: 'Editable Category Management', titleBn: 'ক্যাটাগরি ব্যবস্থাপনা', phase: 'Phase 05' },
  products: { titleEn: 'Bilingual Product Specifications', titleBn: 'পণ্য ও স্পেসিফিকেশন', phase: 'Phase 05' },
  pricing: { titleEn: 'Database-Driven Pricing Rules', titleBn: 'ডায়নামিক প্রাইসিং নিয়ম', phase: 'Phase 06' },
  artwork: { titleEn: 'Designer Review & Revisions', titleBn: 'ডিজাইনার রিভিউ ও রিভিশন', phase: 'Phase 08' },
  production: { titleEn: 'Job Cards, 10 Stages & Wastage', titleBn: 'জব কার্ড ও প্রোডাকশন', phase: 'Phase 10' },
  inventory: { titleEn: 'Inventory, Suppliers & Purchases', titleBn: 'ইনভেন্টরি ও সাপ্লায়ার', phase: 'Phase 11' },
  accounting: { titleEn: 'Double-Entry Accounting & Payments', titleBn: 'ডাবল-এন্ট্রি অ্যাকাউন্টিং', phase: 'Phase 12' },
  delivery: { titleEn: 'Delivery Zones & Shipments', titleBn: 'ডেলিভারি ব্যবস্থাপনা', phase: 'Phase 13' },
  staff: { titleEn: 'Users & Staff Management', titleBn: 'ব্যবহারকারী ও স্টাফ', phase: 'Phase 03' },
  roles: { titleEn: '11-Role RBAC Permissions', titleBn: '১১টি রোল পারমিশন', phase: 'Phase 03' },
  reports: { titleEn: 'PDF, Excel & CSV Reports', titleBn: 'রিপোর্ট ও এক্সপোর্ট', phase: 'Phase 14' },
  settings: { titleEn: 'System Settings & Audit Logs', titleBn: 'সিস্টেম সেটিংস ও অডিট লগ', phase: 'Phase 14' },
  profile: { titleEn: 'My Profile & Active Sessions', titleBn: 'প্রোফাইল ও সক্রিয় সেশন', phase: 'Phase 03' },
};

export function CustomerPortalFoundationPage() {
  const { language } = useLanguage();
  const [section, setSection] = useState<CustomerSectionKey>('settings');
  const meta = CUSTOMER_PHASE_MAP[section];

  return (
    <CustomerLayout activeSection={section} onSelectSection={setSection}>
      {section === 'settings' ? (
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
              ? `This customer module activates in ${meta.phase} and reads exclusively from live MySQL tables.`
              : `এই কাস্টমার মডিউলটি ${meta.phase}-এ সক্রিয় হবে এবং সরাসরি MySQL ডাটাবেজ থেকে তথ্য প্রদর্শন করবে।`}
          </p>
          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={() => setSection('settings')}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer"
            >
              {language === 'en' ? 'Open Profile & Security' : 'প্রোফাইল ও নিরাপত্তা খুলুন'}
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

export function AdminPortalFoundationPage() {
  const { language } = useLanguage();
  const [section, setSection] = useState<AdminSectionKey>('staff');
  const meta = ADMIN_PHASE_MAP[section];

  return (
    <AdminLayout activeSection={section} onSelectSection={setSection}>
      {section === 'staff' ? (
        <UserManagementView />
      ) : section === 'roles' ? (
        <RoleMatrixView />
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
              ? `This ERP module activates in ${meta.phase} with live MySQL queries and RBAC enforcement. User Management, 11-Role RBAC Matrix, and Profile Security are live now.`
              : `এই ইআরপি মডিউলটি ${meta.phase}-এ সক্রিয় হবে। ব্যবহারকারী ও ১১টি রোল ব্যবস্থাপনা এবং প্রোফাইল নিরাপত্তা বর্তমানে সক্রিয় রয়েছে।`}
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setSection('staff')}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-sm font-medium cursor-pointer"
            >
              {language === 'en' ? 'Manage Users & Staff' : 'ব্যবহারকারী ও স্টাফ'}
            </button>
            <button
              type="button"
              onClick={() => setSection('roles')}
              className="px-4 py-2 rounded-lg border border-slate-300 text-[#142B4A] text-sm font-medium cursor-pointer"
            >
              {language === 'en' ? 'Open 11 RBAC Roles' : '১১টি রোল ম্যাট্রিক্স'}
            </button>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  Calculator,
  ClipboardList,
  CreditCard,
  FileCheck2,
  FolderTree,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Truck,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useLanguage } from '../app/LanguageContext';

export type AdminSectionKey =
  | 'dashboard'
  | 'orders'
  | 'customers'
  | 'products'
  | 'categories'
  | 'pricing'
  | 'artwork'
  | 'production'
  | 'inventory'
  | 'accounting'
  | 'delivery'
  | 'staff'
  | 'roles'
  | 'reports'
  | 'settings'
  | 'profile';

interface AdminLayoutProps {
  activeSection: AdminSectionKey;
  onSelectSection: (section: AdminSectionKey) => void;
  children: React.ReactNode;
}

export function AdminLayout({ activeSection, onSelectSection, children }: AdminLayoutProps) {
  const { language, setLanguage, t } = useLanguage();
  const { user, logout, hasAnyPermission } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const allItems: {
    key: AdminSectionKey;
    en: string;
    bn: string;
    icon: typeof LayoutDashboard;
    requiredAnyPermissions?: string[];
  }[] = [
    { key: 'dashboard', en: 'ERP Dashboard', bn: 'ইআরপি ড্যাশবোর্ড', icon: LayoutDashboard },
    {
      key: 'orders',
      en: 'Orders & Quotations',
      bn: 'অর্ডার ও কোটেশন',
      icon: ClipboardList,
      requiredAnyPermissions: ['orders.view_all', 'orders.create'],
    },
    {
      key: 'customers',
      en: 'Customers',
      bn: 'কাস্টমার',
      icon: Users,
      requiredAnyPermissions: ['customers.view', 'customers.manage'],
    },
    {
      key: 'categories',
      en: 'Categories',
      bn: 'ক্যাটাগরি',
      icon: FolderTree,
      requiredAnyPermissions: ['products.view', 'products.manage', 'products.create'],
    },
    {
      key: 'products',
      en: 'Products',
      bn: 'পণ্য তালিকা',
      icon: ShoppingBag,
      requiredAnyPermissions: ['products.view', 'products.manage', 'products.create'],
    },
    {
      key: 'pricing',
      en: 'Pricing Engine',
      bn: 'প্রাইসিং ইঞ্জিন',
      icon: Calculator,
      requiredAnyPermissions: ['pricing.view', 'pricing.manage'],
    },
    {
      key: 'artwork',
      en: 'Artwork Review',
      bn: 'আর্টওয়ার্ক রিভিউ',
      icon: FileCheck2,
      requiredAnyPermissions: ['artwork.view_assigned', 'artwork.review'],
    },
    {
      key: 'production',
      en: 'Production & Job Cards',
      bn: 'প্রোডাকশন ও জব কার্ড',
      icon: Wrench,
      requiredAnyPermissions: ['production.view', 'production.manage', 'production.update_task'],
    },
    {
      key: 'inventory',
      en: 'Inventory & Purchases',
      bn: 'ইনভেন্টরি ও ক্রয়',
      icon: Boxes,
      requiredAnyPermissions: ['inventory.view', 'inventory.manage', 'purchases.view'],
    },
    {
      key: 'accounting',
      en: 'Payments & Accounting',
      bn: 'পেমেন্ট ও অ্যাকাউন্টিং',
      icon: CreditCard,
      requiredAnyPermissions: ['accounting.view', 'payments.view_all', 'payments.manage'],
    },
    {
      key: 'delivery',
      en: 'Delivery Management',
      bn: 'ডেলিভারি ব্যবস্থাপনা',
      icon: Truck,
      requiredAnyPermissions: ['delivery.view_all', 'delivery.view_assigned', 'delivery.manage'],
    },
    {
      key: 'staff',
      en: 'Users & Staff',
      bn: 'ব্যবহারকারী ও স্টাফ',
      icon: ShieldCheck,
      requiredAnyPermissions: ['users.view', 'users.create', 'users.manage'],
    },
    {
      key: 'roles',
      en: '11 RBAC Roles',
      bn: '১১টি রোল ও পারমিশন',
      icon: KeyRound,
      requiredAnyPermissions: ['roles.view', 'roles.manage'],
    },
    {
      key: 'reports',
      en: 'Reports & Analytics',
      bn: 'রিপোর্ট ও অ্যানালিটিক্স',
      icon: BarChart3,
      requiredAnyPermissions: ['reports.view_operational', 'reports.view_financial'],
    },
    {
      key: 'settings',
      en: 'Settings & Audit Logs',
      bn: 'সেটিংস ও অডিট লগ',
      icon: Settings,
      requiredAnyPermissions: ['settings.view', 'settings.manage', 'audit.view'],
    },
    {
      key: 'profile',
      en: 'My Profile & Sessions',
      bn: 'আমার প্রোফাইল ও সেশন',
      icon: UserCog,
    },
  ];

  const visibleItems = allItems.filter(
    (item) => !item.requiredAnyPermissions || hasAnyPermission(...item.requiredAnyPermissions),
  );

  const handleSelect = (key: AdminSectionKey) => {
    onSelectSection(key);
    setSidebarOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#142B4A] flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden bg-[#142B4A] text-white px-4 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold">
          <Printer className="w-5 h-5 text-[#F28C28]" />
          <span>{t.brandName} ERP</span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen((prev) => !prev)}
          className="p-2 rounded hover:bg-white/10"
          aria-label="Toggle admin menu"
        >
          {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Desktop / Drawer Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-68 bg-[#142B4A] text-white shrink-0 flex flex-col justify-between`}
      >
        <div>
          <div className="hidden lg:flex items-center gap-3 px-5 h-16 border-b border-white/10">
            <Printer className="w-5 h-5 text-[#F28C28]" />
            <div>
              <div className="font-bold text-sm leading-tight">{t.brandName}</div>
              <div className="text-[11px] text-slate-300">
                {language === 'en' ? 'Admin & ERP Workspace' : 'অ্যাডমিন ও ইআরপি প্যানেল'}
              </div>
            </div>
          </div>

          <nav className="p-3 space-y-1 max-h-[calc(100vh-11rem)] overflow-y-auto">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelect(item.key)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#F28C28] text-white'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{language === 'en' ? item.en : item.bn}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>{language === 'en' ? 'বাংলা ভাষায় দেখুন' : 'Switch to English'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/20 hover:bg-white/10 text-xs font-medium cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>{language === 'en' ? 'Sign Out' : 'সাইন আউট'}</span>
          </button>
          <Link
            to="/"
            className="block text-center text-xs text-slate-300 hover:text-[#F28C28] py-1"
          >
            {language === 'en' ? '← Return to Storefront' : '← মূল ওয়েবসাইটে ফিরুন'}
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between gap-4">
          <h1 className="font-bold text-lg text-[#142B4A] truncate">
            {language === 'en' ? 'ColorLab ERP Workspace' : 'ColorLab ইআরপি প্যানেল'}
          </h1>
          <div className="text-xs text-slate-600 truncate">
            {user?.fullName} · {user?.roles.join(', ')}
          </div>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}

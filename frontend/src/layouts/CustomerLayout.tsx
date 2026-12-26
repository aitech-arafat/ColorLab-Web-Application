import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileImage,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Printer,
  Settings,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useLanguage } from '../app/LanguageContext';
import { erpApi } from '../services/erpApi';

export type CustomerSectionKey =
  | 'overview'
  | 'orders'
  | 'deliveries'
  | 'quotations'
  | 'artwork'
  | 'payments'
  | 'invoices'
  | 'addresses'
  | 'settings';

interface CustomerLayoutProps {
  activeSection: CustomerSectionKey;
  onSelectSection: (section: CustomerSectionKey) => void;
  children: React.ReactNode;
}

export function CustomerLayout({
  activeSection,
  onSelectSection,
  children,
}: CustomerLayoutProps) {
  const { language, setLanguage, t } = useLanguage();
  const { user, logout, databaseStatus } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  useEffect(() => {
    if (databaseStatus !== 'ready') return;
    let active = true;
    erpApi
      .listCustomerNotifications({ limit: 1 })
      .then((res) => {
        if (active) setUnreadAlerts(res.unreadCount);
      })
      .catch(() => {
        // Silent failure if unavailable
      });
    return () => {
      active = false;
    };
  }, [databaseStatus, activeSection]);

  const items: { key: CustomerSectionKey; en: string; bn: string; icon: typeof LayoutDashboard }[] = [
    { key: 'overview', en: 'Dashboard Overview', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard },
    { key: 'orders', en: 'My Orders & Tracking', bn: 'আমার অর্ডার ও ট্র্যাকিং', icon: Package },
    { key: 'deliveries', en: 'My Deliveries', bn: 'আমার ডেলিভারি', icon: Truck },
    { key: 'quotations', en: 'My Quotations', bn: 'আমার কোটেশন', icon: FileText },
    { key: 'artwork', en: 'Artwork & Approvals', bn: 'আর্টওয়ার্ক ও অনুমোদন', icon: FileImage },
    { key: 'payments', en: 'Payment History', bn: 'পেমেন্ট ইতিহাস', icon: Wallet },
    { key: 'invoices', en: 'Invoices', bn: 'ইনভয়েস', icon: FileText },
    { key: 'addresses', en: 'Saved Addresses', bn: 'সংরক্ষিত ঠিকানা', icon: MapPin },
    { key: 'settings', en: 'Profile & Security', bn: 'প্রোফাইল ও নিরাপত্তা', icon: Settings },
  ];

  const handleSelect = (key: CustomerSectionKey) => {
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
          <span>{t.brandName}</span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen((prev) => !prev)}
          className="p-2 rounded hover:bg-white/10"
          aria-label="Toggle customer menu"
        >
          {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 bg-[#142B4A] text-white shrink-0 flex flex-col justify-between`}
      >
        <div>
          <div className="hidden lg:flex items-center gap-3 px-5 h-16 border-b border-white/10">
            <Printer className="w-5 h-5 text-[#F28C28]" />
            <div>
              <div className="font-bold text-sm leading-tight">{t.brandName}</div>
              <div className="text-[11px] text-slate-300">
                {language === 'en' ? 'Customer Portal' : 'কাস্টমার পোর্টাল'}
              </div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelect(item.key)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#F28C28] text-white'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{language === 'en' ? item.en : item.bn}</span>
                  {item.key === 'overview' && unreadAlerts > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-white text-[#142B4A] text-[10px] font-bold tabular-nums">
                      {unreadAlerts > 99 ? '99+' : unreadAlerts}
                    </span>
                  )}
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
            {language === 'en' ? 'Customer Portal' : 'কাস্টমার পোর্টাল'}
          </h1>
          <div className="text-xs text-slate-600 truncate">
            {user?.fullName} · {user?.email}
          </div>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}

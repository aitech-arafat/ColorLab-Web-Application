import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Blocks,
  Boxes,
  Building2,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FolderTree,
  Globe,
  Headset,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  Printer,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Truck,
  UserCog,
  Users,
  UsersRound,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { useLanguage } from '../app/LanguageContext';
import { erpApi } from '../services/erpApi';
import type { GlobalSearchGroup, NotificationItem } from '../types/erp';
import { resolveAdminUrl } from '../applications/shared/adminPath';
import { apiRequest } from '../services/authApi';

const SECTION_TO_MODULE_ID: Partial<Record<AdminSectionKey, string>> = {
  notifications: 'notification_management',
  reports: 'reports',
  coupons: 'shopping_cart',
  artwork: 'artwork_management',
  production: 'production_management',
  inventory: 'inventory_management',
  warehouses: 'inventory_management',
  suppliers: 'supplier_management',
  purchases: 'purchase_management',
  accounting: 'accounting',
  delivery: 'delivery_management',
  delivery_my_work: 'delivery_management',
  seo: 'seo_management',
};

export type AdminSectionKey =
  | 'dashboard'
  | 'notifications'
  | 'orders'
  | 'quotations'
  | 'coupons'
  | 'customers'
  | 'customer_groups'
  | 'crm'
  | 'products'
  | 'categories'
  | 'pricing'
  | 'artwork'
  | 'production'
  | 'inventory'
  | 'warehouses'
  | 'suppliers'
  | 'purchases'
  | 'accounting'
  | 'delivery'
  | 'delivery_my_work'
  | 'staff'
  | 'roles'
  | 'reports'
  | 'audit_logs'
  | 'seo'
  | 'modules'
  | 'appearance'
  | 'updates'
  | 'settings'
  | 'profile';

interface NavGroupConfig {
  groupKey: string;
  labelEn: string;
  labelBn: string;
  items: {
    key: AdminSectionKey;
    routePath: string;
    en: string;
    bn: string;
    icon: typeof LayoutDashboard;
    requiredAnyPermissions?: string[];
  }[];
}

const NAV_GROUPS: NavGroupConfig[] = [
  {
    groupKey: 'overview',
    labelEn: 'Overview',
    labelBn: 'ওভারভিউ',
    items: [
      {
        key: 'dashboard',
        routePath: resolveAdminUrl(''),
        en: 'ERP Dashboard',
        bn: 'ইআরপি ড্যাশবোর্ড',
        icon: LayoutDashboard,
      },
      {
        key: 'notifications',
        routePath: resolveAdminUrl('/notifications'),
        en: 'Notifications',
        bn: 'নোটিফিকেশন',
        icon: Bell,
      },
      {
        key: 'reports',
        routePath: resolveAdminUrl('/reports'),
        en: 'Reports & Analytics',
        bn: 'রিপোর্ট ও অ্যানালিটিক্স',
        icon: BarChart3,
        requiredAnyPermissions: [
          'reports.view_operational',
          'reports.view_financial',
          'reports.view_executive',
          'reports.view_sales',
          'reports.view_customers',
          'reports.view_production',
          'reports.view_inventory',
          'reports.view_delivery',
        ],
      },
    ],
  },
  {
    groupKey: 'sales_crm',
    labelEn: 'Sales, Customers & CRM',
    labelBn: 'সেলস, কাস্টমার ও সিআরএম',
    items: [
      {
        key: 'customers',
        routePath: resolveAdminUrl('/customers'),
        en: 'Customer Directory',
        bn: 'কাস্টমার ডিরেক্টরি',
        icon: Users,
        requiredAnyPermissions: ['customers.view', 'customers.view_all', 'customers.manage'],
      },
      {
        key: 'customer_groups',
        routePath: resolveAdminUrl('/customer-groups'),
        en: 'Groups & Tiers',
        bn: 'গ্রুপ ও শ্রেণীবিভাগ',
        icon: UsersRound,
        requiredAnyPermissions: ['customers.view', 'customers.view_all', 'customers.manage_groups', 'customers.manage'],
      },
      {
        key: 'crm',
        routePath: resolveAdminUrl('/crm'),
        en: 'CRM Workspace',
        bn: 'সিআরএম ওয়ার্কস্পেস',
        icon: Headset,
        requiredAnyPermissions: [
          'customers.view',
          'customers.view_all',
          'customers.manage_inquiries',
          'customers.manage_follow_ups',
          'customers.manage_service_issues',
        ],
      },
      {
        key: 'orders',
        routePath: resolveAdminUrl('/orders'),
        en: 'Orders Management',
        bn: 'অর্ডার ব্যবস্থাপনা',
        icon: ClipboardList,
        requiredAnyPermissions: ['orders.view_all', 'orders.view_own', 'orders.create'],
      },
      {
        key: 'quotations',
        routePath: resolveAdminUrl('/quotations'),
        en: 'Custom Quotations',
        bn: 'কাস্টম কোটেশন',
        icon: FileSpreadsheet,
        requiredAnyPermissions: ['quotations.view_all', 'quotations.create', 'quotations.edit', 'quotations.publish'],
      },
      {
        key: 'coupons',
        routePath: resolveAdminUrl('/coupons'),
        en: 'Coupons & Promos',
        bn: 'কুপন ও অফার',
        icon: Tag,
        requiredAnyPermissions: ['coupons.view', 'coupons.manage'],
      },
    ],
  },
  {
    groupKey: 'catalog_pricing',
    labelEn: 'Catalog, Pricing & Artwork',
    labelBn: 'পণ্য, প্রাইসিং ও আর্টওয়ার্ক',
    items: [
      {
        key: 'categories',
        routePath: resolveAdminUrl('/categories'),
        en: 'Categories',
        bn: 'ক্যাটাগরি',
        icon: FolderTree,
        requiredAnyPermissions: [
          'categories.view',
          'categories.create',
          'categories.update',
          'products.view',
          'products.manage',
          'products.create',
        ],
      },
      {
        key: 'products',
        routePath: resolveAdminUrl('/products'),
        en: 'Products',
        bn: 'পণ্য তালিকা',
        icon: ShoppingBag,
        requiredAnyPermissions: ['products.view', 'products.manage', 'products.create'],
      },
      {
        key: 'pricing',
        routePath: resolveAdminUrl('/pricing'),
        en: 'Pricing Engine',
        bn: 'প্রাইসিং ইঞ্জিন',
        icon: Calculator,
        requiredAnyPermissions: ['pricing.view', 'pricing.manage', 'pricing.calculate_internal'],
      },
      {
        key: 'artwork',
        routePath: resolveAdminUrl('/artwork'),
        en: 'Artwork Review',
        bn: 'আর্টওয়ার্ক রিভিউ',
        icon: FileCheck2,
        requiredAnyPermissions: [
          'artwork.view_all',
          'artwork.view_assigned',
          'artwork.design_requests_manage',
          'artwork.prepress_review',
          'artwork.manage_production',
          'artwork.assign',
          'artwork.review',
        ],
      },
    ],
  },
  {
    groupKey: 'production_ops',
    labelEn: 'Production & Press Floor',
    labelBn: 'প্রোডাকশন ও প্রেস ফ্লোর',
    items: [
      {
        key: 'production',
        routePath: resolveAdminUrl('/production'),
        en: 'Production & Job Cards',
        bn: 'প্রোডাকশন ও জব কার্ড',
        icon: Wrench,
        requiredAnyPermissions: [
          'production.view',
          'production.view_all',
          'production.manage',
          'production.create',
          'production.manage_job_cards',
          'production.manage_schedules',
          'production.manage_machines',
          'production.execute_tasks',
          'production.update_task',
          'production.inspect_qc',
          'production.complete',
          'production.view_reports',
        ],
      },
    ],
  },
  {
    groupKey: 'supply_chain',
    labelEn: 'Inventory, Suppliers & Purchases',
    labelBn: 'ইনভেন্টরি, সাপ্লায়ার ও ক্রয়',
    items: [
      {
        key: 'inventory',
        routePath: resolveAdminUrl('/inventory'),
        en: 'Inventory & Stock',
        bn: 'ইনভেন্টরি ও স্টক',
        icon: Boxes,
        requiredAnyPermissions: [
          'inventory.view',
          'inventory.create',
          'inventory.update',
          'inventory.adjust',
          'inventory.transfer',
          'inventory.issue_material',
          'inventory.manage',
        ],
      },
      {
        key: 'warehouses',
        routePath: resolveAdminUrl('/warehouses'),
        en: 'Warehouses & Bins',
        bn: 'ওয়্যারহাউস ও বিন',
        icon: Warehouse,
        requiredAnyPermissions: [
          'inventory.manage_warehouses',
          'inventory.view',
          'inventory.transfer',
          'inventory.manage',
          'purchases.receive_grn',
        ],
      },
      {
        key: 'suppliers',
        routePath: resolveAdminUrl('/suppliers'),
        en: 'Suppliers',
        bn: 'সাপ্লায়ার তালিকা',
        icon: Building2,
        requiredAnyPermissions: [
          'suppliers.view',
          'suppliers.create',
          'suppliers.update',
          'suppliers.manage',
          'purchases.view',
        ],
      },
      {
        key: 'purchases',
        routePath: resolveAdminUrl('/purchases'),
        en: 'Purchase & GRN',
        bn: 'ক্রয় ও জিআরএন',
        icon: ShoppingCart,
        requiredAnyPermissions: [
          'purchases.view',
          'purchases.create',
          'purchases.update',
          'purchases.approve',
          'purchases.receive_grn',
          'purchases.inspect_grn',
          'purchases.manage_requisitions',
          'purchases.manage',
        ],
      },
    ],
  },
  {
    groupKey: 'finance_accounting',
    labelEn: 'Payments & Accounting',
    labelBn: 'পেমেন্ট ও অ্যাকাউন্টিং',
    items: [
      {
        key: 'accounting',
        routePath: resolveAdminUrl('/accounting'),
        en: 'Payments & Accounting',
        bn: 'পেমেন্ট ও অ্যাকাউন্টিং',
        icon: CreditCard,
        requiredAnyPermissions: [
          'accounting.view',
          'accounting.post',
          'accounting.manage_invoices',
          'accounting.view_ledgers',
          'payments.view_all',
          'payments.create',
          'payments.verify',
          'payments.manage',
          'reports.view_financial',
        ],
      },
    ],
  },
  {
    groupKey: 'operations',
    labelEn: 'Delivery & Logistics',
    labelBn: 'ডেলিভারি ও লজিস্টিকস',
    items: [
      {
        key: 'delivery',
        routePath: resolveAdminUrl('/delivery'),
        en: 'Delivery & COD Hub',
        bn: 'ডেলিভারি ও COD ব্যবস্থাপনা',
        icon: Truck,
        requiredAnyPermissions: [
          'delivery.view_all',
          'delivery.create_shipment',
          'delivery.manage_couriers',
          'delivery.verify_cod',
          'delivery.manage',
        ],
      },
      {
        key: 'delivery_my_work',
        routePath: resolveAdminUrl('/delivery/my-work'),
        en: 'My Assigned Deliveries',
        bn: 'আমার ডেলিভারি কাজ',
        icon: ClipboardList,
        requiredAnyPermissions: [
          'delivery.view_assigned',
          'delivery.update_status',
          'delivery.confirm_delivery',
          'delivery.manage',
        ],
      },
    ],
  },
  {
    groupKey: 'administration',
    labelEn: 'Administration & Security',
    labelBn: 'প্রশাসন ও নিরাপত্তা',
    items: [
      {
        key: 'staff',
        routePath: resolveAdminUrl('/staff'),
        en: 'Users & Staff',
        bn: 'ব্যবহারকারী ও স্টাফ',
        icon: ShieldCheck,
        requiredAnyPermissions: ['users.view', 'users.create', 'users.manage'],
      },
      {
        key: 'roles',
        routePath: resolveAdminUrl('/roles'),
        en: '11 RBAC Roles',
        bn: '১১টি রোল ও পারমিশন',
        icon: KeyRound,
        requiredAnyPermissions: ['roles.view', 'roles.manage'],
      },
      {
        key: 'audit_logs',
        routePath: resolveAdminUrl('/audit-logs'),
        en: 'Audit Logs',
        bn: 'অডিট লগ',
        icon: ScrollText,
        requiredAnyPermissions: ['audit.view'],
      },
      {
        key: 'seo',
        routePath: resolveAdminUrl('/seo'),
        en: 'SEO Manager',
        bn: 'এসইও ম্যানেজার',
        icon: Globe,
        requiredAnyPermissions: ['seo.view', 'seo.manage_settings', 'seo.manage_metadata'],
      },
      {
        key: 'modules',
        routePath: resolveAdminUrl('/modules'),
        en: 'Modules',
        bn: 'মডিউলসমূহ',
        icon: Blocks,
        requiredAnyPermissions: ['modules.view', 'modules.manage', 'settings.manage_security'],
      },
      {
        key: 'appearance',
        routePath: resolveAdminUrl('/appearance'),
        en: 'Appearance',
        bn: 'অ্যাপিয়ারেন্স ও থিম',
        icon: Palette,
        requiredAnyPermissions: ['themes.view', 'themes.customize', 'themes.manage', 'settings.manage'],
      },
      {
        key: 'updates',
        routePath: resolveAdminUrl('/updates'),
        en: 'Updates',
        bn: 'আপডেট সেন্টার',
        icon: RefreshCw,
        requiredAnyPermissions: ['updates.view', 'modules.update', 'themes.update'],
      },
      {
        key: 'settings',
        routePath: resolveAdminUrl('/settings'),
        en: 'System Settings',
        bn: 'সিস্টেম সেটিংস',
        icon: Settings,
        requiredAnyPermissions: ['settings.view', 'settings.manage'],
      },
      {
        key: 'profile',
        routePath: resolveAdminUrl('/profile'),
        en: 'My Profile & Sessions',
        bn: 'আমার প্রোফাইল ও সেশন',
        icon: UserCog,
      },
    ],
  },
];

const NAV_STORAGE_KEY = 'colorlab_admin_nav_groups';

function loadInitialExpandedGroups(): Record<string, boolean> {
  const defaults: Record<string, boolean> = {
    overview: true,
    sales_crm: true,
    catalog_pricing: true,
    production_ops: true,
    supply_chain: true,
    finance_accounting: true,
    operations: true,
    administration: true,
  };
  try {
    const raw = localStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

interface AdminLayoutProps {
  activeSection: AdminSectionKey;
  onSelectSection: (section: AdminSectionKey) => void;
  children: React.ReactNode;
}

export function AdminLayout({ activeSection, onSelectSection, children }: AdminLayoutProps) {
  const { language, setLanguage, t } = useLanguage();
  const isBn = language === 'bn';
  const { user, logout, hasAnyPermission, databaseStatus } = useAuth();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(loadInitialExpandedGroups);

  // Global Workspace Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchGroups, setSearchGroups] = useState<GlobalSearchGroup[]>([]);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Notification Bell Popover State
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState<NotificationItem[]>([]);
  const notifBoxRef = useRef<HTMLDivElement | null>(null);

  const [activeModules, setActiveModules] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (databaseStatus !== 'ready') return;
    let active = true;
    apiRequest<{ activeModules?: string[] }>('/admin/core/navigation')
      .then((res) => {
        if (!active || !Array.isArray(res.activeModules)) return;
        setActiveModules(new Set(res.activeModules));
      })
      .catch(() => undefined);
    erpApi
      .listNotifications({ limit: 5, page: 1 })
      .then((res) => {
        if (!active) return;
        setUnreadCount(res.unreadCount);
        setRecentNotifs(res.items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [databaseStatus, activeSection]);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2 || databaseStatus !== 'ready') {
      setSearchGroups([]);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      erpApi
        .globalSearch(trimmed)
        .then((res) => {
          setSearchGroups(res.groups);
          setSearchOpen(true);
        })
        .catch(() => setSearchGroups([]))
        .finally(() => setSearchLoading(false));
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchTerm, databaseStatus]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (notifBoxRef.current && !notifBoxRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleGroup = (groupKey: string) => {
    setExpandedGroups((prev) => {
      const next = { ...prev, [groupKey]: !prev[groupKey] };
      try {
        localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSelect = (key: AdminSectionKey, routePath: string) => {
    onSelectSection(key);
    navigate(routePath);
    setSidebarOpen(false);
  };

  const handleMarkNotifRead = async (id: number) => {
    await erpApi.markNotificationRead(id).catch(() => undefined);
    const res = await erpApi.listNotifications({ limit: 5, page: 1 }).catch(() => null);
    if (res) {
      setUnreadCount(res.unreadCount);
      setRecentNotifs(res.items);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate(resolveAdminUrl('/login'), { replace: true });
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

      {/* Desktop / Mobile Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'block' : 'hidden'
        } lg:flex w-full lg:w-68 bg-[#142B4A] text-white shrink-0 flex-col justify-between`}
      >
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="hidden lg:flex items-center gap-3 px-5 h-16 border-b border-white/10 shrink-0">
            <Printer className="w-5 h-5 text-[#F28C28]" />
            <div>
              <div className="font-bold text-sm leading-tight">{t.brandName}</div>
              <div className="text-[11px] text-slate-300">
                {isBn ? 'অ্যাডমিন ও ইআরপি প্যানেল' : 'Admin & ERP Workspace'}
              </div>
            </div>
          </div>

          <nav className="p-3 space-y-3 overflow-y-auto flex-1" aria-label="Admin ERP navigation">
            {NAV_GROUPS.map((group) => {
              const visibleItems = group.items.filter((item) => {
                if (item.requiredAnyPermissions && !hasAnyPermission(...item.requiredAnyPermissions)) {
                  return false;
                }
                const mappedMod = SECTION_TO_MODULE_ID[item.key];
                if (activeModules && mappedMod && !activeModules.has(mappedMod)) {
                  return false;
                }
                return true;
              });
              if (visibleItems.length === 0) return null;
              const containsActive = visibleItems.some((i) => i.key === activeSection);
              const isExpanded = expandedGroups[group.groupKey] || containsActive;

              return (
                <div key={group.groupKey} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.groupKey)}
                    aria-expanded={isExpanded}
                    className="w-full flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-white cursor-pointer"
                  >
                    <span>{isBn ? group.labelBn : group.labelEn}</span>
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {isExpanded ? (
                    <div className="space-y-0.5">
                      {visibleItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeSection === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleSelect(item.key, item.routePath)}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium text-left transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#F28C28] text-white'
                                : 'text-slate-200 hover:bg-white/10'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              <span className="truncate">{isBn ? item.bn : item.en}</span>
                            </span>
                            {item.key === 'notifications' && unreadCount > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-bold tabular-nums">
                                {unreadCount}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2 shrink-0">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>{isBn ? 'Switch to English' : 'বাংলা ভাষায় দেখুন'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/20 hover:bg-white/10 text-xs font-medium cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>{isBn ? 'সাইন আউট' : 'Sign Out'}</span>
          </button>
          <Link
            to="/"
            className="block text-center text-xs text-slate-300 hover:text-[#F28C28] py-1"
          >
            {isBn ? '← মূল ওয়েবসাইটে ফিরুন' : '← Return to Storefront'}
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center justify-between gap-3">
          {/* Global Workspace Search */}
          <div ref={searchBoxRef} className="relative flex-1 min-w-[210px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onFocus={() => {
                if (searchTerm.trim().length >= 2) setSearchOpen(true);
              }}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                if (e.target.value.trim().length >= 2) setSearchOpen(true);
              }}
              placeholder={
                isBn
                  ? 'কাস্টমার, অর্ডার, জব কার্ড বা পণ্য খুঁজুন...'
                  : 'Search customers, orders, job cards, quotes...'
              }
              aria-label="Global ERP workspace search"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:border-[#142B4A] focus:outline-none"
            />
            {searchOpen && searchTerm.trim().length >= 2 ? (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg z-40 max-h-96 overflow-y-auto p-2 space-y-2">
                {databaseStatus !== 'ready' ? (
                  <div className="p-3 text-xs text-slate-500">
                    {isBn
                      ? 'সার্চ ব্যবহারের জন্য লাইভ MySQL সংযোগ প্রয়োজন।'
                      : 'Global workspace search activates once MySQL is connected.'}
                  </div>
                ) : searchLoading ? (
                  <div className="p-3 text-xs text-slate-500">
                    {isBn ? 'অনুসন্ধান করা হচ্ছে...' : 'Searching workspace...'}
                  </div>
                ) : searchGroups.length === 0 ? (
                  <div className="p-3 text-xs text-slate-500">
                    {isBn ? 'কোনো মিল পাওয়া যায়নি।' : 'No matching records found.'}
                  </div>
                ) : (
                  searchGroups.map((group) => (
                    <div key={group.entityType} className="space-y-1">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {isBn ? group.labelBn : group.labelEn}
                      </div>
                      {group.items.map((item) => (
                        <button
                          key={`${group.entityType}-${item.id}`}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchTerm('');
                            navigate(item.targetRoute);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#142B4A] truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                          </div>
                          {item.statusLabel ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                              {item.statusLabel}
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            {/* Notification Bell Popover */}
            <div ref={notifBoxRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Open notifications"
                className="relative p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#142B4A] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#F28C28] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#142B4A]">
                      {isBn ? 'সাম্প্রতিক নোটিফিকেশন' : 'Notifications'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        handleSelect('notifications', resolveAdminUrl('/notifications'));
                      }}
                      className="text-[11px] font-semibold text-[#F28C28] hover:underline cursor-pointer"
                    >
                      {isBn ? 'সব দেখুন' : 'View All'}
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {recentNotifs.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 text-center">
                        {isBn ? 'কোনো নতুন নোটিফিকেশন নেই।' : 'No notifications right now.'}
                      </div>
                    ) : (
                      recentNotifs.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3 text-xs space-y-1 ${n.isRead ? 'bg-white' : 'bg-amber-50/40'}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-[#142B4A]">
                              {isBn ? n.titleBn : n.titleEn}
                            </span>
                            {!n.isRead ? (
                              <button
                                type="button"
                                onClick={() => void handleMarkNotifRead(n.id)}
                                className="text-[10px] font-semibold text-[#F28C28] shrink-0 cursor-pointer"
                              >
                                {isBn ? 'পঠিত' : 'Read'}
                              </button>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-slate-600 line-clamp-2">
                            {isBn ? n.bodyBn : n.bodyEn}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="text-right">
                <div className="text-xs font-bold text-[#142B4A] leading-tight">
                  {user?.fullName || 'Staff User'}
                </div>
                <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                  {user?.roles.join(', ') || ''}
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 min-w-0">{children}</main>
      </div>
    </div>
  );
}

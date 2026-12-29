import type { SystemRole } from '../../config/constants.js';
import { resolveAdminRouteUrl } from '../configuration/adminPath.js';
import type { AdminNavigationGroup, AdminNavigationItem } from '../contracts/index.js';

export interface AdminNavigationGroupDef {
  id: string;
  label: { en: string; bn: string };
  order: number;
}

export const ADMIN_NAVIGATION_GROUPS: readonly AdminNavigationGroupDef[] = [
  { id: 'overview', label: { en: 'Overview', bn: 'ওভারভিউ' }, order: 10 },
  { id: 'sales_crm', label: { en: 'Sales & CRM', bn: 'বিক্রয় ও সিআরএম' }, order: 20 },
  { id: 'catalog_pricing', label: { en: 'Catalog & Pricing', bn: 'ক্যাটালগ ও প্রাইসিং' }, order: 30 },
  { id: 'production_ops', label: { en: 'Production & Operations', bn: 'প্রোডাকশন ও অপারেশনস' }, order: 40 },
  { id: 'inventory_supply', label: { en: 'Inventory & Purchasing', bn: 'ইনভেন্টরি ও ক্রয়' }, order: 50 },
  { id: 'finance_delivery', label: { en: 'Finance & Delivery', bn: 'অর্থ ও ডেলিভারি' }, order: 60 },
  { id: 'system', label: { en: 'Administration & System', bn: 'প্রশাসন ও সিস্টেম' }, order: 70 },
];

export const CORE_ADMIN_NAVIGATION_ITEMS: readonly AdminNavigationItem[] = [
  {
    id: 'nav-dashboard',
    sectionKey: 'dashboard',
    groupId: 'overview',
    relativePath: '/',
    iconKey: 'LayoutDashboard',
    label: { en: 'Dashboard', bn: 'ড্যাশবোর্ড' },
    order: 10,
    requiredAnyPermissions: [],
    source: 'core',
  },
  {
    id: 'nav-notifications',
    sectionKey: 'notifications',
    groupId: 'overview',
    relativePath: '/notifications',
    iconKey: 'Bell',
    label: { en: 'Notifications', bn: 'নোটিফিকেশন' },
    order: 20,
    requiredAnyPermissions: ['notifications.view', 'notifications.manage'],
    source: 'module',
    moduleId: 'notification_management',
    badgeKey: 'notifications',
  },
  {
    id: 'nav-reports',
    sectionKey: 'reports',
    groupId: 'overview',
    relativePath: '/reports',
    iconKey: 'BarChart3',
    label: { en: 'Reports', bn: 'রিপোর্ট' },
    order: 30,
    requiredAnyPermissions: ['reports.view', 'reports.export'],
    source: 'module',
    moduleId: 'reports',
  },
  {
    id: 'nav-customers',
    sectionKey: 'customers',
    groupId: 'sales_crm',
    relativePath: '/customers',
    iconKey: 'Users',
    label: { en: 'Customers', bn: 'কাস্টমার' },
    order: 10,
    requiredAnyPermissions: ['customers.view'],
    source: 'module',
    moduleId: 'customer_management',
  },
  {
    id: 'nav-customer-groups',
    sectionKey: 'customer_groups',
    groupId: 'sales_crm',
    relativePath: '/customer-groups',
    iconKey: 'Layers',
    label: { en: 'Customer Groups', bn: 'কাস্টমার গ্রুপ' },
    order: 20,
    requiredAnyPermissions: ['customers.view', 'customers.manage_groups'],
    source: 'module',
    moduleId: 'customer_management',
  },
  {
    id: 'nav-crm',
    sectionKey: 'crm',
    groupId: 'sales_crm',
    relativePath: '/crm',
    iconKey: 'MessageSquare',
    label: { en: 'CRM & Inquiries', bn: 'সিআরএম ও অনুসন্ধান' },
    order: 30,
    requiredAnyPermissions: ['crm.view', 'customers.view'],
    source: 'module',
    moduleId: 'customer_management',
  },
  {
    id: 'nav-orders',
    sectionKey: 'orders',
    groupId: 'sales_crm',
    relativePath: '/orders',
    iconKey: 'ShoppingBag',
    label: { en: 'Orders', bn: 'অর্ডার' },
    order: 40,
    requiredAnyPermissions: ['orders.view'],
    source: 'module',
    moduleId: 'ecommerce_orders',
    badgeKey: 'orders',
  },
  {
    id: 'nav-quotations',
    sectionKey: 'quotations',
    groupId: 'sales_crm',
    relativePath: '/quotations',
    iconKey: 'FileText',
    label: { en: 'Quotations', bn: 'কোটেশন' },
    order: 50,
    requiredAnyPermissions: ['quotations.view'],
    source: 'module',
    moduleId: 'ecommerce_orders',
    badgeKey: 'quotes',
  },
  {
    id: 'nav-coupons',
    sectionKey: 'coupons',
    groupId: 'sales_crm',
    relativePath: '/coupons',
    iconKey: 'Tag',
    label: { en: 'Coupons', bn: 'কুপন' },
    order: 60,
    requiredAnyPermissions: ['coupons.view', 'coupons.manage'],
    source: 'module',
    moduleId: 'shopping_cart',
  },
  {
    id: 'nav-categories',
    sectionKey: 'categories',
    groupId: 'catalog_pricing',
    relativePath: '/categories',
    iconKey: 'FolderTree',
    label: { en: 'Categories', bn: 'ক্যাটাগরি' },
    order: 10,
    requiredAnyPermissions: ['categories.view', 'products.view'],
    source: 'module',
    moduleId: 'product_management',
  },
  {
    id: 'nav-products',
    sectionKey: 'products',
    groupId: 'catalog_pricing',
    relativePath: '/products',
    iconKey: 'Package',
    label: { en: 'Products', bn: 'পণ্য' },
    order: 20,
    requiredAnyPermissions: ['products.view'],
    source: 'module',
    moduleId: 'product_management',
  },
  {
    id: 'nav-pricing',
    sectionKey: 'pricing',
    groupId: 'catalog_pricing',
    relativePath: '/pricing',
    iconKey: 'Calculator',
    label: { en: 'Pricing Engine', bn: 'প্রাইসিং ইঞ্জিন' },
    order: 30,
    requiredAnyPermissions: ['pricing.view', 'pricing.manage'],
    source: 'module',
    moduleId: 'pricing_engine',
  },
  {
    id: 'nav-artwork',
    sectionKey: 'artwork',
    groupId: 'production_ops',
    relativePath: '/artwork',
    iconKey: 'FileImage',
    label: { en: 'Artwork Proofs', bn: 'আর্টওয়ার্ক প্রুফ' },
    order: 10,
    requiredAnyPermissions: ['artwork.view'],
    source: 'module',
    moduleId: 'artwork_management',
    badgeKey: 'artwork',
  },
  {
    id: 'nav-production',
    sectionKey: 'production',
    groupId: 'production_ops',
    relativePath: '/production',
    iconKey: 'Factory',
    label: { en: 'Production & QC', bn: 'প্রোডাকশন ও কিউসি' },
    order: 20,
    requiredAnyPermissions: ['production.view'],
    source: 'module',
    moduleId: 'production_management',
  },
  {
    id: 'nav-inventory',
    sectionKey: 'inventory',
    groupId: 'inventory_supply',
    relativePath: '/inventory',
    iconKey: 'Boxes',
    label: { en: 'Inventory', bn: 'ইনভেন্টরি' },
    order: 10,
    requiredAnyPermissions: ['inventory.view'],
    source: 'module',
    moduleId: 'inventory_management',
  },
  {
    id: 'nav-warehouses',
    sectionKey: 'warehouses',
    groupId: 'inventory_supply',
    relativePath: '/warehouses',
    iconKey: 'Warehouse',
    label: { en: 'Warehouses', bn: 'ওয়্যারহাউস' },
    order: 20,
    requiredAnyPermissions: ['warehouses.view', 'inventory.view'],
    source: 'module',
    moduleId: 'inventory_management',
  },
  {
    id: 'nav-suppliers',
    sectionKey: 'suppliers',
    groupId: 'inventory_supply',
    relativePath: '/suppliers',
    iconKey: 'Building2',
    label: { en: 'Suppliers', bn: 'সাপ্লায়ার' },
    order: 30,
    requiredAnyPermissions: ['suppliers.view'],
    source: 'module',
    moduleId: 'supplier_management',
  },
  {
    id: 'nav-purchases',
    sectionKey: 'purchases',
    groupId: 'inventory_supply',
    relativePath: '/purchases',
    iconKey: 'ClipboardList',
    label: { en: 'Purchases & GRN', bn: 'ক্রয় ও জিআরএন' },
    order: 40,
    requiredAnyPermissions: ['purchases.view'],
    source: 'module',
    moduleId: 'purchase_management',
  },
  {
    id: 'nav-accounting',
    sectionKey: 'accounting',
    groupId: 'finance_delivery',
    relativePath: '/accounting',
    iconKey: 'Landmark',
    label: { en: 'Accounting & Payments', bn: 'অ্যাকাউন্টিং ও পেমেন্ট' },
    order: 10,
    requiredAnyPermissions: ['accounting.view', 'payments.view'],
    source: 'module',
    moduleId: 'accounting',
  },
  {
    id: 'nav-delivery',
    sectionKey: 'delivery',
    groupId: 'finance_delivery',
    relativePath: '/delivery',
    iconKey: 'Truck',
    label: { en: 'Delivery Management', bn: 'ডেলিভারি ব্যবস্থাপনা' },
    order: 20,
    requiredAnyPermissions: ['delivery.view', 'delivery.manage'],
    source: 'module',
    moduleId: 'delivery_management',
  },
  {
    id: 'nav-delivery-my-work',
    sectionKey: 'delivery_my_work',
    groupId: 'finance_delivery',
    relativePath: '/delivery/my-work',
    iconKey: 'Navigation',
    label: { en: 'My Deliveries', bn: 'আমার ডেলিভারি' },
    order: 30,
    requiredAnyPermissions: ['delivery.view_assigned'],
    allowedRoles: ['delivery_staff', 'super_admin', 'admin', 'manager'],
    source: 'module',
    moduleId: 'delivery_management',
  },
  {
    id: 'nav-staff',
    sectionKey: 'staff',
    groupId: 'system',
    relativePath: '/staff',
    iconKey: 'UserCog',
    label: { en: 'Users & Staff', bn: 'ব্যবহারকারী ও স্টাফ' },
    order: 10,
    requiredAnyPermissions: ['users.view'],
    source: 'module',
    moduleId: 'user_management',
  },
  {
    id: 'nav-roles',
    sectionKey: 'roles',
    groupId: 'system',
    relativePath: '/roles',
    iconKey: 'ShieldCheck',
    label: { en: 'Roles & Permissions', bn: 'রোল ও পারমিশন' },
    order: 20,
    requiredAnyPermissions: ['roles.view', 'roles.manage'],
    source: 'module',
    moduleId: 'user_management',
  },
  {
    id: 'nav-audit-logs',
    sectionKey: 'audit_logs',
    groupId: 'system',
    relativePath: '/audit-logs',
    iconKey: 'ScrollText',
    label: { en: 'Audit Logs', bn: 'অডিট লগ' },
    order: 30,
    requiredAnyPermissions: ['audit.view', 'security.view_logs', 'settings.view_health'],
    source: 'core',
  },
  {
    id: 'nav-seo',
    sectionKey: 'seo',
    groupId: 'system',
    relativePath: '/seo',
    iconKey: 'SearchCheck',
    label: { en: 'SEO Manager', bn: 'এসইও ম্যানেজার' },
    order: 40,
    requiredAnyPermissions: ['seo.view', 'seo.manage'],
    source: 'module',
    moduleId: 'seo_management',
  },
  {
    id: 'nav-modules',
    sectionKey: 'modules',
    groupId: 'system',
    relativePath: '/modules',
    iconKey: 'Blocks',
    label: { en: 'Modules', bn: 'মডিউলসমূহ' },
    order: 45,
    requiredAnyPermissions: ['modules.view', 'modules.manage'],
    source: 'core',
  },
  {
    id: 'nav-appearance',
    sectionKey: 'appearance',
    groupId: 'system',
    relativePath: '/appearance',
    iconKey: 'Palette',
    label: { en: 'Appearance', bn: 'অ্যাপিয়ারেন্স ও থিম' },
    order: 47,
    requiredAnyPermissions: ['themes.view', 'themes.customize', 'themes.manage'],
    source: 'core',
  },
  {
    id: 'nav-settings',
    sectionKey: 'settings',
    groupId: 'system',
    relativePath: '/settings',
    iconKey: 'Settings',
    label: { en: 'System Settings', bn: 'সিস্টেম সেটিংস' },
    order: 50,
    requiredAnyPermissions: ['settings.view', 'settings.manage'],
    source: 'module',
    moduleId: 'system_settings',
  },
  {
    id: 'nav-updates',
    sectionKey: 'updates',
    groupId: 'system',
    relativePath: '/updates',
    iconKey: 'RefreshCw',
    label: { en: 'Updates', bn: 'আপডেট' },
    order: 43,
    requiredAnyPermissions: ['updates.view', 'modules.update', 'themes.update'],
    source: 'core',
  },
  {
    id: 'nav-profile',
    sectionKey: 'profile',
    groupId: 'system',
    relativePath: '/profile',
    iconKey: 'Lock',
    label: { en: 'Profile & Security', bn: 'প্রোফাইল ও নিরাপত্তা' },
    order: 60,
    requiredAnyPermissions: [],
    source: 'core',
  },
];

export interface ResolvedAdminNavItem extends AdminNavigationItem {
  url: string;
  active: boolean;
}

export interface ResolvedAdminNavGroup {
  id: string;
  label: { en: string; bn: string };
  order: number;
  items: ResolvedAdminNavItem[];
}

export class AdminNavigationRegistry {
  private readonly items = new Map<string, AdminNavigationItem>();

  constructor(initial: readonly AdminNavigationItem[] = CORE_ADMIN_NAVIGATION_ITEMS) {
    for (const item of initial) {
      this.items.set(item.id, item);
    }
  }

  register(item: AdminNavigationItem): void {
    this.items.set(item.id, item);
  }

  unregister(id: string): boolean {
    return this.items.delete(id);
  }

  buildForUser(params: {
    roles: readonly SystemRole[];
    permissions: readonly string[];
    adminBasePath: string;
    currentPath?: string;
    activeModuleIds?: ReadonlySet<string>;
  }): ResolvedAdminNavGroup[] {
    const isSuperAdmin = params.roles.includes('super_admin');
    const permSet = new Set(params.permissions);
    const roleSet = new Set(params.roles);
    const cleanCurrent = (params.currentPath || '').split('?')[0].replace(/\/+$/, '') || '/';

    const visibleItems = Array.from(this.items.values())
      .filter((item) => {
        if (
          params.activeModuleIds &&
          item.source === 'module' &&
          item.moduleId &&
          !params.activeModuleIds.has(item.moduleId)
        ) {
          return false;
        }
        if (isSuperAdmin) return true;
        if (item.allowedRoles && item.allowedRoles.length > 0) {
          const matchesRole = item.allowedRoles.some((r) => roleSet.has(r));
          if (!matchesRole) return false;
        }
        if (item.requiredAnyPermissions.length === 0) return true;
        return item.requiredAnyPermissions.some((p) => permSet.has(p));
      })
      .map<ResolvedAdminNavItem>((item) => {
        const url = resolveAdminRouteUrl(params.adminBasePath, item.relativePath);
        const normalizedUrl = url.replace(/\/+$/, '') || '/';
        const active =
          item.relativePath === '/'
            ? cleanCurrent === normalizedUrl
            : cleanCurrent === normalizedUrl || cleanCurrent.startsWith(`${normalizedUrl}/`);
        return { ...item, url, active };
      })
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

    return ADMIN_NAVIGATION_GROUPS.slice()
      .sort((a, b) => a.order - b.order)
      .map((group) => ({
        id: group.id,
        label: group.label,
        order: group.order,
        items: visibleItems.filter((item) => item.groupId === group.id),
      }))
      .filter((group) => group.items.length > 0);
  }

  listGroups(): AdminNavigationGroup[] {
    return ADMIN_NAVIGATION_GROUPS.map((group) => ({
      ...group,
      items: Array.from(this.items.values())
        .filter((i) => i.groupId === group.id)
        .sort((a, b) => a.order - b.order),
    }));
  }
}

export const coreAdminNavigationRegistry = new AdminNavigationRegistry();

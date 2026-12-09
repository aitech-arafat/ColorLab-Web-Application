export const SYSTEM_ROLES = [
  'super_admin',
  'admin',
  'manager',
  'sales_executive',
  'designer',
  'production_manager',
  'production_staff',
  'inventory_manager',
  'accountant',
  'delivery_staff',
  'customer',
] as const;

export type SystemRole = (typeof SYSTEM_ROLES)[number];

export const ROLE_LABELS: Record<SystemRole, { en: string; bn: string }> = {
  super_admin: { en: 'Super Admin', bn: 'সুপার অ্যাডমিন' },
  admin: { en: 'Admin', bn: 'অ্যাডমিন' },
  manager: { en: 'Manager', bn: 'ম্যানেজার' },
  sales_executive: { en: 'Sales Executive', bn: 'সেলস এক্সিকিউটিভ' },
  designer: { en: 'Designer', bn: 'ডিজাইনার' },
  production_manager: { en: 'Production Manager', bn: 'প্রোডাকশন ম্যানেজার' },
  production_staff: { en: 'Production Staff', bn: 'প্রোডাকশন স্টাফ' },
  inventory_manager: { en: 'Inventory Manager', bn: 'ইনভেন্টরি ম্যানেজার' },
  accountant: { en: 'Accountant', bn: 'অ্যাকাউন্ট্যান্ট' },
  delivery_staff: { en: 'Delivery Staff', bn: 'ডেলিভারি স্টাফ' },
  customer: { en: 'Customer', bn: 'কাস্টমার' },
};

export const BACKEND_MODULES = [
  'authentication',
  'user_management',
  'customer_management',
  'product_management',
  'pricing_engine',
  'shopping_cart',
  'ecommerce_orders',
  'artwork_management',
  'payment_management',
  'production_management',
  'inventory_management',
  'supplier_management',
  'purchase_management',
  'accounting',
  'delivery_management',
  'notification_management',
  'reports',
  'system_settings',
] as const;

export type BackendModule = (typeof BACKEND_MODULES)[number];

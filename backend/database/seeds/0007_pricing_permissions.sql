-- 0007_pricing_permissions.sql
-- Phase 06: Granular Dynamic Pricing Engine Permissions (Zero Fake Rates / Zero Fake Rules)
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE).

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('pricing.manage_paper_rates', 'pricing_engine', 'Manage Paper & Material Rates', 'কাগজ ও উপকরণের দর পরিচালনা', 'Create, update, and retire historical paper/material sheet and ream rates'),
  ('pricing.manage_machines', 'pricing_engine', 'Manage Printing Machines', 'প্রিন্টিং মেশিন পরিচালনা', 'Configure press machine bounds, capacities, setup charges, and technologies'),
  ('pricing.manage_printing_rates', 'pricing_engine', 'Manage Printing Rates', 'প্রিন্টিং দর পরিচালনা', 'Configure color, side, impression, and technology printing rates'),
  ('pricing.manage_finishing_rates', 'pricing_engine', 'Manage Finishing Rates', 'ফিনিশিং দর পরিচালনা', 'Configure lamination, cutting, binding, and post-press rate rules'),
  ('pricing.manage_rules', 'pricing_engine', 'Configure Pricing Rules & Tiers', 'প্রাইসিং নিয়ম ও টায়ার পরিচালনা', 'Build declarative pricing rules, quantity tiers, imposition settings, and production cost items'),
  ('pricing.publish_rules', 'pricing_engine', 'Publish & Retire Pricing Rules', 'প্রাইসিং নিয়ম প্রকাশ ও অবসর', 'Publish, schedule, restore, and retire immutable pricing rule versions'),
  ('pricing.manage_discounts', 'pricing_engine', 'Manage Pricing Discounts', 'মূল্যছাড় নিয়ম পরিচালনা', 'Configure product, category, quantity, and customer-group discount precedence'),
  ('pricing.manage_tax_rates', 'pricing_engine', 'Manage Tax & VAT Rules', 'কর ও ভ্যাট নিয়ম পরিচালনা', 'Configure inclusive or exclusive tax rates and tax-exempt product settings'),
  ('pricing.view_costs', 'pricing_engine', 'View Internal Production Costs', 'অভ্যন্তরীণ উৎপাদন খরচ দেখা', 'View confidential raw paper purchase rates, spoilage, labor, and machine cost breakdowns'),
  ('pricing.view_margins', 'pricing_engine', 'View Profit Margins & Markups', 'লাভের মার্জিন ও মার্কআপ দেখা', 'View confidential profit markup percentages, gross margins, and net margin totals'),
  ('pricing.calculate_internal', 'pricing_engine', 'Run Internal Cost Calculator', 'অভ্যন্তরীণ মূল্য ক্যালকুলেটর ব্যবহার', 'Run internal quotation simulations inspecting production costs, imposition, and selling prices'),
  ('pricing.override_price', 'pricing_engine', 'Apply Authorized Price Overrides', 'অনুমোদিত মূল্য সমন্বয় প্রয়োগ', 'Simulate or apply authorized custom selling price adjustments with below-cost warnings'),
  ('pricing.view_audit', 'pricing_engine', 'View Pricing Audit & Version History', 'প্রাইসিং অডিট ও সংস্করণ ইতিহাস দেখা', 'Inspect rate change history, rule version snapshots, and audit logs')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full operational pricing control
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.manage', 'pricing.manage_paper_rates', 'pricing.manage_machines',
  'pricing.manage_printing_rates', 'pricing.manage_finishing_rates', 'pricing.manage_rules',
  'pricing.publish_rules', 'pricing.manage_discounts', 'pricing.manage_tax_rates',
  'pricing.view_costs', 'pricing.view_margins', 'pricing.calculate_internal',
  'pricing.override_price', 'pricing.view_audit'
) WHERE r.role_key = 'admin';

-- Manager receives full visibility, rule setup, and internal cost simulation without manual below-cost override by default
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.manage_rules', 'pricing.manage_discounts',
  'pricing.view_costs', 'pricing.view_margins', 'pricing.calculate_internal', 'pricing.view_audit'
) WHERE r.role_key = 'manager';

-- Sales Executive can inspect public pricing & run internal quotation simulations without viewing raw supplier purchase costs or modifying master rates
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.calculate_internal'
) WHERE r.role_key = 'sales_executive';

-- Accountant can inspect internal costs, margins, tax rules, and pricing audit history without modifying press/rule definitions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.manage_tax_rates', 'pricing.view_costs', 'pricing.view_margins', 'pricing.view_audit'
) WHERE r.role_key = 'accountant';

-- Production Manager can inspect pricing views and costs for planning without changing selling markups or tax rules
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'pricing.view', 'pricing.view_costs'
) WHERE r.role_key = 'production_manager';

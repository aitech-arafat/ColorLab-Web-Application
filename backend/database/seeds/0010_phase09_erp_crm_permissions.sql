-- 0010_phase09_erp_crm_permissions.sql
-- Phase 09: Admin ERP Dashboard, Customer Management, CRM Permissions & Configurable Classifications
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake customers, orders, inquiries, or follow-ups.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('dashboard.view', 'reports', 'View Admin ERP Dashboard', 'অ্যাডমিন ইআরপি ড্যাশবোর্ড দেখা', 'Access the centralized Admin ERP overview, action center, and role-appropriate operational workspace'),
  ('customers.view_all', 'customer_management', 'View All Customers', 'সব কাস্টমার দেখা', 'View all customer directory records across the organization rather than only assigned customers'),
  ('customers.archive', 'customer_management', 'Archive & Restore Customers', 'কাস্টমার আর্কাইভ ও পুনরুদ্ধার', 'Archive inactive customers or restore archived customer profiles safely'),
  ('customers.assign', 'customer_management', 'Assign & Reassign Customers', 'কাস্টমার বরাদ্দ ও পরিবর্তন', 'Assign or reassign customers to eligible sales executives and staff'),
  ('customers.manage_groups', 'customer_management', 'Manage Customer Groups & Pricing Eligibility', 'কাস্টমার গ্রুপ ও প্রাইসিং পরিচালনা', 'Create, update, and archive customer groups and pricing eligibility rules'),
  ('customers.manage_payment_terms', 'customer_management', 'Manage Customer Payment Terms', 'পেমেন্ট শর্তাবলী পরিচালনা', 'Configure advance, full payment, COD, or credit payment terms on customer records'),
  ('customers.approve_credit', 'customer_management', 'Approve & Restrict Customer Credit', 'ক্রেডিট লিমিট অনুমোদন ও সীমাবদ্ধতা', 'Approve, suspend, or restrict customer credit eligibility and limits'),
  ('customers.view_financial', 'customer_management', 'View Customer Financial Summaries', 'কাস্টমার আর্থিক সারসংক্ষেপ দেখা', 'Inspect order balances, verified payments, and operational exposure summaries'),
  ('customers.manage_notes', 'customer_management', 'Manage Customer Notes', 'কাস্টমার নোট পরিচালনা', 'Create, update, and archive categorized internal and service notes on customers'),
  ('customers.manage_communications', 'customer_management', 'Manage Customer Communication History', 'যোগাযোগের ইতিহাস পরিচালনা', 'Log and inspect telephone, WhatsApp, email, and in-person customer communications'),
  ('customers.manage_inquiries', 'customer_management', 'Manage Customer Inquiries & Leads', 'কাস্টমার অনুসন্ধান ও লিড পরিচালনা', 'Record, qualify, assign, and convert customer inquiries into quotations'),
  ('customers.manage_follow_ups', 'customer_management', 'Manage Customer Follow-ups', 'ফলো-আপ পরিচালনা', 'Schedule, complete, and cancel customer follow-up tasks'),
  ('customers.manage_service_issues', 'customer_management', 'Manage Customer Service Issues', 'সার্ভিস সমস্যা ও অভিযোগ পরিচালনা', 'Track and resolve printing quality, delivery, artwork, and order complaints'),
  ('customers.import', 'customer_management', 'Import Customers (CSV/XLSX)', 'কাস্টমার ইমপোর্ট', 'Preview and confirm validated CSV/XLSX customer imports'),
  ('customers.view_documents', 'customer_management', 'View Private Customer Documents', 'কাস্টমার প্রাইভেট ডকুমেন্ট দেখা', 'Inspect and download private customer POs, agreements, and tax documents'),
  ('customers.manage_documents', 'customer_management', 'Upload & Archive Customer Documents', 'কাস্টমার ডকুমেন্ট আপলোড ও আর্কাইভ', 'Upload, categorize, and archive private customer documents'),
  ('customers.link_account', 'customer_management', 'Link Customer Online Accounts', 'অনলাইন অ্যাকাউন্ট লিংক করা', 'Verify and link business customer records to online portal user accounts')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full Phase 09 ERP dashboard, customer, group, CRM, credit, document & audit access
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.view_all', 'customers.archive', 'customers.assign',
  'customers.manage_groups', 'customers.manage_payment_terms', 'customers.approve_credit',
  'customers.view_financial', 'customers.manage_notes', 'customers.manage_communications',
  'customers.manage_inquiries', 'customers.manage_follow_ups', 'customers.manage_service_issues',
  'customers.import', 'customers.view_documents', 'customers.manage_documents',
  'customers.link_account', 'reports.view_financial'
) WHERE r.role_key = 'admin';

-- Manager receives operational oversight, customer management, assignment, follow-ups & service resolution
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.view_all', 'customers.create', 'customers.assign',
  'customers.manage_groups', 'customers.view_financial', 'customers.manage_notes',
  'customers.manage_communications', 'customers.manage_inquiries', 'customers.manage_follow_ups',
  'customers.manage_service_issues', 'customers.view_documents', 'customers.manage_documents',
  'customers.link_account', 'audit.view'
) WHERE r.role_key = 'manager';

-- Sales Executive receives scoped customer CRUD, notes, communications, inquiries & follow-ups (no view_all, no credit approval)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.manage_notes', 'customers.manage_communications',
  'customers.manage_inquiries', 'customers.manage_follow_ups', 'customers.manage_service_issues',
  'customers.view_documents', 'customers.manage_documents', 'customers.view_financial'
) WHERE r.role_key = 'sales_executive';

-- Designer receives dashboard overview for assigned artwork queue
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view'
) WHERE r.role_key = 'designer';

-- Production Manager receives dashboard & service issue coordination
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.manage_service_issues'
) WHERE r.role_key = 'production_manager';

-- Production Staff, Inventory Manager, Delivery Staff receive role dashboard overview
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN ('dashboard.view')
WHERE r.role_key IN ('production_staff', 'inventory_manager', 'delivery_staff');

-- Accountant receives dashboard, customer view_all, financial summary, payment terms, credit approval & documents
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'dashboard.view', 'customers.view_all', 'customers.view_financial',
  'customers.manage_payment_terms', 'customers.approve_credit', 'customers.view_documents'
) WHERE r.role_key = 'accountant';

-- Configurable printing-business customer classifications (pure reference catalog, no fake customers)
INSERT INTO customer_classifications (
  classification_key, name_en, name_bn, description_en, description_bn, base_type, is_system, is_active, sort_order
) VALUES
  ('individual', 'Individual Customer', 'ব্যক্তিগত কাস্টমার', 'Personal print orders and walk-in individual buyers', 'ব্যক্তিগত ও ওয়াক-ইন প্রিন্ট ক্রেতা', 'individual', 1, 1, 1),
  ('retail', 'Retail Customer', 'রিটেইল কাস্টমার', 'Small business or shopfront retail printing customers', 'ছোট ব্যবসা বা দোকানভিত্তিক রিটেইল প্রিন্ট ক্রেতা', 'individual', 1, 1, 2),
  ('wholesale', 'Wholesale Customer', 'হোলসেল কাস্টমার', 'High-volume recurring wholesale print buyers', 'বড় পরিমাণের নিয়মিত পাইকারি প্রিন্ট ক্রেতা', 'business', 1, 1, 3),
  ('corporate', 'Corporate Customer', 'কর্পোরেট প্রতিষ্ঠান', 'Corporate offices, banks, and private enterprises', 'কর্পোরেট অফিস, ব্যাংক ও বেসরকারি প্রতিষ্ঠান', 'business', 1, 1, 4),
  ('educational_institution', 'Educational Institution', 'শিক্ষা প্রতিষ্ঠান', 'Schools, colleges, universities, and coaching centers', 'স্কুল, কলেজ, বিশ্ববিদ্যালয় ও শিক্ষা কেন্দ্র', 'business', 1, 1, 5),
  ('madrasa', 'Madrasa', 'মাদ্রাসা', 'Madrasas and religious educational institutions', 'মাদ্রাসা ও ধর্মীয় শিক্ষা প্রতিষ্ঠান', 'business', 1, 1, 6),
  ('government_org', 'Government Organization', 'সরকারি সংস্থা', 'Public-sector offices, ministries, and municipalities', 'সরকারি দপ্তর, অধিদপ্তর ও স্থানীয় প্রশাসন', 'business', 1, 1, 7),
  ('ngo', 'Non-Government Organization (NGO)', 'এনজিও / উন্নয়ন সংস্থা', 'NGOs, foundations, and development projects', 'এনজিও, ফাউন্ডেশন ও উন্নয়ন প্রকল্প', 'business', 1, 1, 8),
  ('printing_reseller', 'Printing Reseller', 'প্রিন্টিং রিসেলার', 'Trade print brokers and third-party print resellers', 'ট্রেড প্রিন্ট ব্রোকার ও রিসেলার', 'business', 1, 1, 9),
  ('advertising_agency', 'Advertising Agency', 'বিজ্ঞাপনী সংস্থা', 'Creative, branding, and marketing agencies', 'ক্রিয়েটিভ, ব্র্যান্ডিং ও মার্কেটিং এজেন্সি', 'business', 1, 1, 10),
  ('election_campaign', 'Election Campaign Customer', 'নির্বাচনী প্রচারণা', 'Candidate campaigns, committees, and civic drives', 'নির্বাচনী প্রার্থী, কমিটি ও প্রচারণা কার্যক্রম', 'business', 1, 1, 11),
  ('other_business', 'Other Business Customer', 'অন্যান্য ব্যবসায়িক কাস্টমার', 'Other commercial organizations and associations', 'অন্যান্য বাণিজ্যিক প্রতিষ্ঠান ও সমিতি', 'business', 1, 1, 12)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description_en = VALUES(description_en),
  description_bn = VALUES(description_bn),
  base_type = VALUES(base_type);

-- Document sequence keys for customer codes, inquiries & service issues
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('customer', 'CLP-CUS-', 2026, 0, 6),
  ('inquiry', 'CLP-INQ-', 2026, 0, 6),
  ('service_issue', 'CLP-TKT-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

-- Configurable Phase 09 ERP & Customer Management settings
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('customers', 'customer_code_prefix', 'CLP-CUS-', 'string', 0),
  ('customers', 'inquiry_number_prefix', 'CLP-INQ-', 'string', 0),
  ('customers', 'service_issue_prefix', 'CLP-TKT-', 'string', 0),
  ('customers', 'customer_document_max_bytes', '10485760', 'number', 0),
  ('customers', 'customer_import_max_rows', '500', 'number', 0)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

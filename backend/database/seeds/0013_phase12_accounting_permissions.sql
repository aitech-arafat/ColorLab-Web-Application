-- 0013_phase12_accounting_permissions.sql
-- Phase 12: Payment Management, Double-Entry Accounting, Financial Reports, Configurable COA, Event Mappings & Sequences
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE).
-- STRICT ZERO SYNTHETIC FINANCIAL DATA: 0.00 balances, no fake transactions, no fake invoices, no fake payments.

-- 1. Phase 12 Granular Permissions across approved modules (payment_management, accounting, reports, customer_management, supplier_management)
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  -- Payment Management
  ('payments.view_own_invoices', 'payment_management', 'View Own Invoices & Receipts', 'নিজস্ব ইনভয়েস ও রসিদ দেখা', 'View and print personal proforma/commercial invoices, receipts, and account statements'),
  ('payments.submit_own', 'payment_management', 'Submit Payment Proof & Requests', 'পেমেন্ট প্রমাণ জমা', 'Submit payment references and evidence files for own orders or invoices'),
  ('payments.allocate', 'payment_management', 'Allocate Customer Payments & Advances', 'পেমেন্ট বণ্টন', 'Allocate verified payments and advances across orders and sales invoices'),
  ('payments.approve_refund', 'payment_management', 'Approve Customer Refunds', 'রিফান্ড অনুমোদন', 'Approve or reject refund requests with maker-checker separation'),
  ('payments.execute_refund', 'payment_management', 'Execute Customer Refunds', 'রিফান্ড প্রদান', 'Complete approved refunds via payout or customer credit'),
  ('payments.manage_accounts', 'payment_management', 'Manage Cash, Bank & MFS Accounts', 'ক্যাশ, ব্যাংক ও এমএফএস অ্যাকাউন্ট পরিচালনা', 'Configure payment accounts, cash registers, and payment gateway settings'),
  ('payments.manage_registers', 'payment_management', 'Operate Cash Counter Registers', 'ক্যাশ রেজিস্টার পরিচালনা', 'Open, count, close, and verify daily cash counter registers'),
  ('payments.manage_cheques', 'payment_management', 'Manage Cheques & Clearing', 'চেক ও ক্লিয়ারিং পরিচালনা', 'Record, deposit, clear, or bounce customer and supplier cheques'),

  -- Accounting & Financial Management
  ('accounting.manage_coa', 'accounting', 'Manage Chart of Accounts', 'চার্ট অব অ্যাকাউন্টস পরিচালনা', 'Create and edit configurable Chart of Accounts groups and GL accounts'),
  ('accounting.create_journal', 'accounting', 'Create Draft Journal Entries', 'খসড়া জার্নাল তৈরি', 'Create and edit draft manual journal, receipt, payment, and contra vouchers'),
  ('accounting.approve_journal', 'accounting', 'Approve Journal Entries', 'জার্নাল অনুমোদন', 'Approve pending journal entries with maker-checker validation'),
  ('accounting.manage_periods', 'accounting', 'Manage Financial Periods & Closing', 'আর্থিক সময়কাল ও ক্লোজিং পরিচালনা', 'Create, close, lock, and reopen fiscal accounting periods'),
  ('accounting.reconcile_bank', 'accounting', 'Reconcile Bank & MFS Statements', 'ব্যাংক ও এমএফএস রিকনসিলিয়েশন', 'Import statements and reconcile cash, bank, and MFS clearing accounts'),
  ('accounting.manage_invoices', 'accounting', 'Create, Approve & Issue Sales Invoices', 'সেলস ইনভয়েস পরিচালনা', 'Generate, approve, issue, and manage proforma and commercial invoices'),
  ('accounting.manage_notes', 'accounting', 'Issue Credit Notes & Debit Notes', 'ক্রেডিট ও ডেবিট নোট পরিচালনা', 'Create and post customer credit notes and supplier debit notes'),
  ('accounting.manage_expenses', 'accounting', 'Record & Approve Expenses', 'খরচ এন্ট্রি ও অনুমোদন', 'Record operating expenses, utility bills, salaries, and expense categories'),
  ('accounting.manage_income', 'accounting', 'Record Other Income Entries', 'অন্যান্য আয় এন্ট্রি', 'Record miscellaneous and non-order business income entries'),
  ('accounting.manage_supplier_payments', 'accounting', 'Record Supplier Payments & Advances', 'সাপ্লায়ার পেমেন্ট ও অগ্রিম', 'Pay supplier invoices, record supplier advances, and allocate settlements'),
  ('accounting.manage_opening_balances', 'accounting', 'Manage Opening Balances', 'প্রারম্ভিক ব্যালেন্স পরিচালনা', 'Enter, approve, and post balanced GL, customer, and supplier opening balances'),
  ('accounting.manage_mappings', 'accounting', 'Configure Accounting Event Mappings', 'অ্যাকাউন্টিং ইভেন্ট ম্যাপিং', 'Configure automatic GL posting mappings, approval policies, and valuation triggers'),
  ('accounting.view_ledgers', 'accounting', 'View Customer & Supplier Sub-Ledgers', 'কাস্টমার ও সাপ্লায়ার লেজার দেখা', 'Inspect customer, supplier, and general ledger account statements'),
  ('accounting.view_profitability', 'accounting', 'View Order & Job Profitability Reports', 'অর্ডার ও জব লাভ-ক্ষতি রিপোর্ট', 'Inspect order margins, WIP valuation, and job profitability analytics')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin holds every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Accountant holds complete operational finance, payments, invoicing, ledgers, reconciliation, periods & financial reporting
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_all', 'payments.create', 'payments.verify', 'payments.allocate',
  'payments.refund', 'payments.approve_refund', 'payments.execute_refund',
  'payments.manage_accounts', 'payments.manage_registers', 'payments.manage_cheques',
  'accounting.view', 'accounting.post', 'accounting.reverse',
  'accounting.manage_coa', 'accounting.create_journal', 'accounting.approve_journal',
  'accounting.manage_periods', 'accounting.reconcile_bank',
  'accounting.manage_invoices', 'accounting.manage_notes',
  'accounting.manage_expenses', 'accounting.manage_income',
  'accounting.manage_supplier_payments', 'accounting.manage_opening_balances',
  'accounting.manage_mappings', 'accounting.view_ledgers', 'accounting.view_profitability',
  'reports.view_financial', 'reports.export',
  'customers.view_financial', 'suppliers.view', 'purchases.view_costs'
) WHERE r.role_key = 'accountant';

-- Admin governance permissions (full finance oversight + approvals; super_admin & accountant also share controls)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_all', 'payments.create', 'payments.verify', 'payments.allocate',
  'payments.refund', 'payments.approve_refund', 'payments.execute_refund',
  'payments.manage_accounts', 'payments.manage_registers', 'payments.manage_cheques',
  'accounting.view', 'accounting.post', 'accounting.reverse',
  'accounting.manage_coa', 'accounting.create_journal', 'accounting.approve_journal',
  'accounting.manage_periods', 'accounting.reconcile_bank',
  'accounting.manage_invoices', 'accounting.manage_notes',
  'accounting.manage_expenses', 'accounting.manage_income',
  'accounting.manage_supplier_payments', 'accounting.manage_opening_balances',
  'accounting.manage_mappings', 'accounting.view_ledgers', 'accounting.view_profitability',
  'reports.view_financial', 'reports.export'
) WHERE r.role_key = 'admin';

-- Manager oversight (view payments, invoices, ledgers, profitability, financial reports, approve refunds/expenses; no period unlock or COA deletion)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_all', 'payments.approve_refund', 'payments.manage_cheques',
  'accounting.view', 'accounting.view_ledgers', 'accounting.view_profitability',
  'accounting.manage_invoices', 'accounting.approve_journal',
  'reports.view_financial', 'reports.export'
) WHERE r.role_key = 'manager';

-- Sales Executive (record/submit counter payments & generate proforma/order invoices; NO payment verification, NO GL editing, NO supplier cost/margin exposure)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_all', 'payments.create', 'accounting.manage_invoices'
) WHERE r.role_key = 'sales_executive';

-- Customer (view own payments, receipts, invoices, submit payment proofs)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'payments.view_own', 'payments.view_own_invoices', 'payments.submit_own'
) WHERE r.role_key = 'customer';

-- 2. Expanded Configurable Chart of Accounts Structure (Zero synthetic balances — all 0.00)
INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn, sort_order, description)
SELECT id, 'AST_FIXED', 'Fixed Assets', 'স্থায়ী সম্পদ', 20, 'Printing machinery, CTP equipment, computers, and press fixtures' FROM account_types WHERE type_key = 'asset'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), sort_order = VALUES(sort_order);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn, sort_order, description)
SELECT id, 'LIA_LONG', 'Long-Term Liabilities', 'দীর্ঘমেয়াদী দায়', 40, 'Bank loans, equipment financing, and long-term obligations' FROM account_types WHERE type_key = 'liability'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), sort_order = VALUES(sort_order);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn, sort_order, description)
SELECT id, 'EXP_DIRECT', 'Direct Production Costs & COGS', 'প্রত্যক্ষ উৎপাদন ব্যয় ও বিক্রীত পণ্যের ব্যয়', 60, 'Paper, ink, plates, production labor, outsourced finishing, and direct manufacturing overhead' FROM account_types WHERE type_key = 'expense'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), sort_order = VALUES(sort_order);

-- Update existing 10 system accounts with normal_balance & control-account flags
UPDATE accounts SET normal_balance = 'debit', is_control_account = 0 WHERE account_code IN ('1010', '1020');
UPDATE accounts SET normal_balance = 'debit', is_control_account = 1 WHERE account_code IN ('1100', '1200');
UPDATE accounts SET normal_balance = 'credit', is_control_account = 1 WHERE account_code IN ('2010', '2020');
UPDATE accounts SET normal_balance = 'credit', is_control_account = 0 WHERE account_code IN ('3010', '4010');
UPDATE accounts SET normal_balance = 'debit', is_control_account = 0 WHERE account_code IN ('5010', '5100');

-- Add comprehensive Commercial Printing GL Accounts (all 0.00 balances, strictly additive, preserving existing 10 codes)
INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1030', 'bKash Merchant Wallet', 'বিকাশ মার্চেন্ট ওয়ালেট', 'bank', 'debit', 1, 0, 1, 'bKash merchant collection & settlement balance' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1040', 'Nagad Merchant Wallet', 'নগদ মার্চেন্ট ওয়ালেট', 'bank', 'debit', 1, 0, 1, 'Nagad merchant collection & settlement balance' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1050', 'Rocket / MFS Wallet', 'রকেট / এমএফএস ওয়ালেট', 'bank', 'debit', 1, 0, 1, 'Rocket and secondary mobile financial wallet collections' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1060', 'Online Gateway & COD Clearing', 'অনলাইন গেটওয়ে ও সিওডি ক্লিয়ারিং', 'bank', 'debit', 1, 1, 1, 'Pending gateway and courier COD settlements prior to bank deposit' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1070', 'Cheques in Hand / Undeposited Funds', 'হাতে চেক / আনডিপোজিটেড তহবিল', 'bank', 'debit', 1, 0, 1, 'Customer cheques received pending bank presentation and clearing' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1210', 'Paper, Ink & Plate Raw Materials', 'কাগজ, কালি ও প্লেট কাঁচামাল', 'inventory', 'debit', 1, 1, 1, 'Raw material press inventory sub-control account' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1220', 'Packaging & Binding Inventory', 'প্যাকেজিং ও বাঁধাই উপকরণ', 'inventory', 'debit', 1, 1, 1, 'Cartons, thermal films, binding glue, and consumables inventory' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1230', 'Work-In-Progress (WIP) Printing Jobs', 'চলমান উৎপাদন (WIP)', 'inventory', 'debit', 1, 1, 1, 'Materials, press labor, and direct overhead absorbed into active jobs' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1240', 'Finished Printed Goods Inventory', 'তৈরি প্রিন্টেড পণ্য মজুত', 'inventory', 'debit', 1, 1, 1, 'Completed job outputs transferred to finished goods store pending dispatch' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1310', 'Supplier Advances & Prepayments', 'সাপ্লায়ার অগ্রিম প্রদান', 'general', 'debit', 1, 1, 1, 'Prepayments issued to paper mills, ink vendors, and print partners' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1320', 'Input VAT / Tax Recoverable', 'ইনপুট ভ্যাট / অগ্রিম কর', 'tax', 'debit', 1, 0, 1, 'Recoverable VAT/tax recorded on eligible supplier invoices' FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1510', 'Printing Machinery & Press Equipment', 'প্রিন্টিং মেশিনারি ও যন্ত্রপাতি', 'general', 'debit', 1, 0, 1, 'Offset presses, digital printers, CTP units, cutting & binding machines' FROM account_groups WHERE group_code = 'AST_FIXED'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '1520', 'Office Furniture & IT Equipment', 'অফিস ফার্নিচার ও আইটি সরঞ্জাম', 'general', 'debit', 1, 0, 1, 'Computers, workstations, servers, and office fixtures' FROM account_groups WHERE group_code = 'AST_FIXED'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2030', 'GRNI / Accrued Purchases', 'জিআরএনআই / বকেয়া ক্রয়', 'payable', 'credit', 1, 1, 1, 'Goods Received Not Invoiced clearing account awaiting supplier invoice 3-way match' FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2040', 'VAT & Output Tax Payable', 'ভ্যাট ও প্রদেয় কর', 'tax', 'credit', 1, 0, 1, 'Output VAT and statutory tax collected on sales invoices' FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2050', 'Accrued Salaries & Expenses Payable', 'বকেয়া বেতন ও খরচ', 'general', 'credit', 1, 0, 1, 'Accrued wages, utility bills, and unpaid operating liabilities' FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2060', 'Customer Refund Payable', 'কাস্টমার রিফান্ড প্রদেয়', 'general', 'credit', 1, 0, 1, 'Approved customer refund liability awaiting payout' FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '2210', 'Bank & Equipment Loans', 'ব্যাংক ও যন্ত্রপাতি ঋণ', 'general', 'credit', 1, 0, 1, 'Term loans and press financing liabilities' FROM account_groups WHERE group_code = 'LIA_LONG'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '3020', 'Owner Drawings', 'মালিকের উত্তোলন', 'equity', 'debit', 1, 0, 1, 'Contra-equity account for owner cash/bank withdrawals' FROM account_groups WHERE group_code = 'EQT_OWN'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '3030', 'Retained Earnings', 'সংরক্ষিত আয়', 'equity', 'credit', 1, 0, 1, 'Accumulated net profits closed from prior fiscal periods' FROM account_groups WHERE group_code = 'EQT_OWN'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '3090', 'Opening Balance Equity', 'প্রারম্ভিক ব্যালেন্স সমতা হিসাব', 'equity', 'credit', 1, 0, 1, 'System offset account for approved opening balance batches' FROM account_groups WHERE group_code = 'EQT_OWN'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4020', 'Design & Artwork Service Income', 'ডিজাইন ও আর্টওয়ার্ক সেবা আয়', 'revenue', 'credit', 1, 0, 1, 'Graphic design, layout, prepress, and custom artwork charges' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4030', 'Finishing & Binding Income', 'ফিনিশিং ও বাঁধাই আয়', 'revenue', 'credit', 1, 0, 1, 'Lamination, die-cutting, foil stamping, and binding charges' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4040', 'Delivery Charge Recovery Income', 'ডেলিভারি চার্জ আয়', 'revenue', 'credit', 1, 0, 1, 'Billed shipping, courier, and rider delivery charges' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4050', 'Sales Discounts & Allowances', 'বিক্রয় বাট্টা ও ছাড়', 'revenue', 'debit', 1, 0, 1, 'Contra-revenue account for invoice discounts, coupons, and credit allowances' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4060', 'Sales Returns & Credit Allowances', 'বিক্রয় ফেরত ও ক্রেডিট নোট', 'revenue', 'debit', 1, 0, 1, 'Contra-revenue account for customer credit notes and sales reversals' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '4090', 'Scrap & Other Operating Income', 'স্ক্র্যাপ ও অন্যান্য আয়', 'revenue', 'credit', 1, 0, 1, 'Waste paper/plate scrap sales and miscellaneous operating income' FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5020', 'Production Labor & Press Operator Cost', 'প্রোডাকশন শ্রম ও অপারেটর ব্যয়', 'cogs', 'debit', 1, 0, 1, 'Direct press operator and finishing labor allocated to production jobs' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5030', 'Outsourced Printing & Finishing Cost', 'আউটসোর্সড প্রিন্টিং ও ফিনিশিং ব্যয়', 'cogs', 'debit', 1, 0, 1, 'Subcontracted UV, lamination, die-cutting, or third-party press charges' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5040', 'Production Overhead Applied', 'প্রোডাকশন ওভারহেড', 'cogs', 'debit', 1, 0, 1, 'Allocated press power, plates, and indirect manufacturing overhead' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5050', 'Abnormal Wastage & Spoilage Expense', 'অতিরিক্ত অপচয় ও নষ্ট ব্যয়', 'cogs', 'debit', 1, 0, 1, 'Unplanned paper spoilage, reprint defects, and inventory wastage' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5060', 'Inventory Adjustment & Shrinkage', 'ইনভেন্টরি সমন্বয় ও ঘাটতি', 'cogs', 'debit', 1, 0, 1, 'Cycle count variance, damage write-off, and stock shrinkage net impact' FROM account_groups WHERE group_code = 'EXP_DIRECT'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5110', 'Staff Salaries & Wages', 'কর্মচারী বেতন ও ভাতা', 'expense', 'debit', 1, 0, 1, 'Administrative, sales, and support payroll expense' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5120', 'Press Rent & Utilities', 'ভাড়া ও ইউটিলিটি বিল', 'expense', 'debit', 1, 0, 1, 'Press floor rent, electricity, water, and internet expenses' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5130', 'Machine Maintenance & Repairs', 'মেশিন মেরামত ও রক্ষণাবেক্ষণ', 'expense', 'debit', 1, 0, 1, 'Press servicing, rollers, knives, and preventive maintenance' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5140', 'Delivery, Courier & Transport Expense', 'ডেলিভারি, কুরিয়ার ও পরিবহন ব্যয়', 'expense', 'debit', 1, 0, 1, 'Outbound courier fees, local transport, and fuel' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5150', 'Bank, MFS & Gateway Fees', 'ব্যাংক, এমএফএস ও গেটওয়ে চার্জ', 'expense', 'debit', 1, 0, 1, 'Payment gateway MDR, bKash/Nagad cash-out fees, and bank charges' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5160', 'Marketing & Administrative Expenses', 'মার্কেটিং ও প্রশাসনিক ব্যয়', 'expense', 'debit', 1, 0, 1, 'Advertising, stationery, communication, and office expenses' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, normal_balance, is_posting_allowed, is_control_account, is_system_account, description)
SELECT id, '5170', 'Loan Interest & Finance Charges', 'ঋণের সুদ ও ফিন্যান্স চার্জ', 'expense', 'debit', 1, 0, 1, 'Interest expense on business and equipment loans' FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn), normal_balance = VALUES(normal_balance);

-- Link expense categories cleanly to specific GL accounts
UPDATE expense_categories ec JOIN accounts a ON a.account_code = '5120' SET ec.default_account_id = a.id WHERE ec.code IN ('electricity', 'rent');
UPDATE expense_categories ec JOIN accounts a ON a.account_code = '5110' SET ec.default_account_id = a.id WHERE ec.code = 'employee_salary';
UPDATE expense_categories ec JOIN accounts a ON a.account_code = '5130' SET ec.default_account_id = a.id WHERE ec.code = 'machine_maintenance';
UPDATE expense_categories ec JOIN accounts a ON a.account_code = '5140' SET ec.default_account_id = a.id WHERE ec.code = 'transportation';

-- 3. Income Categories (Taxonomy only)
INSERT INTO income_categories (code, name_en, name_bn, default_account_id, is_active)
SELECT 'design_fee', 'Design & Prepress Service Fee', 'ডিজাইন ও প্রিপ্রেস চার্জ', id, 1 FROM accounts WHERE account_code = '4020'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO income_categories (code, name_en, name_bn, default_account_id, is_active)
SELECT 'scrap_sale', 'Paper & Plate Scrap Sale', 'কাগজ ও প্লেট স্ক্র্যাপ বিক্রয়', id, 1 FROM accounts WHERE account_code = '4090'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO income_categories (code, name_en, name_bn, default_account_id, is_active)
SELECT 'other_income', 'Other Operating Income', 'অন্যান্য পরিচালন আয়', id, 1 FROM accounts WHERE account_code = '4090'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

-- 4. Default Payment Accounts linked to GL (all 0.00 balances, masked placeholders only, NO fake credentials)
INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-CASH-MAIN', 'cash_counter', 'Main Press Cash Counter', 'প্রধান প্রেস ক্যাশ কাউন্টার', 'Cash Counter', 'COUNTER-01', pm.id, a.id,
  'Pay cash directly at ColorLab Printers counter, Laksam Bypass, Cumilla.',
  'কালারল্যাব প্রিন্টার্স কাউন্টার, লাকসাম বাইপাস, কুমিল্লায় সরাসরি নগদ পরিশোধ করুন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'cash' WHERE a.account_code = '1010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-BANK-MAIN', 'bank', 'Primary Business Bank Account', 'প্রাথমিক ব্যবসায়িক ব্যাংক হিসাব', 'Configure Bank Name in Accounting Settings', 'Configure Bank Account', pm.id, a.id,
  'Bank account details appear once configured by finance administrator. Submit deposit slip or NPSB/BEFTN reference after transfer.',
  'ফিন্যান্স অ্যাডমিন কনফিগার করলে ব্যাংক তথ্য প্রদর্শিত হবে। ট্রান্সফারের পর ডিপোজিট স্লিপ বা রেফারেন্স জমা দিন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'bank_transfer' WHERE a.account_code = '1020'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-BKASH-MAIN', 'mobile_wallet', 'bKash Merchant Account', 'বিকাশ মার্চেন্ট অ্যাকাউন্ট', 'bKash', 'Configure bKash Number', pm.id, a.id,
  'Use bKash Payment / Send Money as instructed by ColorLab Printers and enter your TrxID.',
  'নির্দেশনা অনুযায়ী বিকাশ পেমেন্ট করে আপনার TrxID নম্বর জমা দিন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'bkash' WHERE a.account_code = '1030'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-NAGAD-MAIN', 'mobile_wallet', 'Nagad Merchant Account', 'নগদ মার্চেন্ট অ্যাকাউন্ট', 'Nagad', 'Configure Nagad Number', pm.id, a.id,
  'Use Nagad Payment as instructed by ColorLab Printers and submit your transaction reference.',
  'নির্দেশনা অনুযায়ী নগদ পেমেন্ট করে ট্রানজেকশন রেফারেন্স জমা দিন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'nagad' WHERE a.account_code = '1040'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, payment_method_id, gl_account_id, public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active)
SELECT 'PA-ROCKET-MAIN', 'mobile_wallet', 'Rocket Merchant Account', 'রকেট অ্যাকাউন্ট', 'Rocket', 'Configure Rocket Number', pm.id, a.id,
  'Use Rocket Payment as instructed by ColorLab Printers and submit your transaction ID.',
  'নির্দেশনা অনুযায়ী রকেট পেমেন্ট করে ট্রানজেকশন আইডি জমা দিন।', 1, 1, 1
FROM accounts a LEFT JOIN payment_methods pm ON pm.method_key = 'rocket' WHERE a.account_code = '1050'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO payment_accounts (account_code, account_type, name_en, name_bn, provider_name, account_number_masked, gl_account_id, is_default, is_customer_visible, is_active)
SELECT 'PA-GW-COD', 'cod_clearing', 'Gateway & COD Clearing Account', 'গেটওয়ে ও সিওডি ক্লিয়ারিং অ্যাকাউন্ট', 'Clearing', 'CLEARING-01', id, 1, 0, 1
FROM accounts WHERE account_code = '1060'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

-- 5. Unconfigured Payment Gateway Foundations (credentials stay in server env)
INSERT INTO payment_gateway_configs (provider_key, display_name, environment, is_enabled, settlement_account_id, fee_expense_account_id, credentials_status)
SELECT 'sslcommerz', 'SSLCommerz Bangladesh Gateway', 'sandbox', 0, pa.id, fee.id, 'unconfigured'
FROM payment_accounts pa JOIN accounts fee ON fee.account_code = '5150' WHERE pa.account_code = 'PA-GW-COD'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name);

INSERT INTO payment_gateway_configs (provider_key, display_name, environment, is_enabled, settlement_account_id, fee_expense_account_id, credentials_status)
SELECT 'bkash', 'bKash Tokenized Checkout API', 'sandbox', 0, pa.id, fee.id, 'unconfigured'
FROM payment_accounts pa JOIN accounts fee ON fee.account_code = '5150' WHERE pa.account_code = 'PA-BKASH-MAIN'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name);

INSERT INTO payment_gateway_configs (provider_key, display_name, environment, is_enabled, settlement_account_id, fee_expense_account_id, credentials_status)
SELECT 'nagad', 'Nagad Online Payment API', 'sandbox', 0, pa.id, fee.id, 'unconfigured'
FROM payment_accounts pa JOIN accounts fee ON fee.account_code = '5150' WHERE pa.account_code = 'PA-NAGAD-MAIN'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name);

-- 6. Configurable Accounting Event Mappings (Zero hardcoded business magic; editable via Admin ERP)
INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'customer_advance_received', 'payment_management', 'Customer Advance / Deposit Received', 'কাস্টমার অগ্রিম গ্রহণ', c.id, adv.id, NULL, NULL, 1, 0, NULL, 'Dr Payment Account / Cr Customer Advances Liability'
FROM accounts c JOIN accounts adv ON adv.account_code = '2020' WHERE c.account_code = '1010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'sales_invoice_issued', 'accounting', 'Sales Invoice Issued (Revenue & AR)', 'বিক্রয় ইনভয়েস ইস্যু', ar.id, rev.id, tax.id, del.id, 1, 1, 'revenue_recognition_trigger', 'Dr AR / Cr Sales Revenue, Output Tax & Delivery Recovery'
FROM accounts ar JOIN accounts rev ON rev.account_code = '4010' JOIN accounts tax ON tax.account_code = '2040' JOIN accounts del ON del.account_code = '4040' WHERE ar.account_code = '1100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'customer_invoice_payment', 'payment_management', 'Customer Payment Against Receivable / Invoice', 'ইনভয়েসের বিপরীতে পেমেন্ট', c.id, ar.id, NULL, adv.id, 1, 0, NULL, 'Dr Payment Account (or Advance) / Cr Accounts Receivable'
FROM accounts c JOIN accounts ar ON ar.account_code = '1100' JOIN accounts adv ON adv.account_code = '2020' WHERE c.account_code = '1010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'customer_credit_note_posted', 'accounting', 'Customer Credit Note Issued', 'কাস্টমার ক্রেডিট নোট পোস্টিং', ret.id, ar.id, tax.id, NULL, 1, 0, NULL, 'Dr Sales Returns & Allowances (+ Output Tax) / Cr Accounts Receivable'
FROM accounts ret JOIN accounts ar ON ar.account_code = '1100' JOIN accounts tax ON tax.account_code = '2040' WHERE ret.account_code = '4060'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'customer_refund_completed', 'payment_management', 'Customer Refund Completed', 'কাস্টমার রিফান্ড সম্পন্ন', adv.id, c.id, NULL, refp.id, 1, 0, NULL, 'Dr Customer Advance / AR or Refund Payable / Cr Cash or Bank Account'
FROM accounts adv JOIN accounts c ON c.account_code = '1010' JOIN accounts refp ON refp.account_code = '2060' WHERE adv.account_code = '2020'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'goods_receipt_posted', 'purchase_management', 'Goods Receipt Posted (Inventory / GRNI)', 'পণ্য গ্রহণ (জিআরএন) পোস্টিং', inv.id, grni.id, NULL, NULL, 1, 1, 'inventory_valuation_method', 'Dr Inventory Asset / Cr GRNI Accrued Purchases at landed cost'
FROM accounts inv JOIN accounts grni ON grni.account_code = '2030' WHERE inv.account_code = '1200'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'supplier_invoice_approved', 'purchase_management', 'Supplier Invoice Matched & Approved', 'সাপ্লায়ার ইনভয়েস অনুমোদন', grni.id, ap.id, itax.id, cogs.id, 1, 0, NULL, 'Dr GRNI (+ Input Tax / Direct Cost for services) / Cr Accounts Payable'
FROM accounts grni JOIN accounts ap ON ap.account_code = '2010' JOIN accounts itax ON itax.account_code = '1320' JOIN accounts cogs ON cogs.account_code = '5010' WHERE grni.account_code = '2030'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'supplier_payment_posted', 'accounting', 'Supplier Payment / Advance Disbursed', 'সাপ্লায়ার পেমেন্ট প্রদান', ap.id, c.id, NULL, sadv.id, 1, 0, NULL, 'Dr Accounts Payable (or Supplier Advances) / Cr Cash or Bank Account'
FROM accounts ap JOIN accounts c ON c.account_code = '1020' JOIN accounts sadv ON sadv.account_code = '1310' WHERE ap.account_code = '2010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'purchase_return_debit_note', 'purchase_management', 'Purchase Return & Supplier Debit Note', 'ক্রয় ফেরত ও ডেবিট নোট', ap.id, inv.id, NULL, NULL, 1, 0, NULL, 'Dr Accounts Payable / Cr Inventory Asset at returned cost'
FROM accounts ap JOIN accounts inv ON inv.account_code = '1200' WHERE ap.account_code = '2010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'production_material_issued', 'production_management', 'Production Material Issued to WIP', 'প্রোডাকশনে ম্যাটেরিয়াল ইস্যু (WIP)', wip.id, inv.id, NULL, NULL, 1, 1, 'inventory_valuation_method', 'Dr Work-In-Progress (WIP) / Cr Inventory Asset'
FROM accounts wip JOIN accounts inv ON inv.account_code = '1200' WHERE wip.account_code = '1230'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'production_material_returned', 'production_management', 'Production Material Returned to Store', 'প্রোডাকশন থেকে ম্যাটেরিয়াল ফেরত', inv.id, wip.id, NULL, NULL, 1, 0, NULL, 'Dr Inventory Asset / Cr Work-In-Progress (WIP)'
FROM accounts inv JOIN accounts wip ON wip.account_code = '1230' WHERE inv.account_code = '1200'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'production_wastage_posted', 'production_management', 'Production Spoilage & Wastage Recorded', 'প্রোডাকশন অপচয় ও নষ্ট পোস্টিং', wst.id, inv.id, NULL, wip.id, 1, 0, NULL, 'Dr Abnormal Wastage Expense / Cr Inventory Asset or WIP'
FROM accounts wst JOIN accounts inv ON inv.account_code = '1200' JOIN accounts wip ON wip.account_code = '1230' WHERE wst.account_code = '5050'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'production_finished_goods_completed', 'production_management', 'Finished Goods Completed from WIP', 'উৎপাদন সমাপ্ত (Finished Goods)', fg.id, wip.id, NULL, NULL, 1, 0, NULL, 'Dr Finished Printed Goods / Cr Work-In-Progress (WIP)'
FROM accounts fg JOIN accounts wip ON wip.account_code = '1230' WHERE fg.account_code = '1240'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'cogs_recognized', 'accounting', 'Cost of Goods Sold (COGS) Recognition', 'বিক্রীত পণ্যের ব্যয় (COGS)', cogs.id, fg.id, NULL, wip.id, 1, 1, 'cogs_recognition_trigger', 'Dr Direct Cost (COGS) / Cr Finished Goods or WIP'
FROM accounts cogs JOIN accounts fg ON fg.account_code = '1240' JOIN accounts wip ON wip.account_code = '1230' WHERE cogs.account_code = '5010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'inventory_adjustment_posted', 'inventory_management', 'Approved Inventory Adjustment & Variance', 'ইনভেন্টরি সমন্বয় ও ঘাটতি', adj.id, inv.id, NULL, NULL, 1, 0, NULL, 'Dr/Cr Inventory Adjustment Variance vs Inventory Asset'
FROM accounts adj JOIN accounts inv ON inv.account_code = '1200' WHERE adj.account_code = '5060'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounting_event_mappings (event_key, module_key, name_en, name_bn, debit_account_id, credit_account_id, tax_account_id, clearing_account_id, is_auto_post_enabled, requires_policy_config, policy_setting_key, notes)
SELECT 'cod_settlement_received', 'delivery_management', 'COD Collection & Courier Settlement (Phase 13 Hook)', 'সিওডি ও কুরিয়ার সেটেলমেন্ট', c.id, cod.id, NULL, fee.id, 1, 0, NULL, 'Dr Bank/Cash (+ Gateway/Courier Fee) / Cr COD Clearing or Accounts Receivable'
FROM accounts c JOIN accounts cod ON cod.account_code = '1060' JOIN accounts fee ON fee.account_code = '5140' WHERE c.account_code = '1020'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

-- 7. Phase 12 Document Sequences (CLP-* standard, preserves customized prefixes)
INSERT IGNORE INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('invoice', 'CLP-INV-', 2026, 0, 6),
  ('proforma_invoice', 'CLP-PI-', 2026, 0, 6),
  ('payment_receipt', 'CLP-RCP-', 2026, 0, 6),
  ('payment', 'CLP-PAY-', 2026, 0, 6),
  ('journal_entry', 'CLP-JV-', 2026, 0, 6),
  ('receipt_voucher', 'CLP-RV-', 2026, 0, 6),
  ('payment_voucher', 'CLP-PV-', 2026, 0, 6),
  ('contra_voucher', 'CLP-CV-', 2026, 0, 6),
  ('credit_note', 'CLP-CN-', 2026, 0, 6),
  ('debit_note', 'CLP-DN-', 2026, 0, 6),
  ('expense', 'CLP-EXP-', 2026, 0, 6),
  ('income', 'CLP-INC-', 2026, 0, 6),
  ('payment_refund', 'CLP-REF-', 2026, 0, 6),
  ('purchase_payment', 'CLP-PPY-', 2026, 0, 6),
  ('opening_balance', 'CLP-OB-', 2026, 0, 6),
  ('cash_register', 'CLP-REG-', 2026, 0, 6),
  ('bank_reconciliation', 'CLP-REC-', 2026, 0, 6);

-- 8. Honest Configurable Accounting & Financial Policies (no fabricated rates or tax IDs; preserves customized values)
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('accounting', 'fiscal_year_start_month', '7', 'number', 0),
  ('accounting', 'revenue_recognition_trigger', 'on_invoice_issue', 'string', 0),
  ('accounting', 'cogs_recognition_trigger', 'on_production_completion', 'string', 0),
  ('accounting', 'require_journal_approval', '0', 'boolean', 0),
  ('accounting', 'journal_approval_threshold_bdt', '50000', 'number', 0),
  ('accounting', 'expense_approval_threshold_bdt', '10000', 'number', 0),
  ('accounting', 'refund_requires_dual_approval', '1', 'boolean', 0),
  ('accounting', 'backdated_posting_days_limit', '30', 'number', 0),
  ('accounting', 'vat_bin_number', '', 'string', 1),
  ('accounting', 'tin_number', '', 'string', 1),
  ('accounting', 'invoice_number_prefix', 'CLP-INV-', 'string', 0),
  ('accounting', 'proforma_invoice_prefix', 'CLP-PI-', 'string', 0),
  ('accounting', 'receipt_number_prefix', 'CLP-RCP-', 'string', 0),
  ('accounting', 'payment_number_prefix', 'CLP-PAY-', 'string', 0),
  ('accounting', 'journal_entry_prefix', 'CLP-JV-', 'string', 0),
  ('accounting', 'receipt_voucher_prefix', 'CLP-RV-', 'string', 0),
  ('accounting', 'payment_voucher_prefix', 'CLP-PV-', 'string', 0),
  ('accounting', 'contra_voucher_prefix', 'CLP-CV-', 'string', 0),
  ('accounting', 'credit_note_prefix', 'CLP-CN-', 'string', 0),
  ('accounting', 'debit_note_prefix', 'CLP-DN-', 'string', 0),
  ('accounting', 'expense_number_prefix', 'CLP-EXP-', 'string', 0),
  ('accounting', 'income_number_prefix', 'CLP-INC-', 'string', 0),
  ('accounting', 'refund_number_prefix', 'CLP-REF-', 'string', 0),
  ('accounting', 'purchase_payment_prefix', 'CLP-PPY-', 'string', 0),
  ('accounting', 'opening_balance_prefix', 'CLP-OB-', 'string', 0),
  ('accounting', 'cash_register_prefix', 'CLP-REG-', 'string', 0),
  ('accounting', 'bank_reconciliation_prefix', 'CLP-REC-', 'string', 0)
ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group);

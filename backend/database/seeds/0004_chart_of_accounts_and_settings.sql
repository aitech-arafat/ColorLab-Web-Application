-- 0004_chart_of_accounts_and_settings.sql
-- Essential Baseline Seeder: Proposed Configurable Chart of Accounts, Expense Categories, Localization, Currency, Sequences & Settings
-- Note: Account codes and expense categories are configurable proposed baseline defaults with 0.00 balances.

INSERT INTO account_types (type_key, name_en, name_bn, normal_balance) VALUES
  ('asset', 'Asset', 'সম্পদ', 'debit'),
  ('liability', 'Liability', 'দায়', 'credit'),
  ('equity', 'Equity', 'মূলধন', 'credit'),
  ('income', 'Income', 'আয়', 'credit'),
  ('expense', 'Expense', 'ব্যয়', 'debit')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  normal_balance = VALUES(normal_balance);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'AST_CURR', 'Current Assets', 'চলতি সম্পদ' FROM account_types WHERE type_key = 'asset'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'LIA_CURR', 'Current Liabilities', 'চলতি দায়' FROM account_types WHERE type_key = 'liability'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'EQT_OWN', 'Owner Equity', 'মালিকানা মূলধন' FROM account_types WHERE type_key = 'equity'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'INC_OP', 'Operating Revenue', 'পরিচালন আয়' FROM account_types WHERE type_key = 'income'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO account_groups (account_type_id, group_code, name_en, name_bn)
SELECT id, 'EXP_OP', 'Operating & Direct Expenses', 'পরিচালন ও প্রত্যক্ষ ব্যয়' FROM account_types WHERE type_key = 'expense'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '1010', 'Cash in Hand', 'হাতে নগদ', 'cash', 1 FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '1020', 'Bank Account', 'ব্যাংক হিসাব', 'bank', 1 FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '1100', 'Accounts Receivable (Customers)', 'কাস্টমার প্রাপ্য হিসাব', 'receivable', 1 FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '1200', 'Inventory Asset', 'ইনভেন্টরি সম্পদ', 'inventory', 1 FROM account_groups WHERE group_code = 'AST_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '2010', 'Accounts Payable (Suppliers)', 'সাপ্লায়ার প্রদেয় হিসাব', 'payable', 1 FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '2020', 'Customer Advances & Deposits', 'কাস্টমার অগ্রিম জমা', 'general', 1 FROM account_groups WHERE group_code = 'LIA_CURR'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '3010', 'Owner Capital', 'মালিকের মূলধন', 'equity', 1 FROM account_groups WHERE group_code = 'EQT_OWN'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '4010', 'Printing Sales Revenue', 'প্রিন্টিং বিক্রয় আয়', 'revenue', 1 FROM account_groups WHERE group_code = 'INC_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '5010', 'Direct Paper & Print Cost', 'প্রত্যক্ষ কাগজ ও প্রিন্ট ব্যয়', 'cogs', 1 FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO accounts (account_group_id, account_code, name_en, name_bn, account_subtype, is_system_account)
SELECT id, '5100', 'General Operating Expenses', 'সাধারণ পরিচালন ব্যয়', 'expense', 1 FROM account_groups WHERE group_code = 'EXP_OP'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'paper_purchase', 'Paper Purchase', 'কাগজ ক্রয়', id FROM accounts WHERE account_code = '5010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'ink_purchase', 'Ink Purchase', 'কালি ক্রয়', id FROM accounts WHERE account_code = '5010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'electricity', 'Electricity', 'বিদ্যুৎ বিল', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'employee_salary', 'Employee Salary', 'কর্মচারী বেতন', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'rent', 'Rent', 'ভাড়া', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'machine_maintenance', 'Machine Maintenance', 'মেশিন মেরামত ও রক্ষণাবেক্ষণ', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'transportation', 'Transportation', 'পরিবহন খরচ', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'packaging', 'Packaging', 'প্যাকেজিং খরচ', id FROM accounts WHERE account_code = '5010'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO expense_categories (code, name_en, name_bn, default_account_id)
SELECT 'other_expenses', 'Other Expenses', 'অন্যান্য ব্যয়', id FROM accounts WHERE account_code = '5100'
ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_bn = VALUES(name_bn);

INSERT INTO localization_settings (language_code, language_name, native_name, is_default, is_active) VALUES
  ('en', 'English', 'English', 1, 1),
  ('bn', 'Bengali', 'বাংলা', 0, 1)
ON DUPLICATE KEY UPDATE language_name = VALUES(language_name), native_name = VALUES(native_name);

INSERT INTO currency_settings (currency_code, currency_name, symbol, decimal_places, is_default) VALUES
  ('BDT', 'Bangladeshi Taka', '৳', 2, 1)
ON DUPLICATE KEY UPDATE currency_name = VALUES(currency_name), symbol = VALUES(symbol);

INSERT INTO invoice_settings (id, invoice_prefix, footer_note_en, footer_note_bn, show_business_logo, default_due_days) VALUES
  (1, 'INV-', 'Thank you for printing with ColorLab Printers.', 'ColorLab Printers-এর সাথে থাকার জন্য ধন্যবাদ।', 1, 0)
ON DUPLICATE KEY UPDATE invoice_prefix = VALUES(invoice_prefix);

INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('order', 'ORD-', 2026, 0, 6),
  ('quote', 'QT-', 2026, 0, 6),
  ('invoice', 'INV-', 2026, 0, 6),
  ('job_card', 'JOB-', 2026, 0, 6),
  ('purchase_order', 'PO-', 2026, 0, 6),
  ('goods_receipt', 'GRN-', 2026, 0, 6),
  ('journal_entry', 'JE-', 2026, 0, 6),
  ('payment', 'PAY-', 2026, 0, 6),
  ('shipment', 'SHP-', 2026, 0, 6),
  ('stock_movement', 'STK-', 2026, 0, 6),
  ('expense', 'EXP-', 2026, 0, 6),
  ('income', 'INC-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

INSERT INTO feature_flags (flag_key, is_enabled, description) VALUES
  ('guest_checkout_enabled', 0, 'Allow guest checkout when explicitly enabled by administrator'),
  ('public_registration_enabled', 1, 'Allow customer self-registration on public storefront'),
  ('manual_quote_requests_enabled', 1, 'Allow customers to submit custom quotation requests')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('business', 'business_name', 'ColorLab Printers', 'string', 1),
  ('business', 'website_title', 'ColorLab Printers', 'string', 1),
  ('business', 'business_address', 'Laksam Bypass, Cumilla, Bangladesh', 'string', 1),
  ('business', 'business_phone', '01575820538', 'string', 1),
  ('business', 'business_website', 'https://colorlabprinters.com', 'string', 1),
  ('localization', 'default_language', 'en', 'string', 1),
  ('localization', 'default_currency', 'BDT', 'string', 1),
  ('localization', 'currency_symbol', '৳', 'string', 1),
  ('localization', 'default_timezone', 'Asia/Dhaka', 'string', 1),
  ('localization', 'storage_timezone', 'UTC', 'string', 0)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

INSERT INTO system_info (info_key, info_value) VALUES
  ('app_name', 'ColorLab Printers'),
  ('schema_version', '0017'),
  ('blueprint_phase', 'Phase 02')
ON DUPLICATE KEY UPDATE info_value = VALUES(info_value);

-- 0009_phase08_artwork_permissions.sql
-- Phase 08: Granular Artwork Management, Design Request, Prepress & Production Release Permissions
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake artwork requests, files, designers, or approvals.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('artwork.view_all', 'artwork_management', 'View All Artwork & Design Requests', 'সব আর্টওয়ার্ক ও ডিজাইন দেখা', 'Inspect all customer artwork requests, versions, and briefs across orders'),
  ('artwork.assign', 'artwork_management', 'Assign & Reassign Designers', 'ডিজাইনার বরাদ্দ ও পরিবর্তন', 'Assign designers, set priorities, and update artwork deadlines'),
  ('artwork.design_requests_manage', 'artwork_management', 'Manage Design Requests', 'ডিজাইন অনুরোধ পরিচালনা', 'Review, triage, and coordinate professional design service requests'),
  ('artwork.prepress_review', 'artwork_management', 'Perform Prepress Reviews', 'প্রি-প্রেস চেকলিস্ট পর্যালোচনা', 'Record technical prepress dimensions, bleed, resolution, and correction checks'),
  ('artwork.submit_proof', 'artwork_management', 'Submit & Withdraw Artwork Proofs', 'প্রুফ জমা ও প্রত্যাহার', 'Upload customer-facing artwork proofs and manage version visibility'),
  ('artwork.manage_revisions', 'artwork_management', 'Manage Artwork Revisions', 'আর্টওয়ার্ক রিভিশন পরিচালনা', 'Review, accept, and resolve customer revision requests'),
  ('artwork.record_customer_approval', 'artwork_management', 'Record Staff-Assisted Customer Approval', 'গ্রাহকের অনুমোদন রেকর্ড করা', 'Record verifiable external customer artwork approval via authorized channels'),
  ('artwork.manage_production', 'artwork_management', 'Prepare & Release Production Artwork', 'প্রোডাকশন ফাইল ও রিলিজ পরিচালনা', 'Prepare final production-ready files and evaluate/release artwork for production'),
  ('artwork.view_history', 'artwork_management', 'View Artwork Audit History', 'আর্টওয়ার্ক ইতিহাস দেখা', 'Inspect append-only artwork stage transitions and security access history'),
  ('artwork.manage_storage', 'artwork_management', 'Manage Private Artwork Storage', 'আর্টওয়ার্ক স্টোরেজ পরিচালনা', 'Quarantine, archive, and clean up orphaned or expired temporary artwork uploads')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full artwork operational and governance permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.view_all', 'artwork.assign', 'artwork.design_requests_manage',
  'artwork.prepress_review', 'artwork.submit_proof', 'artwork.manage_revisions',
  'artwork.record_customer_approval', 'artwork.manage_production',
  'artwork.view_history', 'artwork.manage_storage'
) WHERE r.role_key = 'admin';

-- Manager receives full oversight, assignment, revision, and external approval recording
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.view_all', 'artwork.assign', 'artwork.design_requests_manage',
  'artwork.manage_revisions', 'artwork.record_customer_approval', 'artwork.view_history'
) WHERE r.role_key = 'manager';

-- Designer receives scoped assignment access (never view_all or manage_storage)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.prepress_review', 'artwork.submit_proof', 'artwork.manage_revisions',
  'artwork.manage_production', 'artwork.view_history'
) WHERE r.role_key = 'designer';

-- Sales Executive can inspect artwork & record verified phone/WhatsApp/in-person customer confirmations
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.view_all', 'artwork.design_requests_manage', 'artwork.record_customer_approval', 'artwork.view_history'
) WHERE r.role_key = 'sales_executive';

-- Production Manager inspects readiness, prepress checks & releases approved production packages
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'artwork.view_all', 'artwork.prepress_review', 'artwork.manage_production', 'artwork.view_history'
) WHERE r.role_key = 'production_manager';

-- Artwork sequence key (CLP-ART-)
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('artwork', 'CLP-ART-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

-- Configurable Phase 08 artwork settings
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('artwork', 'artwork_number_prefix', 'CLP-ART-', 'string', 0),
  ('artwork', 'artwork_max_file_bytes', '26214400', 'number', 1),
  ('artwork', 'artwork_max_files_per_upload', '5', 'number', 1),
  ('artwork', 'artwork_max_files_per_request', '25', 'number', 0),
  ('artwork', 'artwork_max_storage_per_order_bytes', '104857600', 'number', 0),
  ('artwork', 'artwork_default_included_revisions', '2', 'number', 1),
  ('artwork', 'artwork_temp_upload_ttl_hours', '24', 'number', 0),
  ('artwork', 'artwork_approval_statement_version', 'v1.0', 'string', 1)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

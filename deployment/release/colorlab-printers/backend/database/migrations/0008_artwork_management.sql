-- 0008_artwork_management.sql
-- Module 08: Artwork Files, Versioning & Approval Workflow

CREATE TABLE IF NOT EXISTS artwork_stages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  stage_key VARCHAR(48) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_artwork_stages_key (stage_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS design_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  assigned_designer_id BIGINT UNSIGNED NULL,
  current_stage_key VARCHAR(48) NOT NULL DEFAULT 'customer_upload',
  instructions TEXT NULL,
  due_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_design_req_order (order_id),
  KEY idx_design_req_designer (assigned_designer_id),
  CONSTRAINT fk_design_req_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_design_req_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_design_req_designer FOREIGN KEY (assigned_designer_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_design_req_stage FOREIGN KEY (current_stage_key) REFERENCES artwork_stages (stage_key) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_files (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NULL,
  design_request_id BIGINT UNSIGNED NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  file_role ENUM('customer_original', 'designer_revision', 'print_ready_master', 'proof_preview') NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  storage_disk VARCHAR(40) NOT NULL DEFAULT 'private_local',
  storage_relative_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  version_number INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_order_files_order (order_id),
  KEY idx_order_files_item (order_item_id),
  CONSTRAINT fk_order_files_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_order_files_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_order_files_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE SET NULL,
  CONSTRAINT fk_order_files_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_revision_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  order_file_id BIGINT UNSIGNED NULL,
  requested_by BIGINT UNSIGNED NULL,
  feedback_text TEXT NOT NULL,
  status ENUM('open', 'addressed', 'closed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  CONSTRAINT fk_art_rev_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_rev_file FOREIGN KEY (order_file_id) REFERENCES order_files (id) ON DELETE SET NULL,
  CONSTRAINT fk_art_rev_user FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_approvals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  order_file_id BIGINT UNSIGNED NOT NULL,
  approval_scope ENUM('customer_approval', 'production_approval') NOT NULL,
  decision ENUM('approved', 'changes_requested', 'rejected') NOT NULL,
  decided_by BIGINT UNSIGNED NULL,
  comments VARCHAR(500) NULL,
  decided_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_art_appr_req (design_request_id),
  CONSTRAINT fk_art_appr_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_appr_file FOREIGN KEY (order_file_id) REFERENCES order_files (id) ON DELETE RESTRICT,
  CONSTRAINT fk_art_appr_user FOREIGN KEY (decided_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS artwork_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_request_id BIGINT UNSIGNED NOT NULL,
  from_stage_key VARCHAR(48) NULL,
  to_stage_key VARCHAR(48) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_art_hist_req FOREIGN KEY (design_request_id) REFERENCES design_requests (id) ON DELETE CASCADE,
  CONSTRAINT fk_art_hist_from FOREIGN KEY (from_stage_key) REFERENCES artwork_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_art_hist_to FOREIGN KEY (to_stage_key) REFERENCES artwork_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_art_hist_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

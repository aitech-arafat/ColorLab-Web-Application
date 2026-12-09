-- 0011_production_management.sql
-- Module 10: Printing Production, Job Cards, 10 Stages, QC, Rework & Wastage

CREATE TABLE IF NOT EXISTS production_stages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  stage_key VARCHAR(48) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_bn VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_prod_stages_key (stage_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_jobs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  priority ENUM('normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
  status ENUM('queued', 'in_progress', 'on_hold', 'completed', 'cancelled') NOT NULL DEFAULT 'queued',
  due_date DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_prod_jobs_order (order_id),
  KEY idx_prod_jobs_status_due (status, due_date),
  CONSTRAINT fk_prod_jobs_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_jobs_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS job_cards (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_number VARCHAR(40) NOT NULL,
  production_job_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  machine_id BIGINT UNSIGNED NULL,
  current_stage_key VARCHAR(48) NOT NULL DEFAULT 'pre_press',
  assigned_to BIGINT UNSIGNED NULL,
  paper_spec_summary VARCHAR(255) NULL,
  printing_spec_summary VARCHAR(255) NULL,
  artwork_reference VARCHAR(255) NULL,
  quantity_target INT UNSIGNED NOT NULL,
  quantity_completed INT UNSIGNED NOT NULL DEFAULT 0,
  production_deadline DATETIME NULL,
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  internal_notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_job_cards_number (job_card_number),
  KEY idx_job_cards_stage (current_stage_key),
  KEY idx_job_cards_assigned (assigned_to),
  CONSTRAINT fk_job_cards_job FOREIGN KEY (production_job_id) REFERENCES production_jobs (id) ON DELETE RESTRICT,
  CONSTRAINT fk_job_cards_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_job_cards_item FOREIGN KEY (order_item_id) REFERENCES order_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_job_cards_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE SET NULL,
  CONSTRAINT fk_job_cards_stage FOREIGN KEY (current_stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_job_cards_assigned FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_tasks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  stage_key VARCHAR(48) NOT NULL,
  assigned_staff_id BIGINT UNSIGNED NULL,
  status ENUM('pending', 'in_progress', 'completed', 'blocked') NOT NULL DEFAULT 'pending',
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_prod_tasks_card (job_card_id),
  KEY idx_prod_tasks_staff (assigned_staff_id, status),
  CONSTRAINT fk_prod_tasks_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_tasks_stage FOREIGN KEY (stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_tasks_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_schedules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  machine_id BIGINT UNSIGNED NOT NULL,
  scheduled_start DATETIME NOT NULL,
  scheduled_end DATETIME NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_sched_machine (machine_id, scheduled_start),
  CONSTRAINT fk_prod_sched_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_sched_machine FOREIGN KEY (machine_id) REFERENCES printing_machines (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_sched_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_material_requirements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NOT NULL,
  planned_quantity DECIMAL(14,4) NOT NULL,
  consumed_quantity DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_prod_mat_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_mat_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  stage_key VARCHAR(48) NOT NULL,
  logged_by BIGINT UNSIGNED NULL,
  event_type VARCHAR(64) NOT NULL,
  message VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_prod_logs_card (job_card_id, created_at),
  CONSTRAINT fk_prod_logs_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_logs_stage FOREIGN KEY (stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_logs_user FOREIGN KEY (logged_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quality_control_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  inspector_id BIGINT UNSIGNED NULL,
  result ENUM('passed', 'failed', 'conditional') NOT NULL,
  defect_notes VARCHAR(500) NULL,
  inspected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_qc_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_qc_user FOREIGN KEY (inspector_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rework_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  qc_record_id BIGINT UNSIGNED NULL,
  reason VARCHAR(500) NOT NULL,
  status ENUM('open', 'in_progress', 'resolved') NOT NULL DEFAULT 'open',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  CONSTRAINT fk_rework_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_rework_qc FOREIGN KEY (qc_record_id) REFERENCES quality_control_records (id) ON DELETE SET NULL,
  CONSTRAINT fk_rework_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wastage_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  inventory_item_id BIGINT UNSIGNED NULL,
  wastage_quantity DECIMAL(14,4) NOT NULL,
  estimated_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  reason VARCHAR(500) NOT NULL,
  reported_by BIGINT UNSIGNED NULL,
  reported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wastage_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_wastage_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_wastage_user FOREIGN KEY (reported_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS production_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_card_id BIGINT UNSIGNED NOT NULL,
  from_stage_key VARCHAR(48) NULL,
  to_stage_key VARCHAR(48) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_prod_hist_card FOREIGN KEY (job_card_id) REFERENCES job_cards (id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_hist_from FOREIGN KEY (from_stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_hist_to FOREIGN KEY (to_stage_key) REFERENCES production_stages (stage_key) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_hist_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Namespaced reference migration: reference_badge_extension:0001
-- Non-production example; NOT executed automatically.
CREATE TABLE IF NOT EXISTS ext_reference_badges (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  badge_code VARCHAR(64) NOT NULL,
  label_en VARCHAR(120) NOT NULL,
  label_bn VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ext_ref_badge_code (badge_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

import 'dotenv/config';
import { z } from 'zod';
import {
  DEFAULT_ADMIN_BASE_PATH,
  validateAdminBasePath,
} from '../core/configuration/adminPath.js';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_URL: z.string().default('http://localhost:3000'),
  DB_HOST: z.string().trim().optional().default(''),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_NAME: z.string().trim().optional().default(''),
  DB_USER: z.string().trim().optional().default(''),
  DB_PASSWORD: z.string().optional().default(''),
  DB_POOL_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(3000),
  SESSION_SECRET: z.string().optional().default(''),
  INSTALL_SETUP_SECRET: z.string().optional().default(''),
  COOKIE_SECURE: z.enum(['auto', 'true', 'false']).default('auto'),
  SESSION_IDLE_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  SESSION_ABSOLUTE_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(12),
  REAUTH_TTL_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
  PASSWORD_MIN_LENGTH: z.coerce.number().int().min(8).max(64).default(8),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  MAX_FAILED_LOGIN_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  ACCOUNT_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  SMTP_HOST: z.string().trim().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_SECURE: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v !== 'false' && v !== '0'),
  SMTP_USER: z.string().trim().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  SMTP_FROM_EMAIL: z.string().trim().optional().default(''),
  SMTP_FROM_NAME: z.string().trim().optional().default('ColorLab Printers'),
  MEDIA_STORAGE_DIR: z.string().trim().optional().default('storage/media'),
  MEDIA_MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .min(102400)
    .max(20 * 1024 * 1024)
    .default(5 * 1024 * 1024),
  GUEST_CART_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  ORDER_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-ORD-'),
  QUOTE_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-QTN-'),
  ARTWORK_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-ART-'),
  PRIVATE_UPLOAD_DIR: z.string().trim().optional().default('storage/private'),
  MAX_QUOTE_ATTACHMENT_BYTES: z.coerce
    .number()
    .int()
    .min(102400)
    .max(25 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  ARTWORK_STORAGE_DIR: z.string().trim().optional().default('storage/private/artwork'),
  ARTWORK_MAX_FILE_BYTES: z.coerce
    .number()
    .int()
    .min(102400)
    .max(100 * 1024 * 1024)
    .default(25 * 1024 * 1024),
  ARTWORK_MAX_FILES_PER_UPLOAD: z.coerce.number().int().min(1).max(20).default(5),
  ARTWORK_MAX_FILES_PER_REQUEST: z.coerce.number().int().min(1).max(100).default(25),
  ARTWORK_MAX_STORAGE_PER_ORDER_BYTES: z.coerce
    .number()
    .int()
    .min(1024 * 1024)
    .max(1024 * 1024 * 1024)
    .default(100 * 1024 * 1024),
  ARTWORK_MAX_CONCURRENT_UPLOADS: z.coerce.number().int().min(1).max(10).default(3),
  ARTWORK_TEMP_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  CUSTOMER_CODE_PREFIX: z.string().trim().min(2).max(20).default('CLP-CUS-'),
  INQUIRY_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-INQ-'),
  SERVICE_ISSUE_PREFIX: z.string().trim().min(2).max(20).default('CLP-TKT-'),
  CUSTOMER_DOCUMENTS_DIR: z.string().trim().optional().default('storage/private/customer-documents'),
  CUSTOMER_DOC_MAX_BYTES: z.coerce
    .number()
    .int()
    .min(102400)
    .max(25 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  CUSTOMER_IMPORT_MAX_ROWS: z.coerce.number().int().min(10).max(2000).default(500),
  PRODUCTION_JOB_PREFIX: z.string().trim().min(2).max(20).default('CLP-JOB-'),
  JOB_CARD_PREFIX: z.string().trim().min(2).max(20).default('CLP-JC-'),
  QC_INSPECTION_PREFIX: z.string().trim().min(2).max(20).default('CLP-QC-'),
  REWORK_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-RWK-'),
  REPRINT_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-RPR-'),
  PRODUCTION_PACKAGE_PREFIX: z.string().trim().min(2).max(20).default('CLP-PKG-'),
  QC_EVIDENCE_DIR: z.string().trim().optional().default('storage/private/qc-evidence'),
  QC_EVIDENCE_MAX_BYTES: z.coerce
    .number()
    .int()
    .min(102400)
    .max(25 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  INVENTORY_ITEM_CODE_PREFIX: z.string().trim().min(2).max(20).default('CLP-ITEM-'),
  SUPPLIER_CODE_PREFIX: z.string().trim().min(2).max(20).default('CLP-SUP-'),
  PURCHASE_REQ_PREFIX: z.string().trim().min(2).max(20).default('CLP-PRQ-'),
  SUPPLIER_QUOTATION_PREFIX: z.string().trim().min(2).max(20).default('CLP-SQT-'),
  PO_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-PO-'),
  GRN_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-GRN-'),
  INV_MOVEMENT_PREFIX: z.string().trim().min(2).max(20).default('CLP-MOV-'),
  STOCK_COUNT_PREFIX: z.string().trim().min(2).max(20).default('CLP-CNT-'),
  TRANSFER_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-TRF-'),
  STOCK_ADJUSTMENT_PREFIX: z.string().trim().min(2).max(20).default('CLP-ADJ-'),
  MATERIAL_ISSUE_PREFIX: z.string().trim().min(2).max(20).default('CLP-MIS-'),
  MATERIAL_RETURN_PREFIX: z.string().trim().min(2).max(20).default('CLP-MRT-'),
  SUPPLIER_RETURN_PREFIX: z.string().trim().min(2).max(20).default('CLP-PRT-'),
  OPENING_STOCK_PREFIX: z.string().trim().min(2).max(20).default('CLP-OPN-'),
  FINISHED_GOODS_RECEIPT_PREFIX: z.string().trim().min(2).max(20).default('CLP-FGR-'),
  QUARANTINE_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-QRN-'),
  INVENTORY_DOCUMENTS_DIR: z.string().trim().optional().default('storage/private/inventory-documents'),
  INVENTORY_DOC_MAX_BYTES: z.coerce
    .number()
    .int()
    .min(102400)
    .max(25 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  INVENTORY_IMPORT_MAX_ROWS: z.coerce.number().int().min(10).max(2000).default(500),
  INVOICE_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-INV-'),
  PROFORMA_INVOICE_PREFIX: z.string().trim().min(2).max(20).default('CLP-PI-'),
  RECEIPT_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-RCP-'),
  PAYMENT_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-PAY-'),
  JOURNAL_ENTRY_PREFIX: z.string().trim().min(2).max(20).default('CLP-JV-'),
  RECEIPT_VOUCHER_PREFIX: z.string().trim().min(2).max(20).default('CLP-RV-'),
  PAYMENT_VOUCHER_PREFIX: z.string().trim().min(2).max(20).default('CLP-PV-'),
  CONTRA_VOUCHER_PREFIX: z.string().trim().min(2).max(20).default('CLP-CV-'),
  CREDIT_NOTE_PREFIX: z.string().trim().min(2).max(20).default('CLP-CN-'),
  DEBIT_NOTE_PREFIX: z.string().trim().min(2).max(20).default('CLP-DN-'),
  EXPENSE_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-EXP-'),
  INCOME_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-INC-'),
  REFUND_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-REF-'),
  PURCHASE_PAYMENT_PREFIX: z.string().trim().min(2).max(20).default('CLP-PPY-'),
  OPENING_BALANCE_PREFIX: z.string().trim().min(2).max(20).default('CLP-OB-'),
  CASH_REGISTER_PREFIX: z.string().trim().min(2).max(20).default('CLP-REG-'),
  BANK_RECON_PREFIX: z.string().trim().min(2).max(20).default('CLP-REC-'),
  PAYMENT_EVIDENCE_DIR: z.string().trim().optional().default('storage/private/payment-evidence'),
  PAYMENT_EVIDENCE_MAX_BYTES: z.coerce
    .number()
    .int()
    .min(102400)
    .max(25 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  FINANCIAL_DOCUMENTS_DIR: z.string().trim().optional().default('storage/private/financial-documents'),
  PAYMENT_WEBHOOK_SSLCOMMERZ_SECRET: z.string().optional().default(''),
  PAYMENT_WEBHOOK_BKASH_SECRET: z.string().optional().default(''),
  PAYMENT_WEBHOOK_NAGAD_SECRET: z.string().optional().default(''),
  SHIPMENT_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-SHP-'),
  DISPATCH_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-DSP-'),
  CHALLAN_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-DCH-'),
  MANIFEST_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-MNF-'),
  POD_NUMBER_PREFIX: z.string().trim().min(2).max(20).default('CLP-POD-'),
  COD_COLLECTION_PREFIX: z.string().trim().min(2).max(20).default('CLP-COD-'),
  COD_HANDOVER_PREFIX: z.string().trim().min(2).max(20).default('CLP-HND-'),
  COD_SETTLEMENT_PREFIX: z.string().trim().min(2).max(20).default('CLP-SET-'),
  DELIVERY_RETURN_PREFIX: z.string().trim().min(2).max(20).default('CLP-RTN-'),
  DELIVERY_INCIDENT_PREFIX: z.string().trim().min(2).max(20).default('CLP-DIN-'),
  DELIVERY_EVIDENCE_DIR: z.string().trim().optional().default('storage/private/delivery-evidence'),
  DELIVERY_EVIDENCE_MAX_BYTES: z.coerce
    .number()
    .int()
    .min(102400)
    .max(25 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  COURIER_WEBHOOK_SECRET_PATHAO: z.string().optional().default(''),
  COURIER_WEBHOOK_SECRET_STEADFAST: z.string().optional().default(''),
  COURIER_WEBHOOK_SECRET_REDX: z.string().optional().default(''),
  SETTINGS_ENCRYPTION_KEY: z.string().optional().default(''),
  SMS_PROVIDER: z.string().trim().optional().default(''),
  SMS_API_URL: z.string().trim().optional().default(''),
  SMS_API_KEY: z.string().optional().default(''),
  SMS_SENDER_ID: z.string().trim().optional().default(''),
  WHATSAPP_PROVIDER: z.string().trim().optional().default(''),
  WHATSAPP_API_URL: z.string().trim().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().trim().optional().default(''),
  WHATSAPP_DEFAULT_NUMBER: z.string().trim().optional().default('8801575820538'),
  NOTIFICATION_QUEUE_BATCH_SIZE: z.coerce.number().int().min(1).max(200).default(25),
  NOTIFICATION_QUEUE_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(4),
  NOTIFICATION_QUEUE_LEASE_SECONDS: z.coerce.number().int().min(15).max(600).default(120),
  BRANDING_STORAGE_DIR: z.string().trim().optional().default('storage/media/branding'),
  BRANDING_MAX_FILE_BYTES: z.coerce
    .number()
    .int()
    .min(65536)
    .max(5 * 1024 * 1024)
    .default(2 * 1024 * 1024),
  BACKUP_STORAGE_DIR: z.string().trim().optional().default('storage/private/backups'),
  MAINTENANCE_MODE_OVERRIDE: z.enum(['auto', 'true', 'false']).default('auto'),
  ADMIN_BASE_PATH: z.string().trim().optional().default(DEFAULT_ADMIN_BASE_PATH),
  MODULE_STORAGE_DIR: z.string().trim().optional().default('storage/private/modules'),
  MODULE_STAGING_DIR: z.string().trim().optional().default('storage/private/module-staging'),
  MODULE_MAX_PACKAGE_BYTES: z.coerce
    .number()
    .int()
    .min(65536)
    .max(50 * 1024 * 1024)
    .default(15 * 1024 * 1024),
  MODULE_TRUSTED_PUBLIC_KEYS: z.string().optional().default(''),
  MODULE_REQUIRE_SIGNATURE: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v !== 'false' && v !== '0'),
  THEME_STORAGE_DIR: z.string().trim().optional().default('storage/private/themes'),
  THEME_STAGING_DIR: z.string().trim().optional().default('storage/private/theme-staging'),
  THEME_MAX_PACKAGE_BYTES: z.coerce
    .number()
    .int()
    .min(65536)
    .max(50 * 1024 * 1024)
    .default(15 * 1024 * 1024),
  THEME_TRUSTED_PUBLIC_KEYS: z.string().optional().default(''),
  THEME_REQUIRE_SIGNATURE: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v !== 'false' && v !== '0'),
  THEME_PREVIEW_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  UPDATE_STORAGE_DIR: z.string().trim().optional().default('storage/private/updates'),
  UPDATE_STAGING_DIR: z.string().trim().optional().default('storage/private/update-staging'),
  UPDATE_RELEASES_DIR: z.string().trim().optional().default('storage/private/update-releases'),
  UPDATE_MAX_PACKAGE_BYTES: z.coerce
    .number()
    .int()
    .min(65536)
    .max(100 * 1024 * 1024)
    .default(25 * 1024 * 1024),
  UPDATE_TRUSTED_PUBLIC_KEYS: z.string().optional().default(''),
  UPDATE_REQUIRE_SIGNATURE: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v !== 'false' && v !== '0'),
  UPDATE_ALLOW_DEV_UNSIGNED: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v === 'true' || v === '1'),
  UPDATE_ALLOWED_REMOTE_HOSTS: z.string().optional().default(''),
  UPDATE_RELEASE_CHANNEL: z
    .enum(['stable', 'beta', 'alpha', 'prerelease', 'development'])
    .default('stable'),
  UPDATE_RESTART_MODE: z
    .enum(['manual_cpanel', 'passenger_tmp_restart', 'process_exit_managed'])
    .default('manual_cpanel'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const adminPathCheck = validateAdminBasePath(parsed.data.ADMIN_BASE_PATH);
if (!adminPathCheck.valid && adminPathCheck.warnings.length > 0 && parsed.data.NODE_ENV !== 'test') {
  console.warn('[ColorLab Printers] Configuration warning:', adminPathCheck.warnings.join(' '));
}

export const env = {
  ...parsed.data,
  ADMIN_BASE_PATH: adminPathCheck.normalized,
  ADMIN_BASE_PATH_WARNINGS: adminPathCheck.warnings,
};

export function isDatabaseConfigured(): boolean {
  return Boolean(env.DB_HOST && env.DB_NAME && env.DB_USER);
}

export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
}

export function isSmsConfigured(): boolean {
  return Boolean(env.SMS_PROVIDER && env.SMS_API_URL && env.SMS_API_KEY);
}

export function isWhatsAppApiConfigured(): boolean {
  return Boolean(
    env.WHATSAPP_PROVIDER &&
      env.WHATSAPP_API_URL &&
      env.WHATSAPP_ACCESS_TOKEN &&
      env.WHATSAPP_PHONE_NUMBER_ID,
  );
}

export function isSettingsEncryptionKeyConfigured(): boolean {
  return Boolean(env.SETTINGS_ENCRYPTION_KEY && env.SETTINGS_ENCRYPTION_KEY.trim().length >= 32);
}

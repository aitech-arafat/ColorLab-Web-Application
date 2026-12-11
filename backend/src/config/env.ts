import 'dotenv/config';
import { z } from 'zod';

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
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export function isDatabaseConfigured(): boolean {
  return Boolean(env.DB_HOST && env.DB_NAME && env.DB_USER);
}

export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
}

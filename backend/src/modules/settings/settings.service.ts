import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { RowDataPacket } from 'mysql2/promise';
import { checkDatabaseReadiness, executeStatement, queryRows } from '../../config/database.js';
import {
  env,
  isDatabaseConfigured,
  isSettingsEncryptionKeyConfigured,
  isSmsConfigured,
  isSmtpConfigured,
  isWhatsAppApiConfigured,
} from '../../config/env.js';
import { inspectInstallState } from '../../config/installState.js';
import { BACKEND_MODULES, SYSTEM_ROLES } from '../../config/constants.js';
import { AppError } from '../../errors/AppError.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';
import {
  enforceSecurityMinimums,
  filterPublicSettings,
  maskSecretValue,
  PUBLIC_SETTINGS_ALLOWLIST,
  resolveSettingWithPrecedence,
  sanitizePlainHtmlSnippet,
  validateBrandingAssetBuffer,
  validateDocumentPrefix,
  validateSafePublicUrl,
} from './settings.pure.js';

function parseJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

function getEnvValueForSetting(envVarName: string | null): string | null {
  if (!envVarName) return null;
  const val = process.env[envVarName];
  return val !== undefined && val.trim() !== '' ? val.trim() : null;
}

function resolveSafeDir(configuredDir: string): string {
  const cwd = path.resolve(process.cwd());
  const resolved = path.resolve(cwd, configuredDir);
  if (!resolved.startsWith(cwd + path.sep) && resolved !== cwd) {
    return path.resolve(cwd, 'storage');
  }
  return resolved;
}

async function computeDirectoryStats(targetDir: string): Promise<{
  exists: boolean;
  fileCount: number;
  totalBytes: number;
}> {
  try {
    const stat = await fs.stat(targetDir);
    if (!stat.isDirectory()) return { exists: false, fileCount: 0, totalBytes: 0 };
    let fileCount = 0;
    let totalBytes = 0;
    const entries = await fs.readdir(targetDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(targetDir, entry.name);
      if (entry.isFile()) {
        const fsStat = await fs.stat(fullPath).catch(() => null);
        if (fsStat) {
          fileCount += 1;
          totalBytes += fsStat.size;
        }
      } else if (entry.isDirectory()) {
        const sub = await computeDirectoryStats(fullPath);
        fileCount += sub.fileCount;
        totalBytes += sub.totalBytes;
      }
    }
    return { exists: true, fileCount, totalBytes };
  } catch {
    return { exists: false, fileCount: 0, totalBytes: 0 };
  }
}

export const SAFE_DEFAULT_PUBLIC_SETTINGS: Record<string, string | number | boolean | null> = {
  business_name: 'ColorLab Printers',
  business_name_bn: 'কালারল্যাব প্রিন্টার্স',
  business_tagline_en: 'Commercial Offset, Digital & Packaging Printing',
  business_tagline_bn: 'বাণিজ্যিক অফসেট, ডিজিটাল ও প্যাকেজিং প্রিন্টিং',
  business_address: 'Laksam Bypass, Cumilla, Bangladesh',
  business_address_bn: 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ',
  business_phone: '01575820538',
  business_email: '',
  business_website: 'https://colorlabprinters.com',
  business_hours_en: 'Saturday–Thursday, 9:00 AM–9:00 PM (Asia/Dhaka)',
  business_hours_bn: 'শনিবার–বৃহস্পতিবার, সকাল ৯:০০ – রাত ৯:০০',
  brand_primary_color: '#142B4A',
  brand_accent_color: '#F28C28',
  brand_bg_color: '#F7F8FA',
  brand_surface_color: '#FFFFFF',
  brand_logo_url: '',
  brand_favicon_url: '',
  website_title: 'ColorLab Printers',
  seo_meta_description_en:
    'Commercial offset, digital, wide-format, packaging, and publication printing in Cumilla, Bangladesh.',
  seo_meta_description_bn:
    'কুমিল্লা, বাংলাদেশে বাণিজ্যিক অফসেট, ডিজিটাল, প্যাকেজিং ও পাবলিকেশন প্রিন্টিং।',
  social_facebook_url: '',
  social_whatsapp_number: '8801575820538',
  social_instagram_url: '',
  social_youtube_url: '',
  default_language: 'en',
  default_timezone: 'Asia/Dhaka',
  default_currency: 'BDT',
  currency_symbol: '৳',
  tax_enabled: false,
  delivery_cod_enabled: true,
  delivery_pickup_location: 'Laksam Bypass, Cumilla, Bangladesh (Phone: 01575820538)',
  maintenance_mode_enabled: false,
  maintenance_message_en:
    'ColorLab Printers is undergoing scheduled maintenance. Please check back shortly or call 01575820538.',
  maintenance_message_bn:
    'কালারল্যাব প্রিন্টার্সে নির্ধারিত রক্ষণাবেক্ষণ কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা 01575820538 নম্বরে কল করুন।',
};

export class SettingsService {
  async getPublicSettings() {
    try {
      const migrationFiles = await loadMigrationFiles();
      const readiness = await checkDatabaseReadiness(migrationFiles.length);
      if (readiness.status !== 'ready') {
        return {
          settings: filterPublicSettings(SAFE_DEFAULT_PUBLIC_SETTINGS),
          source: 'defaults_db_unavailable',
          databaseStatus: readiness.status,
        };
      }
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT setting_key, setting_value, value_type
         FROM settings
         WHERE is_public = 1 AND is_secret = 0`,
      );
      const merged: Record<string, string | number | boolean | null> = {
        ...SAFE_DEFAULT_PUBLIC_SETTINGS,
      };
      for (const row of rows) {
        const key = String(row.setting_key);
        if (!PUBLIC_SETTINGS_ALLOWLIST.has(key)) continue;
        const type = String(row.value_type);
        const raw = row.setting_value === null ? null : String(row.setting_value);
        if (type === 'boolean') merged[key] = raw === 'true' || raw === '1';
        else if (type === 'number') merged[key] = raw !== null ? Number(raw) : null;
        else merged[key] = raw;
      }
      if (env.MAINTENANCE_MODE_OVERRIDE === 'true') merged.maintenance_mode_enabled = true;
      if (env.MAINTENANCE_MODE_OVERRIDE === 'false') merged.maintenance_mode_enabled = false;
      return {
        settings: filterPublicSettings(merged),
        source: 'database',
        databaseStatus: readiness.status,
      };
    } catch {
      return {
        settings: filterPublicSettings(SAFE_DEFAULT_PUBLIC_SETTINGS),
        source: 'defaults_fallback',
        databaseStatus: 'unreachable',
      };
    }
  }

  async listAdminSettings(group?: string) {
    const [defs, values] = await Promise.all([
      group && group !== 'all'
        ? queryRows<RowDataPacket[]>(
            `SELECT * FROM settings_definitions WHERE setting_group = ? ORDER BY sort_order ASC, setting_key ASC`,
            [group],
          )
        : queryRows<RowDataPacket[]>(
            `SELECT * FROM settings_definitions ORDER BY setting_group ASC, sort_order ASC, setting_key ASC`,
          ),
      queryRows<RowDataPacket[]>(
        `SELECT setting_key, setting_group, setting_value, value_type, description, is_public, is_secret, version_number, updated_at
         FROM settings`,
      ),
    ]);
    const valMap = new Map(values.map((v) => [String(v.setting_key), v]));

    const items = defs.map((d) => {
      const key = String(d.setting_key);
      const row = valMap.get(key);
      const isSecret = Boolean(d.is_secret || row?.is_secret);
      const envVal = d.is_env_overridable ? getEnvValueForSetting(d.env_var_name ? String(d.env_var_name) : null) : null;
      const resolved = resolveSettingWithPrecedence({
        envValue: envVal,
        dbValue: row && row.setting_value !== null ? String(row.setting_value) : null,
        defaultValue: d.default_value !== null ? String(d.default_value) : null,
      });

      return {
        settingKey: key,
        settingGroup: String(d.setting_group),
        valueType: String(d.value_type),
        value: isSecret ? maskSecretValue(resolved.value) : resolved.value,
        defaultValue: isSecret ? '' : d.default_value !== null ? String(d.default_value) : null,
        source: resolved.source,
        envOverrideActive: resolved.source === 'environment',
        envVarName: d.env_var_name ? String(d.env_var_name) : null,
        labelEn: String(d.label_en),
        labelBn: String(d.label_bn),
        descriptionEn: d.description_en ? String(d.description_en) : null,
        descriptionBn: d.description_bn ? String(d.description_bn) : null,
        validation: parseJson<Record<string, unknown> | null>(d.validation_json, null),
        isPublic: Boolean(d.is_public),
        isSecret,
        requiresReauth: Boolean(d.requires_reauth),
        versionNumber: Number(row?.version_number ?? 1),
        updatedAt: row?.updated_at ?? null,
      };
    });

    return { items };
  }

  async updateSettingsBatch(
    actorUserId: number,
    updates: Array<{ settingKey: string; value: string; reason?: string }>,
    hasRecentReauth: boolean,
  ) {
    const updatedKeys: string[] = [];
    for (const upd of updates) {
      const defRows = await queryRows<RowDataPacket[]>(
        `SELECT * FROM settings_definitions WHERE setting_key = ? LIMIT 1`,
        [upd.settingKey],
      );
      const def = defRows[0];
      if (!def) {
        throw new AppError(`Unknown setting key: ${upd.settingKey}`, 400, 'UNKNOWN_SETTING_KEY');
      }
      if (Boolean(def.requires_reauth) && !hasRecentReauth) {
        throw new AppError(
          `Recent password confirmation is required to update "${upd.settingKey}".`,
          403,
          'REAUTH_REQUIRED',
        );
      }
      const envVal = def.is_env_overridable
        ? getEnvValueForSetting(def.env_var_name ? String(def.env_var_name) : null)
        : null;
      if (envVal !== null) {
        throw new AppError(
          `Setting "${upd.settingKey}" is controlled by server environment variable ${def.env_var_name}.`,
          409,
          'ENV_OVERRIDE_ACTIVE',
        );
      }

      let normalized = String(upd.value);
      const secCheck = enforceSecurityMinimums(upd.settingKey, normalized);
      if (!secCheck.valid) {
        throw new AppError(secCheck.error || 'Security policy minimum violated.', 400, 'SECURITY_POLICY_VIOLATION');
      }
      normalized = secCheck.normalizedValue ?? normalized;

      if ((upd.settingKey.endsWith('_url') || upd.settingKey === 'business_website') && normalized.trim() !== '') {
        const safeUrl = validateSafePublicUrl(normalized);
        if (safeUrl === null) {
          throw new AppError(`Invalid URL scheme for "${upd.settingKey}". Only http(s) or relative paths are allowed.`, 400, 'INVALID_URL');
        }
        normalized = safeUrl;
      }

      if (def.value_type === 'boolean') {
        normalized = normalized === 'true' || normalized === '1' ? 'true' : 'false';
      } else if (def.value_type === 'number' && !Number.isFinite(Number(normalized))) {
        throw new AppError(`Numeric value required for "${upd.settingKey}".`, 400, 'VALIDATION_ERROR');
      }

      const existingRows = await queryRows<RowDataPacket[]>(
        `SELECT id, setting_value, version_number FROM settings WHERE setting_key = ? LIMIT 1`,
        [upd.settingKey],
      );
      const prev = existingRows[0];
      const nextVersion = Number(prev?.version_number ?? 0) + 1;
      const isSecret = Boolean(def.is_secret);

      if (prev) {
        await executeStatement(
          `UPDATE settings
           SET setting_value = ?, version_number = ?, updated_by = ?
           WHERE setting_key = ?`,
          [normalized, nextVersion, actorUserId, upd.settingKey],
        );
      } else {
        await executeStatement(
          `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret, version_number, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          [
            String(def.setting_group),
            upd.settingKey,
            normalized,
            String(def.value_type),
            def.description_en ? String(def.description_en) : null,
            Number(def.is_public),
            isSecret ? 1 : 0,
            actorUserId,
          ],
        );
      }

      await executeStatement(
        `INSERT INTO settings_versions
           (setting_key, setting_group, version_number, old_value_masked, new_value_masked, value_type, change_source, change_reason, changed_by)
         VALUES (?, ?, ?, ?, ?, ?, 'admin_ui', ?, ?)`,
        [
          upd.settingKey,
          String(def.setting_group),
          nextVersion,
          isSecret ? maskSecretValue(prev?.setting_value) : (prev?.setting_value ? String(prev.setting_value).slice(0, 900) : null),
          isSecret ? maskSecretValue(normalized) : normalized.slice(0, 900),
          String(def.value_type),
          upd.reason ?? 'Updated via System Settings',
          actorUserId,
        ],
      );
      updatedKeys.push(upd.settingKey);
    }

    return { updatedKeys };
  }

  async getInvoiceSettings() {
    const rows = await queryRows<RowDataPacket[]>(`SELECT * FROM invoice_settings WHERE id = 1 LIMIT 1`);
    const r = rows[0];
    if (!r) return null;
    return {
      invoicePrefix: String(r.invoice_prefix),
      businessLegalName: r.business_legal_name ? String(r.business_legal_name) : '',
      taxLabel: String(r.tax_label ?? 'VAT'),
      taxRegistrationNumber: r.tax_registration_number ? String(r.tax_registration_number) : '',
      defaultTaxRate: Number(r.default_tax_rate ?? 0),
      taxInclusive: Boolean(r.tax_inclusive),
      footerNoteEn: r.footer_note_en ? String(r.footer_note_en) : '',
      footerNoteBn: r.footer_note_bn ? String(r.footer_note_bn) : '',
      paymentTermsEn: r.payment_terms_en ? String(r.payment_terms_en) : '',
      paymentTermsBn: r.payment_terms_bn ? String(r.payment_terms_bn) : '',
      showBusinessLogo: Boolean(r.show_business_logo),
      showBankDetails: Boolean(r.show_bank_details),
      bankDetailsText: r.bank_details_text ? String(r.bank_details_text) : '',
      showSignatureLine: Boolean(r.show_signature_line),
      defaultDueDays: Number(r.default_due_days ?? 0),
      paperSize: String(r.paper_size ?? 'A4'),
      updatedAt: r.updated_at,
    };
  }

  async updateInvoiceSettings(input: Record<string, unknown>) {
    await executeStatement(
      `UPDATE invoice_settings
       SET business_legal_name = ?, tax_label = ?, tax_registration_number = ?,
           default_tax_rate = ?, tax_inclusive = ?, footer_note_en = ?, footer_note_bn = ?,
           payment_terms_en = ?, payment_terms_bn = ?, show_business_logo = ?,
           show_bank_details = ?, bank_details_text = ?, show_signature_line = ?,
           default_due_days = ?, paper_size = ?
       WHERE id = 1`,
      [
        input.businessLegalName ? String(input.businessLegalName) : null,
        String(input.taxLabel ?? 'VAT'),
        input.taxRegistrationNumber ? String(input.taxRegistrationNumber) : null,
        Number(input.defaultTaxRate ?? 0),
        input.taxInclusive ? 1 : 0,
        input.footerNoteEn ? String(input.footerNoteEn) : null,
        input.footerNoteBn ? String(input.footerNoteBn) : null,
        input.paymentTermsEn ? String(input.paymentTermsEn) : null,
        input.paymentTermsBn ? String(input.paymentTermsBn) : null,
        input.showBusinessLogo ? 1 : 0,
        input.showBankDetails ? 1 : 0,
        input.bankDetailsText ? String(input.bankDetailsText) : null,
        input.showSignatureLine ? 1 : 0,
        Number(input.defaultDueDays ?? 0),
        String(input.paperSize ?? 'A4'),
      ],
    );
    return this.getInvoiceSettings();
  }

  async listDocumentSequences() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT id, sequence_key, prefix, current_year, last_number, padding_length, updated_at
       FROM document_sequences
       ORDER BY sequence_key ASC, current_year DESC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      sequenceKey: String(r.sequence_key),
      prefix: String(r.prefix),
      currentYear: Number(r.current_year),
      lastNumber: Number(r.last_number),
      paddingLength: Number(r.padding_length),
      updatedAt: r.updated_at,
    }));
  }

  async updateDocumentSequencePrefix(id: number, prefix: string, paddingLength?: number) {
    const all = await this.listDocumentSequences();
    const target = all.find((s) => s.id === id);
    if (!target) throw new AppError('Document sequence not found.', 404, 'SEQUENCE_NOT_FOUND');

    const others = all
      .filter((s) => s.id !== id && s.sequenceKey !== target.sequenceKey && s.currentYear === target.currentYear)
      .map((s) => s.prefix);

    const check = validateDocumentPrefix(prefix, others, target.prefix);
    if (!check.valid) {
      throw new AppError(check.error || 'Invalid document prefix.', 400, 'PREFIX_CONFLICT');
    }

    const pad = Math.max(4, Math.min(10, paddingLength ?? target.paddingLength));
    // Never resets last_number!
    await executeStatement(
      `UPDATE document_sequences SET prefix = ?, padding_length = ? WHERE id = ?`,
      [check.normalized!, pad, id],
    );
    return { updated: true, prefix: check.normalized!, paddingLength: pad };
  }

  async saveBrandingAsset(kind: 'logo' | 'favicon', file: { buffer: Buffer; mimetype: string }, actorUserId: number) {
    if (file.buffer.length > env.BRANDING_MAX_FILE_BYTES) {
      throw new AppError('Branding file exceeds maximum allowed size.', 400, 'FILE_TOO_LARGE');
    }
    const validation = validateBrandingAssetBuffer(file.buffer, file.mimetype);
    if (!validation.valid || !validation.ext) {
      throw new AppError(validation.error || 'Invalid branding image.', 400, 'INVALID_IMAGE');
    }

    const baseDir = resolveSafeDir(env.BRANDING_STORAGE_DIR);
    await fs.mkdir(baseDir, { recursive: true });
    const filename = `${kind}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${validation.ext}`;
    const fullPath = path.resolve(baseDir, filename);
    if (!fullPath.startsWith(baseDir + path.sep)) {
      throw new AppError('Invalid storage path.', 400, 'PATH_ERROR');
    }
    await fs.writeFile(fullPath, file.buffer);
    const publicUrl = `/api/v1/public/branding/${filename}`;
    const settingKey = kind === 'logo' ? 'brand_logo_url' : 'brand_favicon_url';
    await executeStatement(
      `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public, updated_by)
       VALUES ('branding', ?, ?, 'string', 1, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [settingKey, publicUrl, actorUserId],
    );
    return { url: publicUrl, filename, mime: validation.safeMime };
  }

  async listFeatureFlags() {
    const rows = await queryRows<RowDataPacket[]>(`SELECT * FROM feature_flags ORDER BY flag_key ASC`);
    return rows.map((r) => ({
      id: Number(r.id),
      flagKey: String(r.flag_key),
      isEnabled: Boolean(r.is_enabled),
      description: r.description ? String(r.description) : null,
      updatedAt: r.updated_at,
    }));
  }

  async toggleFeatureFlag(flagKey: string, isEnabled: boolean, actorUserId: number) {
    const res = await executeStatement(
      `UPDATE feature_flags SET is_enabled = ?, updated_by = ? WHERE flag_key = ?`,
      [isEnabled ? 1 : 0, actorUserId, flagKey],
    );
    if (res.affectedRows === 0) throw new AppError('Feature flag not found.', 404, 'FLAG_NOT_FOUND');
    return { flagKey, isEnabled };
  }

  async listIntegrations() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM integration_configs ORDER BY category ASC, integration_key ASC`,
    );
    return rows.map((r) => {
      const key = String(r.integration_key);
      let liveStatus = String(r.status);
      let liveMode = String(r.mode);
      if (key === 'smtp_email' && isSmtpConfigured()) {
        liveStatus = 'configured';
        liveMode = 'live';
      } else if (key === 'sms_gateway' && isSmsConfigured()) {
        liveStatus = 'configured';
        liveMode = 'live';
      } else if (key === 'whatsapp_api' && isWhatsAppApiConfigured()) {
        liveStatus = 'configured';
        liveMode = 'live';
      }
      return {
        id: Number(r.id),
        integrationKey: key,
        category: String(r.category),
        displayNameEn: String(r.display_name_en),
        displayNameBn: String(r.display_name_bn),
        providerName: String(r.provider_name),
        mode: liveMode,
        status: liveStatus,
        isEnabled: Boolean(r.is_enabled) || liveStatus === 'configured',
        envKeys: parseJson<string[]>(r.env_keys_json, []),
        config: parseJson<Record<string, unknown>>(r.config_json, {}),
        lastCheckedAt: r.last_checked_at,
        lastCheckSummary: r.last_check_summary ? String(r.last_check_summary) : null,
      };
    });
  }

  async listPublicContent(contentKey?: string) {
    const rows = contentKey
      ? await queryRows<RowDataPacket[]>(
          `SELECT * FROM public_content_versions WHERE content_key = ? ORDER BY language_code ASC, version_number DESC`,
          [contentKey],
        )
      : await queryRows<RowDataPacket[]>(
          `SELECT * FROM public_content_versions ORDER BY content_key ASC, language_code ASC, version_number DESC LIMIT 100`,
        );
    return rows.map((r) => ({
      id: Number(r.id),
      contentKey: String(r.content_key),
      languageCode: String(r.language_code) as 'en' | 'bn',
      versionNumber: Number(r.version_number),
      title: String(r.title),
      bodySanitized: String(r.body_sanitized),
      status: String(r.status),
      publishedAt: r.published_at,
      createdAt: r.created_at,
    }));
  }

  async savePublicContentVersion(
    actorUserId: number,
    input: {
      contentKey: string;
      languageCode: 'en' | 'bn';
      title: string;
      body: string;
      publishNow: boolean;
    },
  ) {
    const cleanBody = sanitizePlainHtmlSnippet(input.body);
    const maxRows = await queryRows<RowDataPacket[]>(
      `SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM public_content_versions WHERE content_key = ? AND language_code = ?`,
      [input.contentKey, input.languageCode],
    );
    const nextVer = Number(maxRows[0]?.max_ver ?? 0) + 1;
    if (input.publishNow) {
      await executeStatement(
        `UPDATE public_content_versions SET status = 'archived' WHERE content_key = ? AND language_code = ? AND status = 'published'`,
        [input.contentKey, input.languageCode],
      );
    }
    const res = await executeStatement(
      `INSERT INTO public_content_versions
         (content_key, language_code, version_number, title, body_sanitized, status, published_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.contentKey,
        input.languageCode,
        nextVer,
        input.title,
        cleanBody,
        input.publishNow ? 'published' : 'draft',
        input.publishNow ? new Date() : null,
        actorUserId,
      ],
    );
    return { id: res.insertId, versionNumber: nextVer };
  }

  async getStorageMetrics() {
    const dirs = [
      { key: 'media', label: 'Public Media', pathRel: env.MEDIA_STORAGE_DIR },
      { key: 'branding', label: 'Brand Logos & Favicons', pathRel: env.BRANDING_STORAGE_DIR },
      { key: 'artwork', label: 'Private Artwork Files', pathRel: env.ARTWORK_STORAGE_DIR },
      { key: 'qc_evidence', label: 'Private QC Evidence', pathRel: env.QC_EVIDENCE_DIR },
      { key: 'payment_evidence', label: 'Private Payment Evidence', pathRel: env.PAYMENT_EVIDENCE_DIR },
      { key: 'delivery_evidence', label: 'Private Delivery Evidence', pathRel: env.DELIVERY_EVIDENCE_DIR },
      { key: 'backups', label: 'Backup Notes / Exports', pathRel: env.BACKUP_STORAGE_DIR },
    ];
    const items = await Promise.all(
      dirs.map(async (d) => {
        const stats = await computeDirectoryStats(resolveSafeDir(d.pathRel));
        return {
          key: d.key,
          label: d.label,
          relativeRoot: d.pathRel,
          exists: stats.exists,
          fileCount: stats.fileCount,
          totalBytes: stats.totalBytes,
        };
      }),
    );
    const totalBytes = items.reduce((acc, i) => acc + i.totalBytes, 0);
    return {
      items,
      totalBytes,
      note: 'Server-private filesystem paths are redacted; metrics reflect actual readable local directories.',
    };
  }

  async runRetentionDryRun(days = 90) {
    const safeDays = Math.max(7, Math.min(1825, days));
    const [notifCount, queueCount, logCount] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE is_read = 1 AND created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)`,
        [safeDays],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM notification_queue WHERE status IN ('sent','cancelled') AND created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)`,
        [safeDays],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM notification_delivery_logs WHERE attempted_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)`,
        [safeDays],
      ),
    ]);
    return {
      mode: 'dry_run',
      retentionDays: safeDays,
      eligibleReadNotifications: Number(notifCount[0]?.cnt ?? 0),
      eligibleQueueRecords: Number(queueCount[0]?.cnt ?? 0),
      eligibleDeliveryLogs: Number(logCount[0]?.cnt ?? 0),
    };
  }

  async listBackups() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT b.*, u.full_name AS recorded_by_name
       FROM backup_records b
       LEFT JOIN users u ON u.id = b.recorded_by
       ORDER BY b.created_at DESC LIMIT 50`,
    );
    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        backupType: String(r.backup_type),
        label: String(r.label),
        fileReference: r.file_reference ? String(r.file_reference) : null,
        checksumSha256: r.checksum_sha256 ? String(r.checksum_sha256) : null,
        sizeBytes: r.size_bytes !== null && r.size_bytes !== undefined ? Number(r.size_bytes) : null,
        status: String(r.status),
        notes: r.notes ? String(r.notes) : null,
        recordedByName: r.recorded_by_name ? String(r.recorded_by_name) : null,
        createdAt: r.created_at,
      })),
      guidance: {
        sharedHostingNote:
          'Shared cPanel hosting does not expose mysqldump to Node.js safely. Use cPanel phpMyAdmin Export or JetBackup for full database backups, and record verification checksums below.',
        supportsShellDump: false,
      },
    };
  }

  async recordBackupNote(
    actorUserId: number,
    input: {
      backupType: 'manual_sql_note' | 'settings_export' | 'external_cpanel_recorded';
      label: string;
      fileReference?: string;
      checksumSha256?: string;
      sizeBytes?: number;
      notes?: string;
    },
  ) {
    const res = await executeStatement(
      `INSERT INTO backup_records
         (backup_type, label, file_reference, checksum_sha256, size_bytes, status, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, 'recorded', ?, ?)`,
      [
        input.backupType,
        input.label,
        input.fileReference ?? null,
        input.checksumSha256 ?? null,
        input.sizeBytes ?? null,
        input.notes ?? null,
        actorUserId,
      ],
    );
    return { id: res.insertId };
  }

  async exportSanitizedConfigBackup(actorUserId: number) {
    const [settingsRows, flagsRows, docSeqRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT setting_group, setting_key, setting_value, value_type, is_public
         FROM settings WHERE is_secret = 0 ORDER BY setting_group ASC, setting_key ASC`,
      ),
      queryRows<RowDataPacket[]>(`SELECT flag_key, is_enabled, description FROM feature_flags ORDER BY flag_key ASC`),
      queryRows<RowDataPacket[]>(
        `SELECT sequence_key, prefix, current_year, padding_length FROM document_sequences ORDER BY sequence_key ASC`,
      ),
    ]);
    const payload = JSON.stringify(
      {
        exportedAtUtc: new Date().toISOString(),
        app: 'ColorLab Printers',
        note: 'Sanitized configuration export (excludes secrets, passwords, and transactional business data).',
        settings: settingsRows,
        featureFlags: flagsRows,
        documentSequences: docSeqRows,
      },
      null,
      2,
    );
    const checksum = crypto.createHash('sha256').update(payload).digest('hex');
    await this.recordBackupNote(actorUserId, {
      backupType: 'settings_export',
      label: `Sanitized Config Export (${new Date().toISOString().slice(0, 10)})`,
      checksumSha256: checksum,
      sizeBytes: Buffer.byteLength(payload, 'utf8'),
      notes: 'Downloaded via Admin ERP System Settings.',
    }).catch(() => undefined);
    return { payload, checksum };
  }

  async getSystemHealthAndInfo() {
    const migrationFiles = await loadMigrationFiles();
    const [readiness, installState] = await Promise.all([
      checkDatabaseReadiness(migrationFiles.length),
      Promise.resolve(inspectInstallState()),
    ]);
    const mem = process.memoryUsage();
    return {
      status: readiness.status === 'ready' ? 'healthy' : 'degraded',
      checkedAtUtc: new Date().toISOString(),
      runtime: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryRssBytes: mem.rss,
        memoryHeapUsedBytes: mem.heapUsed,
        cpuCount: os.cpus().length,
        environment: env.NODE_ENV,
      },
      database: {
        configured: isDatabaseConfigured(),
        status: readiness.status,
        latencyMs: readiness.latencyMs ?? null,
        migrationsTotal: migrationFiles.length,
      },
      integrations: {
        smtpConfigured: isSmtpConfigured(),
        smsConfigured: isSmsConfigured(),
        whatsappApiConfigured: isWhatsAppApiConfigured(),
        encryptionKeyConfigured: isSettingsEncryptionKeyConfigured(),
      },
      platform: {
        appName: 'ColorLab Printers',
        phase: 'Phase 14',
        rolesCount: SYSTEM_ROLES.length,
        modulesCount: BACKEND_MODULES.length,
        installed: installState.installed,
        storageDirReady: installState.storageDirReady,
        timezoneDisplay: 'Asia/Dhaka',
        timezoneStorage: 'UTC',
      },
    };
  }

  async getMaintenanceStatus() {
    const [settingRows, historyRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT setting_key, setting_value FROM settings
         WHERE setting_key IN ('maintenance_mode_enabled','maintenance_message_en','maintenance_message_bn')`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT m.*, u.full_name AS action_by_name
         FROM maintenance_mode_events m
         LEFT JOIN users u ON u.id = m.action_by
         ORDER BY m.created_at DESC LIMIT 20`,
      ),
    ]);
    const map = new Map(settingRows.map((r) => [String(r.setting_key), String(r.setting_value ?? '')]));
    const dbEnabled = map.get('maintenance_mode_enabled') === 'true';
    const effectiveEnabled =
      env.MAINTENANCE_MODE_OVERRIDE === 'true'
        ? true
        : env.MAINTENANCE_MODE_OVERRIDE === 'false'
          ? false
          : dbEnabled;
    return {
      isEnabled: effectiveEnabled,
      dbEnabled,
      envOverride: env.MAINTENANCE_MODE_OVERRIDE,
      messageEn: map.get('maintenance_message_en') || String(SAFE_DEFAULT_PUBLIC_SETTINGS.maintenance_message_en),
      messageBn: map.get('maintenance_message_bn') || String(SAFE_DEFAULT_PUBLIC_SETTINGS.maintenance_message_bn),
      history: historyRows.map((h) => ({
        id: Number(h.id),
        isEnabled: Boolean(h.is_enabled),
        messageEn: h.message_en ? String(h.message_en) : null,
        messageBn: h.message_bn ? String(h.message_bn) : null,
        actionByName: h.action_by_name ? String(h.action_by_name) : null,
        createdAt: h.created_at,
      })),
    };
  }

  async setMaintenanceMode(
    actorUserId: number,
    input: { isEnabled: boolean; messageEn?: string; messageBn?: string },
  ) {
    if (env.MAINTENANCE_MODE_OVERRIDE !== 'auto') {
      throw new AppError(
        `Maintenance mode is locked by MAINTENANCE_MODE_OVERRIDE=${env.MAINTENANCE_MODE_OVERRIDE}.`,
        409,
        'ENV_OVERRIDE_ACTIVE',
      );
    }
    await executeStatement(
      `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public, updated_by)
       VALUES ('maintenance', 'maintenance_mode_enabled', ?, 'boolean', 1, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [input.isEnabled ? 'true' : 'false', actorUserId],
    );
    if (input.messageEn !== undefined) {
      await executeStatement(
        `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public, updated_by)
         VALUES ('maintenance', 'maintenance_message_en', ?, 'string', 1, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
        [input.messageEn, actorUserId],
      );
    }
    if (input.messageBn !== undefined) {
      await executeStatement(
        `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public, updated_by)
         VALUES ('maintenance', 'maintenance_message_bn', ?, 'string', 1, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
        [input.messageBn, actorUserId],
      );
    }
    await executeStatement(
      `INSERT INTO maintenance_mode_events (is_enabled, message_en, message_bn, allowed_roles_json, action_by)
       VALUES (?, ?, ?, '["super_admin","admin"]', ?)`,
      [input.isEnabled ? 1 : 0, input.messageEn ?? null, input.messageBn ?? null, actorUserId],
    );
    return this.getMaintenanceStatus();
  }

  async listSettingsHistory(settingKey?: string, limit = 60) {
    const rows = settingKey
      ? await queryRows<RowDataPacket[]>(
          `SELECT sv.*, u.full_name AS changed_by_name
           FROM settings_versions sv
           LEFT JOIN users u ON u.id = sv.changed_by
           WHERE sv.setting_key = ?
           ORDER BY sv.created_at DESC LIMIT ?`,
          [settingKey, Math.min(Math.max(limit, 1), 200)],
        )
      : await queryRows<RowDataPacket[]>(
          `SELECT sv.*, u.full_name AS changed_by_name
           FROM settings_versions sv
           LEFT JOIN users u ON u.id = sv.changed_by
           ORDER BY sv.created_at DESC LIMIT ?`,
          [Math.min(Math.max(limit, 1), 200)],
        );
    return rows.map((r) => ({
      id: Number(r.id),
      settingKey: String(r.setting_key),
      settingGroup: String(r.setting_group),
      versionNumber: Number(r.version_number),
      oldValueMasked: r.old_value_masked ? String(r.old_value_masked) : null,
      newValueMasked: r.new_value_masked ? String(r.new_value_masked) : null,
      changeSource: String(r.change_source),
      changeReason: r.change_reason ? String(r.change_reason) : null,
      changedByName: r.changed_by_name ? String(r.changed_by_name) : null,
      createdAt: r.created_at,
    }));
  }

  async resolveBrandingFilePath(filename: string): Promise<string | null> {
    if (!/^[a-z0-9._-]+\.(png|jpg|webp|ico|svg)$/i.test(filename)) return null;
    const baseDir = resolveSafeDir(env.BRANDING_STORAGE_DIR);
    const fullPath = path.resolve(baseDir, filename);
    if (!fullPath.startsWith(baseDir + path.sep)) return null;
    try {
      await fs.access(fullPath);
      return fullPath;
    } catch {
      return null;
    }
  }
}

export const settingsService = new SettingsService();

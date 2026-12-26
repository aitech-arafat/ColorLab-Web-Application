import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import nodemailer from 'nodemailer';
import type { RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  queryRows,
  type SqlParam,
} from '../../config/database.js';
import {
  env,
  isSettingsEncryptionKeyConfigured,
  isSmsConfigured,
  isSmtpConfigured,
  isWhatsAppApiConfigured,
} from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import {
  decryptSecretValue,
  encryptSecretValue,
  isPrivateOrLoopbackIp,
  maskSecretValue,
  validateExternalHostForProbe,
  type EncryptedSecretEnvelope,
} from '../settings/settings.pure.js';
import {
  buildBrandedEmailContent,
  buildManualWhatsAppContactLink,
  classifyDeliveryError,
  computeNextRetryDelayMinutes,
  DEFAULT_EMAIL_BRANDING,
  renderSafeTemplate,
  shouldDeliverToRecipient,
  UnconfiguredSmsAdapter,
  UnconfiguredWhatsAppAdapter,
  type NotificationCategory,
  type NotificationChannel,
} from './notifications.pure.js';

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

interface SmtpEffectiveConfig {
  source: 'environment' | 'database' | 'unconfigured';
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromEmail: string;
  fromName: string;
}

async function resolveEffectiveSmtpConfig(): Promise<SmtpEffectiveConfig> {
  if (isSmtpConfigured()) {
    return {
      source: 'environment',
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER,
      password: env.SMTP_PASSWORD,
      fromEmail: env.SMTP_FROM_EMAIL || env.SMTP_USER,
      fromName: env.SMTP_FROM_NAME || 'ColorLab Printers',
    };
  }

  try {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT config_json, secrets_encrypted_json, credentials_status
       FROM notification_provider_configs
       WHERE channel = 'email' AND provider_code = 'smtp_custom'
       LIMIT 1`,
    );
    const row = rows[0];
    if (!row || row.credentials_status !== 'configured') {
      return {
        source: 'unconfigured',
        host: '',
        port: 465,
        secure: true,
        user: '',
        password: '',
        fromEmail: '',
        fromName: 'ColorLab Printers',
      };
    }
    const cfg = parseJson<Record<string, unknown>>(row.config_json, {});
    const secretsRaw = parseJson<Record<string, EncryptedSecretEnvelope>>(
      row.secrets_encrypted_json,
      {},
    );
    let password = '';
    if (secretsRaw.password && isSettingsEncryptionKeyConfigured()) {
      password = decryptSecretValue(secretsRaw.password, env.SETTINGS_ENCRYPTION_KEY);
    }
    if (!cfg.host || !cfg.user || !password) {
      return {
        source: 'unconfigured',
        host: String(cfg.host ?? ''),
        port: Number(cfg.port ?? 465),
        secure: Boolean(cfg.secure ?? true),
        user: String(cfg.user ?? ''),
        password: '',
        fromEmail: String(cfg.fromEmail ?? cfg.user ?? ''),
        fromName: String(cfg.fromName ?? 'ColorLab Printers'),
      };
    }
    return {
      source: 'database',
      host: String(cfg.host),
      port: Number(cfg.port ?? 465),
      secure: Boolean(cfg.secure ?? true),
      user: String(cfg.user),
      password,
      fromEmail: String(cfg.fromEmail ?? cfg.user),
      fromName: String(cfg.fromName ?? 'ColorLab Printers'),
    };
  } catch {
    return {
      source: 'unconfigured',
      host: '',
      port: 465,
      secure: true,
      user: '',
      password: '',
      fromEmail: '',
      fromName: 'ColorLab Printers',
    };
  }
}

async function assertSmtpHostSafe(host: string): Promise<void> {
  const hostCheck = validateExternalHostForProbe(host);
  if (!hostCheck.allowed) {
    const err = new Error(hostCheck.reason || 'Host blocked by security policy.') as Error & {
      code?: string;
    };
    err.code = 'SSRF_BLOCKED';
    throw err;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length) {
    const err = new Error('DNS lookup returned no addresses.') as Error & { code?: string };
    err.code = 'ENOTFOUND';
    throw err;
  }
  for (const rec of records) {
    if (isPrivateOrLoopbackIp(rec.address)) {
      const err = new Error('SMTP host resolves to a restricted private or loopback address.') as Error & {
        code?: string;
      };
      err.code = 'SSRF_BLOCKED';
      throw err;
    }
  }
}

export class NotificationsService {
  async getOverview() {
    const [queueStats, notifStats, eventStats, providerRows, lastRunRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT status, COUNT(*) AS cnt FROM notification_queue GROUP BY status`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread FROM notifications`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active FROM notification_events`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT channel, provider_code, display_name, is_enabled, is_active, credentials_status, last_tested_at, last_test_status, last_test_message
         FROM notification_provider_configs ORDER BY channel ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM notification_queue_runs ORDER BY started_at DESC LIMIT 5`,
      ),
    ]);

    const queueByStatus: Record<string, number> = {
      pending: 0,
      processing: 0,
      sent: 0,
      failed: 0,
      cancelled: 0,
    };
    for (const row of queueStats) {
      queueByStatus[String(row.status)] = Number(row.cnt ?? 0);
    }

    const smtp = await resolveEffectiveSmtpConfig();

    return {
      inApp: {
        total: Number(notifStats[0]?.total ?? 0),
        unread: Number(notifStats[0]?.unread ?? 0),
      },
      events: {
        total: Number(eventStats[0]?.total ?? 0),
        active: Number(eventStats[0]?.active ?? 0),
      },
      queue: queueByStatus,
      channels: {
        email: {
          configured: smtp.source !== 'unconfigured',
          source: smtp.source,
        },
        sms: {
          configured: isSmsConfigured(),
          source: isSmsConfigured() ? 'environment' : 'unconfigured',
        },
        whatsapp: {
          configured: isWhatsAppApiConfigured(),
          source: isWhatsAppApiConfigured() ? 'environment' : 'manual_link_fallback',
          manualContactUrl: buildManualWhatsAppContactLink(
            env.WHATSAPP_DEFAULT_NUMBER,
            'Hello ColorLab Printers',
          ),
        },
      },
      providers: providerRows.map((p) => ({
        channel: String(p.channel),
        providerCode: String(p.provider_code),
        displayName: String(p.display_name),
        isEnabled: Boolean(p.is_enabled),
        isActive: Boolean(p.is_active),
        credentialsStatus: String(p.credentials_status),
        lastTestedAt: p.last_tested_at,
        lastTestStatus: String(p.last_test_status),
        lastTestMessage: p.last_test_message ? String(p.last_test_message) : null,
      })),
      recentRuns: lastRunRows.map((r) => ({
        id: Number(r.id),
        runUuid: String(r.run_uuid),
        triggeredByMode: String(r.triggered_by_mode),
        claimedCount: Number(r.claimed_count ?? 0),
        sentCount: Number(r.sent_count ?? 0),
        failedCount: Number(r.failed_count ?? 0),
        retriedCount: Number(r.retried_count ?? 0),
        skippedCount: Number(r.skipped_count ?? 0),
        status: String(r.status),
        startedAt: r.started_at,
        finishedAt: r.finished_at,
      })),
    };
  }

  async listEvents() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM notification_events ORDER BY module_key ASC, event_key ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      eventKey: String(r.event_key),
      moduleKey: String(r.module_key),
      category: String(r.category) as NotificationCategory,
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      descriptionEn: r.description_en ? String(r.description_en) : null,
      defaultPriority: String(r.default_priority),
      securityMandatory: Boolean(r.security_mandatory),
      inAppEnabled: Boolean(r.in_app_enabled),
      emailEnabled: Boolean(r.email_enabled),
      smsEnabled: Boolean(r.sms_enabled),
      whatsappEnabled: Boolean(r.whatsapp_enabled),
      recipientRoles: parseJson<string[]>(r.recipient_roles_json, []),
      allowedVariables: parseJson<string[]>(r.allowed_variables_json, []),
      isActive: Boolean(r.is_active),
      updatedAt: r.updated_at,
    }));
  }

  async updateEvent(
    eventId: number,
    actorUserId: number,
    input: {
      isActive?: boolean;
      inAppEnabled?: boolean;
      emailEnabled?: boolean;
      smsEnabled?: boolean;
      whatsappEnabled?: boolean;
      defaultPriority?: 'low' | 'normal' | 'high' | 'critical';
      recipientRoles?: string[];
    },
  ) {
    const existing = await queryRows<RowDataPacket[]>(
      `SELECT * FROM notification_events WHERE id = ? LIMIT 1`,
      [eventId],
    );
    const ev = existing[0];
    if (!ev) throw new AppError('Notification event not found.', 404, 'EVENT_NOT_FOUND');

    const mandatory = Boolean(ev.security_mandatory);
    if (mandatory && input.isActive === false) {
      throw new AppError(
        'Security-mandatory notification events cannot be disabled.',
        400,
        'SECURITY_EVENT_LOCKED',
      );
    }

    await executeStatement(
      `UPDATE notification_events
       SET is_active = ?,
           in_app_enabled = ?,
           email_enabled = ?,
           sms_enabled = ?,
           whatsapp_enabled = ?,
           default_priority = ?,
           recipient_roles_json = ?,
           updated_by = ?
       WHERE id = ?`,
      [
        mandatory ? 1 : input.isActive !== undefined ? (input.isActive ? 1 : 0) : Number(ev.is_active),
        mandatory
          ? 1
          : input.inAppEnabled !== undefined
            ? input.inAppEnabled
              ? 1
              : 0
            : Number(ev.in_app_enabled),
        input.emailEnabled !== undefined ? (input.emailEnabled ? 1 : 0) : Number(ev.email_enabled),
        input.smsEnabled !== undefined ? (input.smsEnabled ? 1 : 0) : Number(ev.sms_enabled),
        input.whatsappEnabled !== undefined
          ? input.whatsappEnabled
            ? 1
            : 0
          : Number(ev.whatsapp_enabled),
        input.defaultPriority ?? String(ev.default_priority),
        input.recipientRoles ? JSON.stringify(input.recipientRoles) : (ev.recipient_roles_json as string | null),
        actorUserId,
        eventId,
      ],
    );
    return { updated: true };
  }

  async listTemplates() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM notification_templates ORDER BY module_key ASC, template_key ASC, channel ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      templateKey: String(r.template_key),
      channel: String(r.channel) as NotificationChannel,
      moduleKey: r.module_key ? String(r.module_key) : null,
      titleEn: String(r.title_en),
      titleBn: String(r.title_bn),
      subjectEn: r.subject_en ? String(r.subject_en) : null,
      subjectBn: r.subject_bn ? String(r.subject_bn) : null,
      bodyEn: String(r.body_en),
      bodyBn: String(r.body_bn),
      variables: parseJson<string[]>(r.variables_json, []),
      isActive: Boolean(r.is_active),
      versionNumber: Number(r.version_number ?? 1),
      isSystemLocked: Boolean(r.is_system_locked),
      updatedAt: r.updated_at,
    }));
  }

  async updateTemplate(
    templateId: number,
    actorUserId: number,
    input: {
      titleEn: string;
      titleBn: string;
      subjectEn?: string | null;
      subjectBn?: string | null;
      bodyEn: string;
      bodyBn: string;
      isActive?: boolean;
      changeNote?: string;
    },
  ) {
    const existing = await queryRows<RowDataPacket[]>(
      `SELECT * FROM notification_templates WHERE id = ? LIMIT 1`,
      [templateId],
    );
    const tpl = existing[0];
    if (!tpl) throw new AppError('Notification template not found.', 404, 'TEMPLATE_NOT_FOUND');

    const nextVersion = Number(tpl.version_number ?? 1) + 1;
    await executeStatement(
      `INSERT INTO notification_template_versions
         (template_id, version_number, title_en, title_bn, subject_en, subject_bn, body_en, body_bn, change_note, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        templateId,
        Number(tpl.version_number ?? 1),
        String(tpl.title_en),
        String(tpl.title_bn),
        tpl.subject_en ? String(tpl.subject_en) : null,
        tpl.subject_bn ? String(tpl.subject_bn) : null,
        String(tpl.body_en),
        String(tpl.body_bn),
        input.changeNote || 'Template updated via Admin ERP',
        actorUserId,
      ],
    );

    await executeStatement(
      `UPDATE notification_templates
       SET title_en = ?, title_bn = ?, subject_en = ?, subject_bn = ?,
           body_en = ?, body_bn = ?, is_active = ?, version_number = ?, updated_by = ?
       WHERE id = ?`,
      [
        input.titleEn,
        input.titleBn,
        input.subjectEn ?? null,
        input.subjectBn ?? null,
        input.bodyEn,
        input.bodyBn,
        tpl.is_system_locked ? 1 : input.isActive !== undefined ? (input.isActive ? 1 : 0) : Number(tpl.is_active),
        nextVersion,
        actorUserId,
        templateId,
      ],
    );

    return { updated: true, versionNumber: nextVersion };
  }

  async getTemplateVersions(templateId: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT v.*, u.full_name AS created_by_name
       FROM notification_template_versions v
       LEFT JOIN users u ON u.id = v.created_by
       WHERE v.template_id = ?
       ORDER BY v.version_number DESC
       LIMIT 30`,
      [templateId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      versionNumber: Number(r.version_number),
      titleEn: String(r.title_en),
      titleBn: String(r.title_bn),
      subjectEn: r.subject_en ? String(r.subject_en) : null,
      subjectBn: r.subject_bn ? String(r.subject_bn) : null,
      bodyEn: String(r.body_en),
      bodyBn: String(r.body_bn),
      changeNote: r.change_note ? String(r.change_note) : null,
      createdByName: r.created_by_name ? String(r.created_by_name) : null,
      createdAt: r.created_at,
    }));
  }

  previewTemplate(input: {
    language: 'en' | 'bn';
    title: string;
    subject?: string;
    body: string;
    allowedVariables?: string[];
    sampleVariables?: Record<string, string>;
  }) {
    const sample = input.sampleVariables ?? {
      orderNumber: 'CLP-ORD-2026-000001',
      customerName: input.language === 'bn' ? 'সম্মানিত গ্রাহক' : 'Sample Customer',
      totalAmount: '0.00',
      statusLabel: input.language === 'bn' ? 'নিশ্চিত' : 'Confirmed',
      quoteNumber: 'CLP-QTN-2026-000001',
      shipmentNumber: 'CLP-SHP-2026-000001',
      trackingCode: 'CLP-TRK-2026-SAMPLE',
      courierName: 'Manual Dispatch',
      appUrl: env.APP_URL,
      trackUrl: `${env.APP_URL.replace(/\/$/, '')}/track-order`,
    };
    const titleOut = renderSafeTemplate(input.title, sample, {
      allowedVariables: input.allowedVariables,
    });
    const subjectOut = input.subject
      ? renderSafeTemplate(input.subject, sample, { allowedVariables: input.allowedVariables })
      : null;
    const bodyOut = renderSafeTemplate(input.body, sample, {
      allowedVariables: input.allowedVariables,
    });
    const branded = buildBrandedEmailContent({
      language: input.language,
      title: titleOut.rendered,
      bodyText: bodyOut.rendered,
      actionLabel: input.language === 'bn' ? 'বিস্তারিত দেখুন' : 'View Details',
      actionUrl: `${env.APP_URL.replace(/\/$/, '')}/track-order`,
      branding: DEFAULT_EMAIL_BRANDING,
    });
    return {
      title: titleOut.rendered,
      subject: subjectOut?.rendered ?? null,
      bodyText: bodyOut.rendered,
      htmlPreview: branded.html,
      plainText: branded.text,
      unknownPlaceholders: Array.from(
        new Set([
          ...titleOut.unknownPlaceholders,
          ...(subjectOut?.unknownPlaceholders ?? []),
          ...bodyOut.unknownPlaceholders,
        ]),
      ),
    };
  }

  async listProviders() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM notification_provider_configs ORDER BY channel ASC, provider_code ASC`,
    );
    const smtpEnvActive = isSmtpConfigured();
    const smsEnvActive = isSmsConfigured();
    const waEnvActive = isWhatsAppApiConfigured();

    return rows.map((r) => {
      const channel = String(r.channel) as 'email' | 'sms' | 'whatsapp';
      const cfg = parseJson<Record<string, unknown>>(r.config_json, {});
      const secrets = parseJson<Record<string, unknown>>(r.secrets_encrypted_json, {});
      const hasSecret = Object.keys(secrets).length > 0;
      const envOverrideActive =
        (channel === 'email' && smtpEnvActive) ||
        (channel === 'sms' && smsEnvActive) ||
        (channel === 'whatsapp' && waEnvActive);

      return {
        id: Number(r.id),
        channel,
        providerCode: String(r.provider_code),
        displayName: String(r.display_name),
        isEnabled: envOverrideActive || Boolean(r.is_enabled),
        isActive: Boolean(r.is_active),
        credentialsStatus: envOverrideActive ? 'configured' : String(r.credentials_status),
        source: envOverrideActive ? 'environment' : hasSecret ? 'database_encrypted' : 'unconfigured',
        encryptionKeyConfigured: isSettingsEncryptionKeyConfigured(),
        config: {
          ...cfg,
          ...(channel === 'email' && smtpEnvActive
            ? {
                host: env.SMTP_HOST,
                port: env.SMTP_PORT,
                secure: env.SMTP_SECURE,
                user: env.SMTP_USER,
                fromEmail: env.SMTP_FROM_EMAIL || env.SMTP_USER,
                fromName: env.SMTP_FROM_NAME,
              }
            : {}),
        },
        secretMasked: envOverrideActive
          ? '•••• (ENV)'
          : hasSecret
            ? maskSecretValue('configured')
            : '',
        lastTestedAt: r.last_tested_at,
        lastTestStatus: String(r.last_test_status),
        lastTestMessage: r.last_test_message ? String(r.last_test_message) : null,
        updatedAt: r.updated_at,
      };
    });
  }

  async updateSmtpProvider(
    actorUserId: number,
    input: {
      host: string;
      port: number;
      secure: boolean;
      user: string;
      password?: string;
      fromEmail: string;
      fromName: string;
      isEnabled: boolean;
    },
  ) {
    if (isSmtpConfigured()) {
      throw new AppError(
        'SMTP is currently managed by server environment variables (higher precedence than database settings).',
        409,
        'ENV_OVERRIDE_ACTIVE',
      );
    }
    const existing = await queryRows<RowDataPacket[]>(
      `SELECT id, secrets_encrypted_json FROM notification_provider_configs
       WHERE channel = 'email' AND provider_code = 'smtp_custom' LIMIT 1`,
    );
    const prevSecrets = parseJson<Record<string, EncryptedSecretEnvelope>>(
      existing[0]?.secrets_encrypted_json,
      {},
    );
    let nextSecrets = prevSecrets;

    if (input.password && input.password.trim().length > 0) {
      if (!isSettingsEncryptionKeyConfigured()) {
        throw new AppError(
          'SETTINGS_ENCRYPTION_KEY (minimum 32 chars) must be set on the server before storing SMTP passwords in the database. Alternatively, set SMTP_* environment variables.',
          400,
          'ENCRYPTION_KEY_MISSING',
        );
      }
      nextSecrets = {
        ...prevSecrets,
        password: encryptSecretValue(input.password, env.SETTINGS_ENCRYPTION_KEY),
      };
    }

    const hostCheck = validateExternalHostForProbe(input.host);
    if (!hostCheck.allowed) {
      throw new AppError(hostCheck.reason || 'Invalid SMTP hostname.', 400, 'VALIDATION_ERROR');
    }

    const hasCreds = Boolean(input.host && input.user && nextSecrets.password);
    const cfgJson = JSON.stringify({
      host: input.host.trim(),
      port: input.port,
      secure: input.secure,
      user: input.user.trim(),
      fromEmail: input.fromEmail.trim(),
      fromName: input.fromName.trim(),
      connectionTimeoutMs: 8000,
    });

    await executeStatement(
      `UPDATE notification_provider_configs
       SET is_enabled = ?, config_json = ?, secrets_encrypted_json = ?, credentials_status = ?, updated_by = ?
       WHERE channel = 'email' AND provider_code = 'smtp_custom'`,
      [
        input.isEnabled && hasCreds ? 1 : 0,
        cfgJson,
        JSON.stringify(nextSecrets),
        hasCreds ? 'configured' : 'unconfigured',
        actorUserId,
      ],
    );

    return { updated: true, credentialsStatus: hasCreds ? 'configured' : 'unconfigured' };
  }

  async testSmtpConnection() {
    const smtp = await resolveEffectiveSmtpConfig();
    if (smtp.source === 'unconfigured' || !smtp.host || !smtp.user || !smtp.password) {
      return {
        ok: false,
        stage: 'configuration',
        code: 'SMTP_NOT_CONFIGURED',
        message: 'SMTP host, username, and password are not fully configured.',
      };
    }

    const started = Date.now();
    try {
      await assertSmtpHostSafe(smtp.host);
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: { user: smtp.user, pass: smtp.password },
        connectionTimeout: 6000,
        greetingTimeout: 6000,
        socketTimeout: 8000,
      });
      await transporter.verify();
      const latencyMs = Date.now() - started;
      await executeStatement(
        `UPDATE notification_provider_configs
         SET last_tested_at = UTC_TIMESTAMP(), last_test_status = 'passed', last_test_message = ?
         WHERE channel = 'email' AND provider_code = 'smtp_custom'`,
        [`Verified SMTP connection in ${latencyMs}ms (${smtp.source})`],
      ).catch(() => undefined);
      return {
        ok: true,
        stage: 'verified',
        latencyMs,
        source: smtp.source,
        message: `SMTP connection verified in ${latencyMs}ms.`,
      };
    } catch (error) {
      const classified = classifyDeliveryError(error);
      await executeStatement(
        `UPDATE notification_provider_configs
         SET last_tested_at = UTC_TIMESTAMP(), last_test_status = 'failed', last_test_message = ?
         WHERE channel = 'email' AND provider_code = 'smtp_custom'`,
        [classified.safeMessage],
      ).catch(() => undefined);
      return {
        ok: false,
        stage: classified.category,
        code: classified.code,
        message: classified.safeMessage,
      };
    }
  }

  async sendTestEmail(toEmail: string, language: 'en' | 'bn') {
    const smtp = await resolveEffectiveSmtpConfig();
    if (smtp.source === 'unconfigured' || !smtp.host || !smtp.user || !smtp.password) {
      throw new AppError(
        'SMTP is not configured. Add credentials before sending a test email.',
        400,
        'SMTP_NOT_CONFIGURED',
      );
    }
    await assertSmtpHostSafe(smtp.host);

    const content = buildBrandedEmailContent({
      language,
      title: language === 'bn' ? 'SMTP টেস্ট ইমেইল — কালারল্যাব প্রিন্টার্স' : 'SMTP Test Email — ColorLab Printers',
      bodyText:
        language === 'bn'
          ? 'এটি একটি পরীক্ষামূলক ইমেইল যা নিশ্চিত করে যে আপনার SMTP কনফিগারেশন সঠিকভাবে কাজ করছে।'
          : 'This is a test email confirming that your ColorLab Printers SMTP configuration is working properly.',
      branding: DEFAULT_EMAIL_BRANDING,
    });

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.password },
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 8000,
    });
    const info = await transporter.sendMail({
      from: `"${smtp.fromName}" <${smtp.fromEmail}>`,
      to: toEmail,
      subject:
        language === 'bn'
          ? 'ColorLab Printers — SMTP টেস্ট বার্তা'
          : 'ColorLab Printers — SMTP Test Message',
      text: content.text,
      html: content.html,
    });
    return {
      sent: true,
      messageId: info.messageId ? String(info.messageId) : null,
      source: smtp.source,
    };
  }

  async listQueue(query: { status?: string; channel?: string; page: number; limit: number }) {
    const where: string[] = ['1=1'];
    const params: SqlParam[] = [];
    if (query.status && query.status !== 'all') {
      where.push('q.status = ?');
      params.push(query.status);
    }
    if (query.channel && query.channel !== 'all') {
      where.push('q.channel = ?');
      params.push(query.channel);
    }
    const whereSql = where.join(' AND ');
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM notification_queue q WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const offset = (query.page - 1) * query.limit;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT q.*, u.full_name AS recipient_name
       FROM notification_queue q
       LEFT JOIN users u ON u.id = q.recipient_user_id
       WHERE ${whereSql}
       ORDER BY q.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, query.limit, offset],
    );
    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        recipientUserId: r.recipient_user_id ? Number(r.recipient_user_id) : null,
        recipientName: r.recipient_name ? String(r.recipient_name) : null,
        eventKey: r.event_key ? String(r.event_key) : null,
        channel: String(r.channel),
        priority: String(r.priority ?? 'normal'),
        destination: String(r.destination),
        subject: r.subject ? String(r.subject) : null,
        status: String(r.status),
        attemptCount: Number(r.attempt_count ?? 0),
        maxAttempts: Number(r.max_attempts ?? 4),
        lastError: r.last_error ? String(r.last_error) : null,
        scheduledFor: r.scheduled_for,
        nextRetryAt: r.next_retry_at,
        sentAt: r.sent_at,
        createdAt: r.created_at,
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
      },
    };
  }

  async processQueueBatch(params: {
    actorUserId?: number | null;
    mode?: 'manual' | 'cron' | 'worker';
    batchSize?: number;
  }) {
    const batchSize = Math.max(1, Math.min(params.batchSize ?? env.NOTIFICATION_QUEUE_BATCH_SIZE, 200));
    const leaseId = `worker-${crypto.randomUUID().slice(0, 8)}`;
    const runUuid = crypto.randomUUID();

    await executeStatement(
      `INSERT INTO notification_queue_runs
         (run_uuid, triggered_by_mode, triggered_by_user_id, batch_size, status)
       VALUES (?, ?, ?, ?, 'running')`,
      [runUuid, params.mode ?? 'manual', params.actorUserId ?? null, batchSize],
    );

    // Claim eligible pending items OR recover expired leases safely
    await executeStatement(
      `UPDATE notification_queue
       SET status = 'processing',
           locked_by = ?,
           locked_until = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND)
       WHERE (
         (status = 'pending' AND scheduled_for <= UTC_TIMESTAMP() AND (next_retry_at IS NULL OR next_retry_at <= UTC_TIMESTAMP()))
         OR (status = 'processing' AND locked_until IS NOT NULL AND locked_until < UTC_TIMESTAMP())
       )
       ORDER BY FIELD(priority, 'critical', 'high', 'normal', 'low'), created_at ASC
       LIMIT ?`,
      [leaseId, env.NOTIFICATION_QUEUE_LEASE_SECONDS, batchSize],
    );

    const jobs = await queryRows<RowDataPacket[]>(
      `SELECT * FROM notification_queue WHERE locked_by = ? AND status = 'processing'`,
      [leaseId],
    );

    const smtp = await resolveEffectiveSmtpConfig();
    const smsAdapter = new UnconfiguredSmsAdapter();
    const waAdapter = new UnconfiguredWhatsAppAdapter();

    let sentCount = 0;
    let failedCount = 0;
    let retriedCount = 0;
    let skippedCount = 0;

    for (const job of jobs) {
      const jobId = Number(job.id);
      const channel = String(job.channel) as 'email' | 'sms' | 'whatsapp';
      const attempt = Number(job.attempt_count ?? 0) + 1;
      const maxAttempts = Number(job.max_attempts ?? env.NOTIFICATION_QUEUE_MAX_ATTEMPTS);
      const startMs = Date.now();

      try {
        if (channel === 'email') {
          if (smtp.source === 'unconfigured' || !smtp.host || !smtp.user || !smtp.password) {
            const err = new Error('SMTP_NOT_CONFIGURED') as Error & { code?: string };
            err.code = 'SMTP_NOT_CONFIGURED';
            throw err;
          }
          await assertSmtpHostSafe(smtp.host);
          const transporter = nodemailer.createTransport({
            host: smtp.host,
            port: smtp.port,
            secure: smtp.secure,
            auth: { user: smtp.user, pass: smtp.password },
            connectionTimeout: 6000,
            greetingTimeout: 6000,
            socketTimeout: 8000,
          });
          const branded = buildBrandedEmailContent({
            language: job.language_code === 'bn' ? 'bn' : 'en',
            title: String(job.subject || 'ColorLab Printers Notification'),
            bodyText: String(job.message_body || ''),
            branding: DEFAULT_EMAIL_BRANDING,
          });
          const info = await transporter.sendMail({
            from: `"${smtp.fromName}" <${smtp.fromEmail}>`,
            to: String(job.destination),
            subject: String(job.subject || 'ColorLab Printers Notification'),
            text: branded.text,
            html: branded.html,
          });
          await executeStatement(
            `UPDATE notification_queue
             SET status = 'sent', attempt_count = ?, sent_at = UTC_TIMESTAMP(),
                 locked_by = NULL, locked_until = NULL, last_error = NULL
             WHERE id = ?`,
            [attempt, jobId],
          );
          await executeStatement(
            `INSERT INTO notification_delivery_logs
               (notification_queue_id, channel, attempt_number, provider_name, provider_response, was_successful, latency_ms, provider_message_id)
             VALUES (?, 'email', ?, 'smtp_custom', 'Accepted by SMTP server', 1, ?, ?)`,
            [jobId, attempt, Date.now() - startMs, info.messageId ? String(info.messageId) : null],
          );
          sentCount += 1;
        } else if (channel === 'sms') {
          const res = await smsAdapter.send();
          if (!res.sent) {
            const err = new Error(res.reason) as Error & { code?: string };
            err.code = 'PROVIDER_UNCONFIGURED';
            throw err;
          }
        } else {
          const res = await waAdapter.send({
            destination: String(job.destination),
            message: String(job.message_body || ''),
          });
          if (!res.sent) {
            const err = new Error(res.reason) as Error & { code?: string };
            err.code = 'PROVIDER_UNCONFIGURED';
            throw err;
          }
        }
      } catch (err) {
        const classified = classifyDeliveryError(err);
        const canRetry = classified.retryable && attempt < maxAttempts;
        const delayMins = computeNextRetryDelayMinutes(attempt);

        if (canRetry) {
          await executeStatement(
            `UPDATE notification_queue
             SET status = 'pending', attempt_count = ?, next_retry_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE),
                 locked_by = NULL, locked_until = NULL, last_error = ?
             WHERE id = ?`,
            [attempt, delayMins, classified.safeMessage, jobId],
          );
          retriedCount += 1;
        } else {
          await executeStatement(
            `UPDATE notification_queue
             SET status = 'failed', attempt_count = ?,
                 locked_by = NULL, locked_until = NULL, last_error = ?
             WHERE id = ?`,
            [attempt, classified.safeMessage, jobId],
          );
          if (classified.category === 'configuration') skippedCount += 1;
          else failedCount += 1;
        }

        await executeStatement(
          `INSERT INTO notification_delivery_logs
             (notification_queue_id, channel, attempt_number, provider_name, provider_response, error_code, error_category, was_successful, latency_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
          [
            jobId,
            channel,
            attempt,
            channel === 'email' ? 'smtp_custom' : channel === 'sms' ? 'sms_bd_generic' : 'whatsapp_cloud_api',
            classified.safeMessage,
            classified.code,
            classified.category,
            Date.now() - startMs,
          ],
        );
      }
    }

    const finalStatus =
      failedCount > 0 && sentCount > 0
        ? 'partial_failure'
        : failedCount > 0 && sentCount === 0
          ? 'failed'
          : 'completed';

    await executeStatement(
      `UPDATE notification_queue_runs
       SET claimed_count = ?, sent_count = ?, failed_count = ?, retried_count = ?, skipped_count = ?,
           status = ?, finished_at = UTC_TIMESTAMP()
       WHERE run_uuid = ?`,
      [jobs.length, sentCount, failedCount, retriedCount, skippedCount, finalStatus, runUuid],
    );

    return {
      runUuid,
      claimedCount: jobs.length,
      sentCount,
      failedCount,
      retriedCount,
      skippedCount,
      status: finalStatus,
    };
  }

  async retryQueueItem(queueId: number) {
    const res = await executeStatement(
      `UPDATE notification_queue
       SET status = 'pending', next_retry_at = UTC_TIMESTAMP(), locked_by = NULL, locked_until = NULL, last_error = NULL
       WHERE id = ? AND status IN ('failed', 'cancelled')`,
      [queueId],
    );
    if (res.affectedRows === 0) {
      throw new AppError('Queue item is not eligible for retry.', 404, 'QUEUE_ITEM_NOT_RETRYABLE');
    }
    return { retried: true };
  }

  async cancelQueueItem(queueId: number) {
    const res = await executeStatement(
      `UPDATE notification_queue
       SET status = 'cancelled', locked_by = NULL, locked_until = NULL
       WHERE id = ? AND status IN ('pending', 'failed')`,
      [queueId],
    );
    if (res.affectedRows === 0) {
      throw new AppError('Queue item cannot be cancelled.', 404, 'QUEUE_ITEM_NOT_CANCELLABLE');
    }
    return { cancelled: true };
  }

  async listDeliveryLogs(query: { channel?: string; page: number; limit: number }) {
    const where: string[] = ['1=1'];
    const params: SqlParam[] = [];
    if (query.channel && query.channel !== 'all') {
      where.push('l.channel = ?');
      params.push(query.channel);
    }
    const whereSql = where.join(' AND ');
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM notification_delivery_logs l WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const offset = (query.page - 1) * query.limit;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT l.*, q.destination, q.event_key, q.subject
       FROM notification_delivery_logs l
       INNER JOIN notification_queue q ON q.id = l.notification_queue_id
       WHERE ${whereSql}
       ORDER BY l.attempted_at DESC
       LIMIT ? OFFSET ?`,
      [...params, query.limit, offset],
    );
    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        queueId: Number(r.notification_queue_id),
        channel: r.channel ? String(r.channel) : 'email',
        eventKey: r.event_key ? String(r.event_key) : null,
        destination: String(r.destination),
        subject: r.subject ? String(r.subject) : null,
        attemptNumber: Number(r.attempt_number),
        providerName: String(r.provider_name),
        providerResponse: r.provider_response ? String(r.provider_response) : null,
        errorCode: r.error_code ? String(r.error_code) : null,
        errorCategory: r.error_category ? String(r.error_category) : null,
        wasSuccessful: Boolean(r.was_successful),
        latencyMs: r.latency_ms !== null && r.latency_ms !== undefined ? Number(r.latency_ms) : null,
        attemptedAt: r.attempted_at,
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
      },
    };
  }

  async getUserPreferences(userId: number) {
    const [channels, rules, consents] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT channel, is_enabled FROM notification_preferences WHERE user_id = ?`,
        [userId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT category, channel, is_enabled, language_override FROM notification_preference_rules WHERE user_id = ?`,
        [userId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT channel, consent_type, is_granted, recorded_at FROM notification_consents WHERE user_id = ?`,
        [userId],
      ),
    ]);

    return {
      channels: channels.map((c) => ({
        channel: String(c.channel) as NotificationChannel,
        isEnabled: Boolean(c.is_enabled),
      })),
      rules: rules.map((r) => ({
        category: String(r.category) as NotificationCategory,
        channel: String(r.channel) as NotificationChannel,
        isEnabled: Boolean(r.is_enabled),
        languageOverride: r.language_override ? String(r.language_override) : null,
      })),
      consents: consents.map((c) => ({
        channel: String(c.channel),
        consentType: String(c.consent_type),
        isGranted: Boolean(c.is_granted),
        recordedAt: c.recorded_at,
      })),
      securityNotice: 'Critical security alerts cannot be disabled.',
    };
  }

  async updateUserPreferences(
    userId: number,
    input: {
      channels?: Array<{ channel: NotificationChannel; isEnabled: boolean }>;
      rules?: Array<{
        category: NotificationCategory;
        channel: NotificationChannel;
        isEnabled: boolean;
        languageOverride?: 'en' | 'bn' | null;
      }>;
    },
  ) {
    if (input.channels) {
      for (const ch of input.channels) {
        await executeStatement(
          `INSERT INTO notification_preferences (user_id, channel, is_enabled)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE is_enabled = VALUES(is_enabled)`,
          [userId, ch.channel, ch.isEnabled ? 1 : 0],
        );
      }
    }
    if (input.rules) {
      for (const rule of input.rules) {
        if (rule.category === 'security' && !rule.isEnabled) {
          throw new AppError(
            'Security notification preferences cannot be disabled.',
            400,
            'SECURITY_PREFERENCE_LOCKED',
          );
        }
        await executeStatement(
          `INSERT INTO notification_preference_rules (user_id, category, channel, is_enabled, language_override)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE is_enabled = VALUES(is_enabled), language_override = VALUES(language_override)`,
          [userId, rule.category, rule.channel, rule.isEnabled ? 1 : 0, rule.languageOverride ?? null],
        );
      }
    }
    return this.getUserPreferences(userId);
  }

  async checkEventAllowed(params: {
    eventKey: string;
    channel: NotificationChannel;
    userId: number;
  }) {
    const [evRows, prefRows, flagRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT * FROM notification_events WHERE event_key = ? LIMIT 1`,
        [params.eventKey],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT is_enabled FROM notification_preferences WHERE user_id = ? AND channel = ? LIMIT 1`,
        [params.userId, params.channel],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT flag_key, is_enabled FROM feature_flags WHERE flag_key IN ('email_notifications_enabled','sms_notifications_enabled','whatsapp_api_enabled')`,
      ),
    ]);
    const ev = evRows[0];
    if (!ev) return { deliver: false, reason: 'event_not_found' };
    const flagMap = new Map(flagRows.map((f) => [String(f.flag_key), Boolean(f.is_enabled)]));
    const globalEnabled =
      params.channel === 'email'
        ? Boolean(flagMap.get('email_notifications_enabled'))
        : params.channel === 'sms'
          ? Boolean(flagMap.get('sms_notifications_enabled'))
          : params.channel === 'whatsapp'
            ? Boolean(flagMap.get('whatsapp_api_enabled'))
            : true;

    const chanFlag =
      params.channel === 'in_app'
        ? Boolean(ev.in_app_enabled)
        : params.channel === 'email'
          ? Boolean(ev.email_enabled)
          : params.channel === 'sms'
            ? Boolean(ev.sms_enabled)
            : Boolean(ev.whatsapp_enabled);

    return shouldDeliverToRecipient({
      eventActive: Boolean(ev.is_active),
      channelEnabledForEvent: chanFlag,
      securityMandatory: Boolean(ev.security_mandatory),
      category: String(ev.category) as NotificationCategory,
      channel: params.channel,
      globalChannelFlagEnabled: globalEnabled,
      userPreferenceEnabled: prefRows[0] ? Boolean(prefRows[0].is_enabled) : null,
    });
  }
}

export const notificationsService = new NotificationsService();

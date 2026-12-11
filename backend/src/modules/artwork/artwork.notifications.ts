import nodemailer from 'nodemailer';
import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { env, isSmtpConfigured } from '../../config/env.js';

export type ArtworkNotificationEventKey =
  | 'artwork_uploaded'
  | 'design_request_submitted'
  | 'designer_assigned'
  | 'artwork_correction_required'
  | 'artwork_proof_submitted'
  | 'artwork_customer_approval_required'
  | 'artwork_revision_requested'
  | 'artwork_revised_proof_submitted'
  | 'artwork_approved'
  | 'artwork_approval_invalidated'
  | 'artwork_production_ready';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function recordArtworkNotificationTx(
  conn: PoolConnection,
  params: {
    recipientUserId: number | null;
    recipientEmail?: string | null;
    eventKey: ArtworkNotificationEventKey;
    titleEn: string;
    titleBn: string;
    bodyEn: string;
    bodyBn: string;
    referenceId: number;
    sendEmailWhenConfigured?: boolean;
  },
): Promise<{ inAppSaved: boolean; queuedEmailId: number | null }> {
  let inAppSaved = false;
  if (params.recipientUserId) {
    await conn
      .execute(
        `INSERT INTO notifications (
          recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
        ) VALUES (?, ?, ?, ?, ?, ?, 'design_request', ?)`,
        [
          params.recipientUserId,
          params.eventKey,
          params.titleEn.slice(0, 200),
          params.titleBn.slice(0, 200),
          params.bodyEn.slice(0, 1000),
          params.bodyBn.slice(0, 1000),
          params.referenceId,
        ],
      )
      .then(() => {
        inAppSaved = true;
      })
      .catch(() => undefined);
  }

  let queuedEmailId: number | null = null;
  if (params.sendEmailWhenConfigured && params.recipientEmail) {
    const [qRes] = await conn
      .execute<ResultSetHeader>(
        `INSERT INTO notification_queue (
          recipient_user_id, channel, destination, subject, message_body, status
        ) VALUES (?, 'email', ?, ?, ?, 'pending')`,
        [
          params.recipientUserId,
          params.recipientEmail.slice(0, 191),
          `ColorLab Printers — ${params.titleEn}`.slice(0, 200),
          params.bodyEn,
        ],
      )
      .catch(() => [{ insertId: 0 } as ResultSetHeader]);
    if (qRes.insertId) {
      queuedEmailId = Number(qRes.insertId);
    }
  }

  return { inAppSaved, queuedEmailId };
}

/**
 * Attempts real SMTP dispatch ONLY after transaction commit when SMTP credentials are configured.
 * Never falsely marks status = 'sent' when SMTP is unconfigured or fails.
 */
export async function dispatchQueuedArtworkEmailBestEffort(params: {
  queueId: number | null;
  to: string | null | undefined;
  subject: string;
  bodyText: string;
}): Promise<{ dispatched: boolean; reason?: string }> {
  if (!params.queueId || !params.to) {
    return { dispatched: false, reason: 'NO_QUEUE_OR_RECIPIENT' };
  }
  if (!isSmtpConfigured()) {
    return { dispatched: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  const { executeStatement } = await import('../../config/database.js');
  try {
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
    const fromEmail = env.SMTP_FROM_EMAIL || env.SMTP_USER;
    const html = `<div style="font-family:Arial,sans-serif;color:#142B4A;padding:20px;border:1px solid #e2e8f0;border-radius:10px;"><h2 style="margin:0 0 12px;">ColorLab Printers</h2><p style="font-size:14px;line-height:1.6;">${escapeHtml(params.bodyText)}</p><p style="font-size:12px;color:#64748b;margin-top:20px;">Laksam Bypass, Cumilla, Bangladesh · 01575820538</p></div>`;
    await transporter.sendMail({
      from: `"${env.SMTP_FROM_NAME}" <${fromEmail}>`,
      to: params.to,
      subject: params.subject,
      text: params.bodyText,
      html,
    });
    await executeStatement(
      `UPDATE notification_queue SET status = 'sent', attempt_count = attempt_count + 1, sent_at = NOW() WHERE id = ?`,
      [params.queueId],
    );
    await executeStatement(
      `INSERT INTO notification_delivery_logs (notification_queue_id, attempt_number, provider_name, provider_response, was_successful) VALUES (?, 1, 'smtp', 'Sent via configured SMTP relay', 1)`,
      [params.queueId],
    );
    return { dispatched: true };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message.slice(0, 480) : 'SMTP delivery failed';
    await executeStatement(
      `UPDATE notification_queue SET status = 'failed', attempt_count = attempt_count + 1 WHERE id = ?`,
      [params.queueId],
    ).catch(() => undefined);
    await executeStatement(
      `INSERT INTO notification_delivery_logs (notification_queue_id, attempt_number, provider_name, provider_response, was_successful) VALUES (?, 1, 'smtp', ?, 0)`,
      [params.queueId, errMsg],
    ).catch(() => undefined);
    return { dispatched: false, reason: 'SMTP_DELIVERY_FAILED' };
  }
}

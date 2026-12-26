import crypto from 'node:crypto';

export type NotificationChannel = 'in_app' | 'email' | 'sms' | 'whatsapp';
export type NotificationPriority = 'low' | 'normal' | 'high' | 'critical';
export type NotificationCategory =
  | 'security'
  | 'account'
  | 'order'
  | 'quotation'
  | 'artwork'
  | 'production'
  | 'inventory'
  | 'purchase'
  | 'payment'
  | 'accounting'
  | 'delivery'
  | 'system'
  | 'marketing';

export type DeliveryErrorCategory =
  | 'temporary'
  | 'permanent'
  | 'configuration'
  | 'validation'
  | 'recipient';

export interface NotificationBranding {
  businessNameEn: string;
  businessNameBn: string;
  addressEn: string;
  addressBn: string;
  phone: string;
  primaryColor: string;
  accentColor: string;
  websiteUrl?: string;
}

export const DEFAULT_EMAIL_BRANDING: NotificationBranding = {
  businessNameEn: 'ColorLab Printers',
  businessNameBn: 'কালারল্যাব প্রিন্টার্স',
  addressEn: 'Laksam Bypass, Cumilla, Bangladesh',
  addressBn: 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ',
  phone: '01575820538',
  primaryColor: '#142B4A',
  accentColor: '#F28C28',
  websiteUrl: 'https://colorlabprinters.com',
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeSafeHttpUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeColorHex(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed : fallback;
}

/**
 * Strictly replaces {{variableName}} placeholders using an explicit allowlist.
 * Zero eval, zero prototype traversal, zero SSTI.
 */
export function renderSafeTemplate(
  template: string,
  variables: Record<string, unknown>,
  options: {
    allowedVariables?: readonly string[];
    escapeForHtml?: boolean;
  } = {},
): { rendered: string; unknownPlaceholders: string[]; usedVariables: string[] } {
  const allowSet =
    options.allowedVariables && options.allowedVariables.length > 0
      ? new Set(options.allowedVariables)
      : null;

  const unknownPlaceholders = new Set<string>();
  const usedVariables = new Set<string>();

  const rendered = template.replace(/\{\{\s*([a-zA-Z0-9_]{1,64})\s*\}\}/g, (_match, rawKey: string) => {
    const key = rawKey.trim();
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      unknownPlaceholders.add(key);
      return '';
    }
    if (allowSet && !allowSet.has(key)) {
      unknownPlaceholders.add(key);
      return '';
    }
    if (!Object.prototype.hasOwnProperty.call(variables, key)) {
      unknownPlaceholders.add(key);
      return '';
    }
    usedVariables.add(key);
    const val = variables[key];
    const asString = val === null || val === undefined ? '' : String(val);
    return options.escapeForHtml ? escapeHtml(asString) : asString;
  });

  return {
    rendered,
    unknownPlaceholders: Array.from(unknownPlaceholders),
    usedVariables: Array.from(usedVariables),
  };
}

export function buildNotificationIdempotencyKey(parts: {
  eventKey: string;
  channel: NotificationChannel;
  recipientKey: string | number;
  referenceType?: string | null;
  referenceId?: string | number | null;
  bucket?: string;
}): string {
  const raw = [
    parts.eventKey,
    parts.channel,
    String(parts.recipientKey),
    parts.referenceType ?? 'none',
    parts.referenceId !== null && parts.referenceId !== undefined ? String(parts.referenceId) : '0',
    parts.bucket ?? '',
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 48);
}

export function deduplicateRecipients<T extends { userId?: number | null; email?: string | null; phone?: string | null }>(
  recipients: T[],
  channel: NotificationChannel,
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const r of recipients) {
    const key =
      channel === 'in_app'
        ? r.userId
          ? `u:${r.userId}`
          : ''
        : channel === 'email'
          ? (r.email ?? '').trim().toLowerCase()
          : (r.phone ?? '').replace(/\D+/g, '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(r);
  }
  return result;
}

export function shouldDeliverToRecipient(params: {
  eventActive: boolean;
  channelEnabledForEvent: boolean;
  securityMandatory: boolean;
  category: NotificationCategory;
  channel: NotificationChannel;
  globalChannelFlagEnabled: boolean;
  userPreferenceEnabled: boolean | null;
  marketingConsentGranted?: boolean;
}): { deliver: boolean; reason: string } {
  if (!params.eventActive) {
    return { deliver: false, reason: 'event_disabled' };
  }
  if (!params.securityMandatory && !params.channelEnabledForEvent) {
    return { deliver: false, reason: 'channel_disabled_for_event' };
  }
  if (params.channel !== 'in_app' && !params.globalChannelFlagEnabled && !params.securityMandatory) {
    return { deliver: false, reason: 'global_channel_disabled' };
  }
  if (params.securityMandatory) {
    return { deliver: true, reason: 'security_mandatory' };
  }
  if (params.category === 'marketing' && params.channel !== 'in_app') {
    if (!params.marketingConsentGranted) {
      return { deliver: false, reason: 'marketing_consent_required' };
    }
  }
  if (params.userPreferenceEnabled === false) {
    return { deliver: false, reason: 'user_opted_out' };
  }
  return { deliver: true, reason: 'allowed' };
}

export function buildBrandedEmailContent(params: {
  language: 'en' | 'bn';
  title: string;
  bodyText: string;
  actionLabel?: string;
  actionUrl?: string | null;
  branding?: Partial<NotificationBranding>;
}): { html: string; text: string } {
  const b: NotificationBranding = {
    ...DEFAULT_EMAIL_BRANDING,
    ...params.branding,
  };
  const primary = sanitizeColorHex(b.primaryColor, DEFAULT_EMAIL_BRANDING.primaryColor);
  const accent = sanitizeColorHex(b.accentColor, DEFAULT_EMAIL_BRANDING.accentColor);
  const isBn = params.language === 'bn';
  const brandTitle = escapeHtml(isBn ? b.businessNameBn : b.businessNameEn);
  const address = escapeHtml(isBn ? b.addressBn : b.addressEn);
  const phone = escapeHtml(b.phone);
  const safeTitle = escapeHtml(params.title);
  const safeParagraphs = params.bodyText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">${escapeHtml(p).replaceAll('\n', '<br />')}</p>`,
    )
    .join('');

  const safeActionUrl = sanitizeSafeHttpUrl(params.actionUrl);
  const ctaHtml =
    safeActionUrl && params.actionLabel
      ? `<p style="margin:22px 0 8px;">
           <a href="${escapeHtml(safeActionUrl)}" style="display:inline-block;background-color:${accent};color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 22px;border-radius:8px;">
             ${escapeHtml(params.actionLabel)}
           </a>
         </p>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="${isBn ? 'bn' : 'en'}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#F7F8FA;font-family:'Plus Jakarta Sans','Hind Siliguri',Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background-color:${primary};padding:20px 24px;border-bottom:4px solid ${accent};">
        <div style="font-size:19px;font-weight:700;color:#FFFFFF;letter-spacing:0.2px;">${brandTitle}</div>
        <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">${address}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 24px;">
        <h1 style="margin:0 0 14px;font-size:18px;font-weight:700;color:${primary};">${safeTitle}</h1>
        ${safeParagraphs}
        ${ctaHtml}
      </td>
    </tr>
    <tr>
      <td style="background-color:#F7F8FA;padding:16px 24px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.5;">
        <div><strong>${brandTitle}</strong> · ${address}</div>
        <div>${isBn ? 'ফোন' : 'Phone'}: ${phone}</div>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    isBn ? b.businessNameBn : b.businessNameEn,
    '='.repeat(40),
    params.title,
    '',
    params.bodyText.trim(),
  ];
  if (safeActionUrl && params.actionLabel) {
    textLines.push('', `${params.actionLabel}: ${safeActionUrl}`);
  }
  textLines.push('', `${isBn ? b.addressBn : b.addressEn} | ${b.phone}`);

  return { html, text: textLines.join('\n') };
}

export function classifyDeliveryError(error: unknown): {
  category: DeliveryErrorCategory;
  code: string;
  retryable: boolean;
  safeMessage: string;
} {
  const err = error as { code?: string; responseCode?: number; message?: string } | null;
  const code = String(err?.code ?? '').toUpperCase();
  const responseCode = Number(err?.responseCode ?? 0);
  const rawMsg = String(err?.message ?? 'Delivery failed').slice(0, 220);

  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    return {
      category: 'configuration',
      code: 'SMTP_AUTH_FAILED',
      retryable: false,
      safeMessage: 'SMTP authentication failed. Verify username and password before retrying.',
    };
  }
  if (code === 'SMTP_NOT_CONFIGURED' || code === 'PROVIDER_UNCONFIGURED') {
    return {
      category: 'configuration',
      code: code || 'PROVIDER_UNCONFIGURED',
      retryable: false,
      safeMessage: 'Messaging provider is not configured yet.',
    };
  }
  if (responseCode >= 550 && responseCode < 560) {
    return {
      category: 'recipient',
      code: `SMTP_${responseCode}`,
      retryable: false,
      safeMessage: 'Recipient mailbox rejected the message.',
    };
  }
  if (
    code === 'ETIMEDOUT' ||
    code === 'ECONNECTION' ||
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    code === 'EAI_AGAIN' ||
    (responseCode >= 400 && responseCode < 500)
  ) {
    return {
      category: 'temporary',
      code: code || `SMTP_${responseCode}`,
      retryable: true,
      safeMessage: 'Temporary network or mail server error; scheduled for retry.',
    };
  }
  if (code === 'EDNS' || code === 'ENOTFOUND') {
    return {
      category: 'configuration',
      code: 'DNS_LOOKUP_FAILED',
      retryable: false,
      safeMessage: 'Could not resolve provider hostname.',
    };
  }
  if (code === 'SSRF_BLOCKED') {
    return {
      category: 'validation',
      code: 'SSRF_BLOCKED',
      retryable: false,
      safeMessage: 'Destination host is blocked by security policy.',
    };
  }
  return {
    category: 'permanent',
    code: code || 'DELIVERY_FAILED',
    retryable: false,
    safeMessage: rawMsg.replace(/password\S*/gi, '[redacted]'),
  };
}

export function computeNextRetryDelayMinutes(attemptNumber: number): number {
  const baseMinutes = [2, 10, 30, 120, 360];
  const idx = Math.max(0, Math.min(attemptNumber - 1, baseMinutes.length - 1));
  return baseMinutes[idx];
}

export function buildManualWhatsAppContactLink(phoneNumber: string, messageText: string): string {
  const digits = phoneNumber.replace(/\D+/g, '');
  const normalized = digits.startsWith('0') && digits.length === 11 ? `88${digits}` : digits;
  const safeDigits = normalized.length >= 10 && normalized.length <= 15 ? normalized : '8801575820538';
  return `https://wa.me/${safeDigits}?text=${encodeURIComponent(messageText.slice(0, 600))}`;
}

export interface MessagingProviderAdapter {
  readonly channel: 'sms' | 'whatsapp';
  readonly providerCode: string;
  readonly isConfigured: boolean;
  send(input: { destination: string; message: string }): Promise<{
    sent: boolean;
    providerMessageId?: string;
    reason?: string;
    manualFallbackUrl?: string;
  }>;
}

export class UnconfiguredSmsAdapter implements MessagingProviderAdapter {
  readonly channel = 'sms' as const;
  readonly providerCode = 'sms_bd_generic';
  readonly isConfigured = false;

  async send(): Promise<{ sent: boolean; reason: string }> {
    return {
      sent: false,
      reason: 'SMS_PROVIDER_UNCONFIGURED',
    };
  }
}

export class UnconfiguredWhatsAppAdapter implements MessagingProviderAdapter {
  readonly channel = 'whatsapp' as const;
  readonly providerCode = 'whatsapp_cloud_api';
  readonly isConfigured = false;

  async send(input: { destination: string; message: string }): Promise<{
    sent: boolean;
    reason: string;
    manualFallbackUrl: string;
  }> {
    return {
      sent: false,
      reason: 'WHATSAPP_API_UNCONFIGURED',
      manualFallbackUrl: buildManualWhatsAppContactLink(input.destination, input.message),
    };
  }
}

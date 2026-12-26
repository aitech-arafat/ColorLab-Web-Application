import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBrandedEmailContent,
  buildManualWhatsAppContactLink,
  buildNotificationIdempotencyKey,
  classifyDeliveryError,
  computeNextRetryDelayMinutes,
  deduplicateRecipients,
  renderSafeTemplate,
  shouldDeliverToRecipient,
} from '../src/modules/notifications/notifications.pure.js';
import {
  buildCsvDocument,
  buildPrintableReportHtml,
  buildXlsxBuffer,
  canAccessReport,
  REPORT_REGISTRY,
  sanitizeSpreadsheetCell,
} from '../src/modules/reports/reports.pure.js';
import {
  decryptSecretValue,
  encryptSecretValue,
  enforceSecurityMinimums,
  evaluateMaintenanceAccess,
  filterPublicSettings,
  maskSecretValue,
  resolveSettingWithPrecedence,
  validateBrandingAssetBuffer,
  validateDocumentPrefix,
  validateExternalHostForProbe,
} from '../src/modules/settings/settings.pure.js';

describe('Phase 14 — Notifications, Reporting & Settings Pure Engines', () => {
  it('renders templates safely with allowlist and blocks prototype traversal / SSTI', () => {
    const res = renderSafeTemplate(
      'Hello {{customer_name}}, {{__proto__}} {{constructor}} {{unknown_var}}',
      { customer_name: '<script>alert(1)</script>' },
      { allowedVariables: ['customer_name'], escapeForHtml: true },
    );
    assert.equal(res.rendered.includes('<script>'), false);
    assert.equal(res.rendered.includes('&lt;script&gt;'), true);
    assert.deepEqual(res.usedVariables, ['customer_name']);
    assert.equal(res.unknownPlaceholders.includes('__proto__'), true);
    assert.equal(res.unknownPlaceholders.includes('constructor'), true);
    assert.equal(res.unknownPlaceholders.includes('unknown_var'), true);
  });

  it('builds deterministic idempotency keys and deduplicates recipients per channel', () => {
    const k1 = buildNotificationIdempotencyKey({
      eventKey: 'orders.order_created',
      channel: 'email',
      recipientKey: 42,
      referenceType: 'order',
      referenceId: 1001,
    });
    const k2 = buildNotificationIdempotencyKey({
      eventKey: 'orders.order_created',
      channel: 'email',
      recipientKey: 42,
      referenceType: 'order',
      referenceId: 1001,
    });
    assert.equal(k1, k2);
    assert.equal(k1.length, 48);

    const dedup = deduplicateRecipients(
      [
        { email: 'USER@ColorLab.local' },
        { email: 'user@colorlab.local' },
        { email: 'other@colorlab.local' },
      ],
      'email',
    );
    assert.equal(dedup.length, 2);
  });

  it('prevents disabling security-mandatory alerts and requires consent for marketing', () => {
    const sec = shouldDeliverToRecipient({
      eventActive: true,
      channelEnabledForEvent: false,
      securityMandatory: true,
      category: 'security',
      channel: 'email',
      globalChannelFlagEnabled: false,
      userPreferenceEnabled: false,
    });
    assert.equal(sec.deliver, true);
    assert.equal(sec.reason, 'security_mandatory');

    const mkt = shouldDeliverToRecipient({
      eventActive: true,
      channelEnabledForEvent: true,
      securityMandatory: false,
      category: 'marketing',
      channel: 'email',
      globalChannelFlagEnabled: true,
      userPreferenceEnabled: true,
      marketingConsentGranted: false,
    });
    assert.equal(mkt.deliver, false);
    assert.equal(mkt.reason, 'marketing_consent_required');
  });

  it('escapes HTML in branded email content, rejects unsafe action URLs, and builds wa.me fallback', () => {
    const email = buildBrandedEmailContent({
      language: 'bn',
      title: 'অর্ডার আপডেট <b>test</b>',
      bodyText: 'আপনার অর্ডারটি নিশ্চিত হয়েছে।',
      actionLabel: 'View',
      actionUrl: 'javascript:alert(1)',
    });
    assert.equal(email.html.includes('<b>test</b>'), false);
    assert.equal(email.html.includes('javascript:'), false);
    assert.equal(email.html.includes('কালারল্যাব প্রিন্টার্স'), true);

    const wa = buildManualWhatsAppContactLink('+880 1575-820538', 'Hello ColorLab');
    assert.equal(wa.startsWith('https://wa.me/8801575820538?text='), true);
  });

  it('classifies delivery errors and calculates exponential retry backoff', () => {
    assert.equal(classifyDeliveryError({ code: 'ETIMEDOUT' }).category, 'temporary');
    assert.equal(classifyDeliveryError({ code: 'ETIMEDOUT' }).retryable, true);
    assert.equal(classifyDeliveryError({ responseCode: 535 }).category, 'configuration');
    assert.equal(classifyDeliveryError({ responseCode: 535 }).retryable, false);
    assert.ok(computeNextRetryDelayMinutes(1) < computeNextRetryDelayMinutes(3));
    assert.ok(computeNextRetryDelayMinutes(5) <= 360);
  });

  it('neutralizes spreadsheet formula injection in CSV and produces valid OOXML XLSX archive', () => {
    assert.equal(sanitizeSpreadsheetCell('=CMD|"/C calc"!A0'), '\'=CMD|"/C calc"!A0');
    assert.equal(sanitizeSpreadsheetCell('+1+2'), '\'+1+2');
    assert.equal(sanitizeSpreadsheetCell('Normal Text'), 'Normal Text');

    const csv = buildCsvDocument(['name', 'note'], [{ name: 'Alice', note: '=SUM(A1:A2)' }]);
    assert.equal(csv.includes("'=SUM(A1:A2)"), true);

    const xlsx = buildXlsxBuffer({
      sheetName: 'Orders Report',
      columns: ['order_number', 'total'],
      rows: [{ order_number: 'ORD-001', total: 1500 }],
    });
    // PK\x03\x04 ZIP local file header signature
    assert.equal(xlsx[0], 0x50);
    assert.equal(xlsx[1], 0x4b);
    assert.equal(xlsx[2], 0x03);
    assert.equal(xlsx[3], 0x04);

    const html = buildPrintableReportHtml({
      title: 'Sales <script>',
      subtitle: '2026-01-01 to 2026-01-31',
      generatedAtDhaka: 'Jan 31, 2026',
      columns: ['item'],
      rows: [{ item: '<b>Card</b>' }],
      language: 'en',
    });
    assert.equal(html.includes('<script>'), false);
    assert.equal(html.includes('<b>Card</b>'), false);
  });

  it('enforces report registry completeness and permission checks', () => {
    assert.equal(REPORT_REGISTRY.length, 12);
    const execReport = REPORT_REGISTRY.find((r) => r.key === 'executive_overview')!;
    assert.equal(canAccessReport(execReport, ['reports.view_executive']), true);
    assert.equal(canAccessReport(execReport, ['delivery.view_assigned']), false);
  });

  it('resolves settings precedence, filters public allowlist, and encrypts/decrypts secrets via AES-256-GCM', () => {
    assert.equal(
      resolveSettingWithPrecedence({
        envValue: 'ENV',
        installerValue: 'INST',
        dbValue: 'DB',
        defaultValue: 'DEF',
      }).source,
      'environment',
    );
    assert.equal(
      resolveSettingWithPrecedence({ installerValue: 'INST', dbValue: 'DB' }).source,
      'installer',
    );

    const pub = filterPublicSettings({
      business_name: 'ColorLab Printers',
      smtp_password: 'super-secret-password',
      social_facebook_url: 'javascript:alert(1)',
      business_website: 'https://colorlabprinters.com',
    });
    assert.equal('smtp_password' in pub, false);
    assert.equal(pub.social_facebook_url, '');
    assert.equal(pub.business_website, 'https://colorlabprinters.com/');

    const key = 'a-strong-master-encryption-key-with-more-than-32-chars';
    const env = encryptSecretValue('my-smtp-secret-token', key);
    assert.equal(env.alg, 'aes-256-gcm');
    assert.equal(decryptSecretValue(env, key), 'my-smtp-secret-token');
    assert.equal(maskSecretValue('my-smtp-secret-token'), '••••oken');
  });

  it('blocks loopback/private hosts, enforces security minimums, detects prefix collisions, and checks branding SVGs', () => {
    assert.equal(validateExternalHostForProbe('127.0.0.1').allowed, false);
    assert.equal(validateExternalHostForProbe('169.254.169.254').allowed, false);
    assert.equal(validateExternalHostForProbe('192.168.1.5').allowed, false);
    assert.equal(validateExternalHostForProbe('smtp.gmail.com').allowed, true);

    assert.equal(enforceSecurityMinimums('security_password_min_length', '4').valid, false);
    assert.equal(enforceSecurityMinimums('security_password_min_length', '12').valid, true);

    assert.equal(validateDocumentPrefix('INV-', ['INV-', 'ORD-']).valid, false);
    assert.equal(validateDocumentPrefix('QUO', ['INV-', 'ORD-']).normalized, 'QUO-');

    const badSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    assert.equal(validateBrandingAssetBuffer(badSvg, 'image/svg+xml').valid, false);
    const eventSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
    assert.equal(validateBrandingAssetBuffer(eventSvg, 'image/svg+xml').valid, false);
    const safeSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
    assert.equal(validateBrandingAssetBuffer(safeSvg, 'image/svg+xml').valid, true);
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    assert.equal(validateBrandingAssetBuffer(pngHeader, 'image/png').ext, 'png');
  });

  it('keeps recovery routes and admin roles accessible during maintenance mode', () => {
    assert.equal(
      evaluateMaintenanceAccess({
        maintenanceEnabled: true,
        envOverride: 'auto',
        requestPath: '/api/v1/health',
        userRoles: ['customer'],
      }).blocked,
      false,
    );
    assert.equal(
      evaluateMaintenanceAccess({
        maintenanceEnabled: true,
        envOverride: 'auto',
        requestPath: '/api/v1/orders',
        userRoles: ['super_admin'],
      }).blocked,
      false,
    );
    assert.equal(
      evaluateMaintenanceAccess({
        maintenanceEnabled: true,
        envOverride: 'auto',
        requestPath: '/api/v1/orders',
        userRoles: ['customer'],
      }).blocked,
      true,
    );
  });
});

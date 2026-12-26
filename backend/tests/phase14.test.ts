import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('ColorLab Printers — Phase 14 API Security & Honest Unconfigured Boundaries', () => {
  it('returns only allowlisted safe public settings without leaking internal or secret keys', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/public/settings');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const data = res.body.data;
    expect(data.settings).toBeDefined();
    expect(data.settings.business_name).toBe('ColorLab Printers');
    expect(data.settings.business_phone).toBe('01575820538');
    const serialized = JSON.stringify(data).toLowerCase();
    expect(serialized).not.toContain('smtp_password');
    expect(serialized).not.toContain('api_key');
    expect(serialized).not.toContain('encryption_key');
  });

  it('rejects unauthenticated access to admin settings, notifications mgmt, and centralized reports', async () => {
    const app = await createApp();
    const endpoints = [
      '/api/v1/admin/settings',
      '/api/v1/admin/settings/health',
      '/api/v1/admin/settings/backups',
      '/api/v1/admin/notifications/providers',
      '/api/v1/admin/notifications/events',
      '/api/v1/admin/notifications/templates',
      '/api/v1/admin/reports/registry',
      '/api/v1/admin/reports/saved',
      '/api/v1/admin/reports/exports',
    ];
    for (const url of endpoints) {
      const res = await request(app).get(url);
      expect([401, 503]).toContain(res.status);
    }
  });

  it('protects customer notification preferences and health endpoint contract', async () => {
    const app = await createApp();
    const prefs = await request(app).get('/api/v1/customer/notifications/preferences');
    expect([401, 503]).toContain(prefs.status);

    const ready = await request(app).get('/api/v1/ready');
    expect([200, 503]).toContain(ready.status);
    if (ready.status === 503) {
      expect(ready.body.ok).toBe(false);
      expect(ready.body.database).toBeDefined();
    }
  });
});

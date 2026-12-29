import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { injectAdminBasePathMeta } from '../src/modules/seo/seo.ssr.js';

describe('Phase 17 — Application Architecture & Admin Isolation Integration', () => {
  it('exposes centralized V2.0 prerelease metadata on /api/v1/health without leaking ADMIN_BASE_PATH', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.version).toBe('2.0.0-alpha.1');
    expect(res.body.coreVersion).toBe('2.0.0-alpha.1');
    expect(res.body.releaseChannel).toBe('prerelease');
    expect(res.body.bootstrapState).toBeDefined();
    expect(JSON.stringify(res.body)).not.toContain('ADMIN_BASE_PATH');
    expect(JSON.stringify(res.body)).not.toContain(env.ADMIN_BASE_PATH);
  });

  it('does not leak ADMIN_BASE_PATH inside public settings responses', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/public/settings');
    expect([200, 503]).toContain(res.status);
    const bodyText = JSON.stringify(res.body);
    expect(bodyText).not.toContain('ADMIN_BASE_PATH');
    expect(bodyText).not.toContain(env.ADMIN_BASE_PATH);
  });

  it('disallows default admin path and customer portal in robots.txt', async () => {
    const app = await createApp();
    const res = await request(app).get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Disallow: /clp-admin');
    expect(res.text).toContain('Disallow: /my-account');
    expect(res.text).toContain('Disallow: /admin');
  });

  it('sets X-Robots-Tag noindex,nofollow,noarchive on admin and customer portal routes', async () => {
    const app = await createApp();
    const adminRes = await request(app).get(`${env.ADMIN_BASE_PATH}/login`);
    expect(adminRes.headers['x-robots-tag']).toContain('noindex');
    expect(adminRes.headers['cache-control']).toContain('no-store');

    const customerRes = await request(app).get('/my-account');
    expect(customerRes.headers['x-robots-tag']).toContain('noindex');
  });

  it('enforces unauthenticated rejection on isolated admin auth and core endpoints', async () => {
    const app = await createApp();

    const adminMe = await request(app).get('/api/v1/admin/auth/me');
    expect(adminMe.status).toBe(401);

    // Passing ONLY a storefront/customer cl_sid cookie must NOT authenticate /api/v1/admin/auth/me
    const spoofedWithCustomerCookie = await request(app)
      .get('/api/v1/admin/auth/me')
      .set('Cookie', ['cl_sid=' + 'x'.repeat(48)]);
    expect(spoofedWithCustomerCookie.status).toBe(401);

    const coreInfo = await request(app)
      .get('/api/v1/admin/core/info')
      .set('Cookie', ['cl_sid=' + 'y'.repeat(48)]);
    expect(coreInfo.status).toBe(401);

    const coreNav = await request(app).get('/api/v1/admin/core/navigation');
    expect(coreNav.status).toBe(401);
  });

  it('enforces CSRF protection on admin auth mutation endpoints', async () => {
    const app = await createApp();
    const loginRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'admin@example.com', password: 'Password123!' });
    expect(loginRes.status).toBe(403);

    const logoutRes = await request(app).post('/api/v1/admin/auth/logout');
    expect(logoutRes.status).toBe(403);
  });

  it('safely escapes and injects clp-admin-base meta tag when requested', () => {
    const html = '<html><head><title>Admin</title></head><body><div id="root"></div></body></html>';
    const injected = injectAdminBasePathMeta(html, '/studio-ops');
    expect(injected).toContain('<meta name="clp-admin-base" content="/studio-ops" />');

    const escaped = injectAdminBasePathMeta(html, '/bad"quote');
    expect(escaped).not.toContain('content="/bad"quote"');
    expect(escaped).toContain('&quot;');
  });
});

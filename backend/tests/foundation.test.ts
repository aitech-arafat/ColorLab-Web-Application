import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { assertAllowedIdentifier } from '../src/config/database.js';
import { BACKEND_MODULES, SYSTEM_ROLES } from '../src/config/constants.js';
import { env } from '../src/config/env.js';
import { addMoney, multiplyMoney, toMoney } from '../src/utils/decimal.js';

describe('ColorLab Printers — Phase 01 Foundation', () => {
  it('preserves all 11 RBAC roles and 18 backend modules', () => {
    expect(SYSTEM_ROLES).toHaveLength(11);
    expect(BACKEND_MODULES).toHaveLength(18);
  });

  it('performs decimal-safe BDT money calculations', () => {
    expect(toMoney('1234.5')).toBe('1234.50');
    expect(addMoney('0.1', '0.2')).toBe('0.30');
    expect(multiplyMoney('12.345', 3)).toBe('37.04');
  });

  it('enforces SQL identifier allowlisting', () => {
    expect(assertAllowedIdentifier('created_at', ['created_at', 'id'])).toBe('created_at');
    expect(() => assertAllowedIdentifier('created_at; DROP TABLE users', ['created_at', 'id'])).toThrow();
  });

  it('serves GET /api/v1/health with 200 OK', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe('ColorLab Printers API');
  });

  it('returns 503 on GET /api/v1/ready when MySQL is not configured', async () => {
    const prevHost = env.DB_HOST;
    env.DB_HOST = '';
    try {
      const app = await createApp();
      const res = await request(app).get('/api/v1/ready');
      expect(res.status).toBe(503);
      expect(res.body.ok).toBe(false);
      expect(res.body.database).toBe('not_configured');
    } finally {
      env.DB_HOST = prevHost;
    }
  });

  it('returns structured 404 JSON for unknown /api/v1 routes', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

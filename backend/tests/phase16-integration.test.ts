import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadSeedFiles } from '../src/utils/seedRunner.js';

describe('Phase 16 — API Hardening, Error Handling & DB Health Auth Guards', () => {
  it('returns 400 INVALID_JSON instead of 500 for malformed JSON payloads', async () => {
    const app = await createApp();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":"broken@example.com",');

    expect(res.status).toBe(400);
    expect(res.body?.success).toBe(false);
    expect(res.body?.error?.code).toBe('INVALID_JSON');
  });

  it('protects /api/v1/admin/system/db-health endpoints behind authentication', async () => {
    const app = await createApp();
    const healthRes = await request(app).get('/api/v1/admin/system/db-health');
    expect(healthRes.status).toBe(401);

    const planRes = await request(app).post('/api/v1/admin/system/db-health/repair-plan');
    expect(planRes.status).toBe(401);

    const applyRes = await request(app)
      .post('/api/v1/admin/system/db-health/repair-apply')
      .send({ confirmed: true, approvedActionIds: ['sync_system_version'] });
    expect(applyRes.status).toBe(401);
  });

  it('rejects duplicate seeder version prefixes in loadSeedFiles()', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'clp-dup-seed-'));
    try {
      await fs.writeFile(path.join(tmpDir, '0001_first.sql'), 'SELECT 1;');
      await fs.writeFile(path.join(tmpDir, '0001_second.sql'), 'SELECT 2;');
      await expect(loadSeedFiles(tmpDir)).rejects.toThrow(/Duplicate seeder version/i);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

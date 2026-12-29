import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getInstallLockPath, getPrivateStorageDir } from '../src/config/installState.js';

describe('ColorLab Printers — Phase 15 Secure Browser Installation Wizard', () => {
  const prevSecret = process.env.INSTALL_SETUP_SECRET;
  const testSecret = 'phase15-vitest-setup-secret-2026-secure';
  const checkpointPath = path.join(getPrivateStorageDir(), 'installer-state.json');
  const lockPath = getInstallLockPath();
  let hadCheckpoint = false;
  let originalCheckpoint = '';
  let hadLock = false;
  let originalLock = '';

  beforeAll(async () => {
    try {
      originalCheckpoint = await fs.readFile(checkpointPath, 'utf8');
      hadCheckpoint = true;
    } catch {
      hadCheckpoint = false;
    }
    try {
      originalLock = await fs.readFile(lockPath, 'utf8');
      hadLock = true;
    } catch {
      hadLock = false;
    }
    await fs.unlink(lockPath).catch(() => undefined);
    await fs.unlink(checkpointPath).catch(() => undefined);
    process.env.INSTALL_SETUP_SECRET = testSecret;
  });

  afterAll(async () => {
    if (prevSecret === undefined) {
      delete process.env.INSTALL_SETUP_SECRET;
    } else {
      process.env.INSTALL_SETUP_SECRET = prevSecret;
    }
    if (hadCheckpoint) {
      await fs.writeFile(checkpointPath, originalCheckpoint, 'utf8');
    } else {
      await fs.unlink(checkpointPath).catch(() => undefined);
    }
    if (hadLock) {
      await fs.writeFile(lockPath, originalLock, 'utf8');
    } else {
      await fs.unlink(lockPath).catch(() => undefined);
    }
  });

  it('serves safe public status without leaking secrets, hostnames, or paths', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/install/status');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.installed).toBe(false);
    expect(res.body.data.setupSecretConfigured).toBe(true);
    expect(res.body.data.migrationFilesCount).toBe(32);
    expect(res.body.data.seedFilesCount).toBe(19);
    const json = JSON.stringify(res.body.data);
    expect(json).not.toContain(testSecret);
    expect(json).not.toContain('DB_PASSWORD');
  }, 15000);

  it('blocks unauthorized step access, invalid setup secrets, and missing CSRF tokens', async () => {
    const app = await createApp();
    const noSession = await request(app).get('/api/v1/install/requirements');
    expect(noSession.status).toBe(401);

    const noCsrf = await request(app).post('/api/v1/install/authorize').send({ setupKey: testSecret });
    expect(noCsrf.status).toBe(403);

    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/v1/auth/csrf-token');
    const csrf = csrfRes.body.data.csrfToken as string;

    const badKey = await agent
      .post('/api/v1/install/authorize')
      .set('X-CSRF-Token', csrf)
      .send({ setupKey: 'wrong-key-value-1234567890' });
    expect(badKey.status).toBe(403);
    expect(badKey.body.error.code).toBe('INVALID_SETUP_SECRET');
  }, 15000);

  it('completes authorization and requirements check, and fails honestly when MySQL is unavailable', async () => {
    const app = await createApp();
    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/v1/auth/csrf-token');
    const csrf = csrfRes.body.data.csrfToken as string;

    const authRes = await agent
      .post('/api/v1/install/authorize')
      .set('X-CSRF-Token', csrf)
      .send({ setupKey: testSecret });
    expect(authRes.status).toBe(200);
    expect(authRes.body.data.authorized).toBe(true);

    const reqRes = await agent.get('/api/v1/install/requirements');
    expect(reqRes.status).toBe(200);
    expect(reqRes.body.data.allCriticalPassed).toBe(true);

    const confirmRes = await agent
      .post('/api/v1/install/requirements/confirm')
      .set('X-CSRF-Token', csrf);
    expect(confirmRes.status).toBe(200);

    // Must NOT simulate success when no MySQL server is listening
    const dbTest = await agent
      .post('/api/v1/install/database/test')
      .set('X-CSRF-Token', csrf)
      .send({
        host: '127.0.0.1',
        port: 39999,
        name: 'colorlab_test',
        user: 'tester',
        password: 'invalid',
      });
    expect(dbTest.status).toBe(503);
    expect(dbTest.body.success).toBe(false);
  }, 20000);

  it('returns 410 INSTALLER_LOCKED on mutating setup routes once lock file is present', async () => {
    await fs.mkdir(getPrivateStorageDir(), { recursive: true });
    await fs.writeFile(lockPath, JSON.stringify({ locked: true }), 'utf8');

    const app = await createApp();
    const statusRes = await request(app).get('/api/v1/install/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.installed).toBe(true);

    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/v1/auth/csrf-token');
    const csrf = csrfRes.body.data.csrfToken as string;

    const authBlocked = await agent
      .post('/api/v1/install/authorize')
      .set('X-CSRF-Token', csrf)
      .send({ setupKey: testSecret });
    expect(authBlocked.status).toBe(410);
    expect(authBlocked.body.error.code).toBe('INSTALLER_LOCKED');

    await fs.unlink(lockPath).catch(() => undefined);
  }, 15000);
});

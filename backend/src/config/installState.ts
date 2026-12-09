import fs from 'node:fs';
import path from 'node:path';

export interface InstallStateSnapshot {
  installed: boolean;
  lockFileExists: boolean;
  setupSecretConfigured: boolean;
  storageDirReady: boolean;
}

const PRIVATE_STORAGE_DIR = path.resolve(process.cwd(), 'backend/storage/private');
const INSTALL_LOCK_PATH = path.join(PRIVATE_STORAGE_DIR, 'installed.lock.json');

export function getInstallLockPath(): string {
  return INSTALL_LOCK_PATH;
}

export function getPrivateStorageDir(): string {
  return PRIVATE_STORAGE_DIR;
}

export function inspectInstallState(): InstallStateSnapshot {
  const lockFileExists = fs.existsSync(INSTALL_LOCK_PATH);
  const setupSecretConfigured = Boolean(
    process.env.INSTALL_SETUP_SECRET && process.env.INSTALL_SETUP_SECRET.trim().length >= 16,
  );
  const storageDirReady = fs.existsSync(path.resolve(process.cwd(), 'backend/storage'));

  return {
    installed: lockFileExists,
    lockFileExists,
    setupSecretConfigured,
    storageDirReady,
  };
}

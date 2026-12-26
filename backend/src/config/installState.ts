import fs from 'node:fs';
import path from 'node:path';

export interface InstallStateSnapshot {
  installed: boolean;
  lockFileExists: boolean;
  lockFileSymlink: boolean;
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
  let lockFileExists = false;
  let lockFileSymlink = false;
  try {
    const stat = fs.lstatSync(INSTALL_LOCK_PATH);
    lockFileExists = true;
    lockFileSymlink = stat.isSymbolicLink();
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    // Fail closed on unexpected filesystem errors (permission denied, EIO, etc.)
    if (code && code !== 'ENOENT') {
      lockFileExists = true;
    }
  }
  const setupSecretConfigured = Boolean(
    process.env.INSTALL_SETUP_SECRET && process.env.INSTALL_SETUP_SECRET.trim().length >= 16,
  );
  const storageDirReady = fs.existsSync(path.resolve(process.cwd(), 'backend/storage'));

  return {
    installed: lockFileExists,
    lockFileExists,
    lockFileSymlink,
    setupSecretConfigured,
    storageDirReady,
  };
}

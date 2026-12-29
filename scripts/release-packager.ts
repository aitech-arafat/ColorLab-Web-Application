/**
 * ColorLab Printers V2.0 — Offline Developer Release Packaging CLI
 *
 * Packages core, module, or theme release directories into verified update ZIP
 * archives containing:
 *   - release.json (ReleaseManifestV2)
 *   - payload/...
 *   - optional migrations/, seeders/, CHANGELOG.md
 *   - checksums.json (per-file SHA-256)
 *   - signature.json (Ed25519 signature over checksums.json using offline key)
 *
 * Usage:
 *   npx tsx scripts/release-packager.ts --source ./reference-updates/reference-badge-extension-1.1.0 --out ./dist-releases/ref-badge-1.1.0.zip [--key ./offline-private.pem --key-id dev-2026-01]
 *   npx tsx scripts/release-packager.ts --keygen --out ./tmp-keys
 *
 * SECURITY: Never generates production signing keys inside the running web server.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildModuleZipBuffer, sha256Hex } from '../backend/src/core/modules/packageSecurity.js';
import { releaseManifestV2Schema } from '../backend/src/core/updates/manifest.js';

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx < 0 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

function collectFiles(rootDir: string, currentDir = rootDir): Array<{ path: string; content: Buffer }> {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const results: Array<{ path: string; content: Buffer }> = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.DS_Store')) continue;
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(rootDir, full));
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, full).replace(/\\/g, '/');
      if (rel === 'checksums.json' || rel === 'signature.json') continue;
      results.push({ path: rel, content: fs.readFileSync(full) });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function runKeygen(): void {
  const outDir = path.resolve(process.cwd(), getArg('--out') ?? 'offline-release-keys');
  fs.mkdirSync(outDir, { recursive: true });
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const privPath = path.join(outDir, 'release-signing-private.pem');
  const pubPath = path.join(outDir, 'release-signing-public.pem');
  fs.writeFileSync(privPath, privateKey, { encoding: 'utf8', mode: 0o600 });
  fs.writeFileSync(pubPath, publicKey, { encoding: 'utf8', mode: 0o644 });
  console.log(`Generated offline Ed25519 keypair in ${outDir}`);
  console.log(`Store private key strictly OFFLINE and never commit it to Git.`);
}

function runPackage(): void {
  const sourceArg = getArg('--source');
  const outArg = getArg('--out');
  if (!sourceArg || !outArg) {
    console.error('Usage: tsx scripts/release-packager.ts --source <dir> --out <file.zip> [--key <private.pem> --key-id <id>]');
    process.exit(1);
  }
  const sourceDir = path.resolve(process.cwd(), sourceArg);
  const outZip = path.resolve(process.cwd(), outArg);
  const manifestPath = path.join(sourceDir, 'release.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing release.json in ${sourceDir}`);
  }

  const rawManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const parsed = releaseManifestV2Schema.safeParse(rawManifest);
  if (!parsed.success) {
    throw new Error(`Invalid release.json: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`);
  }

  const files = collectFiles(sourceDir);
  const keyPath = getArg('--key');
  const keyId = getArg('--key-id') ?? parsed.data.publisher.keyId;

  const zipBuf = buildModuleZipBuffer(files, {
    includeChecksums: true,
    signWith: keyPath
      ? {
          keyId,
          publisherId: parsed.data.publisher.id,
          privateKeyPem: fs.readFileSync(path.resolve(process.cwd(), keyPath), 'utf8'),
        }
      : undefined,
  });

  fs.mkdirSync(path.dirname(outZip), { recursive: true });
  fs.writeFileSync(outZip, zipBuf);
  const checksum = sha256Hex(zipBuf);
  fs.writeFileSync(`${outZip}.sha256`, `${checksum}  ${path.basename(outZip)}\n`, 'utf8');
  console.log(`Packaged: ${outZip}`);
  console.log(`Size:     ${zipBuf.length} bytes`);
  console.log(`SHA-256:  ${checksum}`);
  console.log(`Signed:   ${keyPath ? `yes (ed25519 keyId=${keyId})` : 'no (checksums only)'}`);
}

if (process.argv.includes('--keygen')) {
  runKeygen();
} else {
  runPackage();
}

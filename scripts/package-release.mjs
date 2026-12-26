import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
const VERSION = pkg.version || '1.0.0-rc.1';
const RELEASE_STATUS = 'RELEASE CANDIDATE';
const BUILD_TIMESTAMP = new Date().toISOString();
const BUILD_ID = `clp-${VERSION}-${BUILD_TIMESTAMP.replace(/[-:.TZ]/g, '').slice(0, 14)}`;

const STAGING_DIR = path.join(ROOT_DIR, 'deployment', 'release', 'colorlab-printers');
const ARTIFACTS_DIR = path.join(ROOT_DIR, 'deployment', 'artifacts');
const CPANEL_ZIP_NAME = `ColorLab-Printers-v${VERSION}-cPanel.zip`;
const SOURCE_ZIP_NAME = `ColorLab-Printers-v${VERSION}-Source.zip`;
const CPANEL_ZIP_PATH = path.join(ARTIFACTS_DIR, CPANEL_ZIP_NAME);
const SOURCE_ZIP_PATH = path.join(ARTIFACTS_DIR, SOURCE_ZIP_NAME);
const CHECKSUMS_PATH = path.join(ARTIFACTS_DIR, 'SHA256SUMS.txt');

const STORAGE_DIRS = [
  'storage/media',
  'storage/media/branding',
  'storage/private',
  'storage/private/artwork',
  'storage/private/artwork/_tmp',
  'storage/private/customer-documents',
  'storage/private/qc-evidence',
  'storage/private/inventory-documents',
  'storage/private/payment-evidence',
  'storage/private/financial-documents',
  'storage/private/delivery-evidence',
  'storage/private/quotations',
  'storage/private/backups',
  'backend/storage/private',
];

const FORBIDDEN_PATTERNS = [
  /(^|\/)\.env($|\.(?!example$).+)/i,
  /(^|\/)installed\.lock\.json$/i,
  /(^|\/)installer-state\.json$/i,
  /(^|\/)\.installer-mutation\.lock$/i,
  /(^|\/)\.git(\/|$)/,
  /(^|\/)\.playwright-cli(\/|$)/,
  /(^|\/)node_modules(\/|$)/,
  /\.log$/i,
  /\.sqlite$/i,
];

function copyRecursive(src, dst) {
  const stat = fs.lstatSync(src);
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (entry === 'node_modules' || entry === '.git' || entry === '.playwright-cli') continue;
      copyRecursive(path.join(src, entry), path.join(dst, entry));
    }
    return;
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function listFilesRelative(baseDir, prefix = '') {
  const results = [];
  for (const entry of fs.readdirSync(baseDir).sort()) {
    const abs = path.join(baseDir, entry);
    const rel = prefix ? `${prefix}/${entry}` : entry;
    const stat = fs.lstatSync(abs);
    if (stat.isSymbolicLink()) continue;
    if (stat.isDirectory()) {
      results.push(...listFilesRelative(abs, rel));
    } else {
      results.push(rel);
    }
  }
  return results;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function countTableDefinitions(sql) {
  const matches = sql.match(/CREATE TABLE IF NOT EXISTS\s+`?([a-zA-Z0-9_]+)`?/gi) || [];
  const names = new Set(
    matches.map((m) => m.replace(/CREATE TABLE IF NOT EXISTS\s+`?/i, '').replace(/`$/, '').toLowerCase()),
  );
  return names.size;
}

function countUniquePermissions(seedDir) {
  const keys = new Set();
  for (const f of fs.readdirSync(seedDir).filter((x) => x.endsWith('.sql')).sort()) {
    const content = fs.readFileSync(path.join(seedDir, f), 'utf8');
    // Match permission keys inserted into permissions table (first quoted string on VALUES tuples inside INSERT INTO permissions blocks)
    const blocks = content.match(/INSERT\s+(?:IGNORE\s+)?INTO\s+`?permissions`?\s*\([^)]+\)\s*VALUES\s*[\s\S]*?;/gi) || [];
    for (const block of blocks) {
      const tupleMatches = block.matchAll(/\(\s*'([a-z0-9_]+\.[a-z0-9_]+)'/gi);
      for (const m of tupleMatches) {
        keys.add(m[1]);
      }
    }
  }
  return keys.size;
}

function createZipWithPython(srcDir, outZip, includeRootDirName = null, excludeFilter = null) {
  const filterList = excludeFilter ? JSON.stringify(excludeFilter) : '[]';
  const py = `
import os, sys, zipfile, re, json
src_dir, out_zip, root_name, filters_json = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
patterns = [re.compile(p) for p in json.loads(filters_json)]
with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for cur, dirs, files in os.walk(src_dir):
        dirs.sort()
        files.sort()
        rel_cur = os.path.relpath(cur, src_dir).replace('\\\\', '/')
        if rel_cur == '.':
            rel_cur = ''
        # Prune excluded dirs in-place
        kept_dirs = []
        for d in dirs:
            rel_d = f"{rel_cur}/{d}" if rel_cur else d
            if any(p.search(rel_d + '/') for p in patterns):
                continue
            kept_dirs.append(d)
        dirs[:] = kept_dirs
        for fname in files:
            rel_f = f"{rel_cur}/{fname}" if rel_cur else fname
            if any(p.search(rel_f) for p in patterns):
                continue
            abs_f = os.path.join(cur, fname)
            if os.path.islink(abs_f):
                continue
            arc_name = f"{root_name}/{rel_f}" if root_name else rel_f
            zf.write(abs_f, arc_name)
`;
  execFileSync('python3', ['-c', py, srcDir, outZip, includeRootDirName || '', filterList], {
    stdio: 'inherit',
  });
}

function verifyZipArchive(zipPath, requiredEntries) {
  const py = `
import sys, zipfile, re, json
zip_path, req_json, forb_json = sys.argv[1], sys.argv[2], sys.argv[3]
required = json.loads(req_json)
forbidden = [re.compile(p, re.I) for p in json.loads(forb_json)]
with zipfile.ZipFile(zip_path, 'r') as zf:
    bad = zf.testzip()
    if bad is not None:
        raise SystemExit(f"Corrupt zip entry: {bad}")
    names = zf.namelist()
    name_set = set(names)
    missing = [r for r in required if r not in name_set]
    if missing:
        raise SystemExit(f"Missing required entries in {zip_path}: {missing}")
    leaked = [n for n in names if any(p.search(n) for p in forbidden)]
    if leaked:
        raise SystemExit(f"Forbidden sensitive entries found in {zip_path}: {leaked}")
    print(f"VERIFIED {zip_path}: {len(names)} entries, 0 corrupt, 0 forbidden")
`;
  const forbiddenSources = FORBIDDEN_PATTERNS.map((r) => r.source);
  execFileSync('python3', ['-c', py, zipPath, JSON.stringify(requiredEntries), JSON.stringify(forbiddenSources)], {
    stdio: 'inherit',
  });
}

function runCmd(cmd, args) {
  console.log(`> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd: ROOT_DIR, stdio: 'inherit' });
}

function main() {
  const skipBuild = process.argv.includes('--skip-build');
  console.log(`=== ColorLab Printers Release Packager v${VERSION} (${BUILD_ID}) ===`);

  // 1. Verify migrations & seeds baseline
  const migrationsDir = path.join(ROOT_DIR, 'backend/database/migrations');
  const seedsDir = path.join(ROOT_DIR, 'backend/database/seeds');
  const migrationFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  const seedFiles = fs.readdirSync(seedsDir).filter((f) => f.endsWith('.sql')).sort();
  if (migrationFiles.length === 0 || seedFiles.length === 0) {
    throw new Error('Missing migration or seed files.');
  }

  // 2. Build & export clean-install SQL unless skipped
  if (!skipBuild) {
    runCmd('npm', ['run', 'build']);
    runCmd('npm', ['run', 'db:export-sql']);
  }

  const sqlExportPath = path.join(ROOT_DIR, 'deployment/sql/colorlab_printers_install.sql');
  if (!fs.existsSync(sqlExportPath)) {
    throw new Error('Clean-install SQL export missing. Run npm run db:export-sql first.');
  }
  const distServerPath = path.join(ROOT_DIR, 'dist/server.js');
  const distIndexPath = path.join(ROOT_DIR, 'dist/public/index.html');
  if (!fs.existsSync(distServerPath) || !fs.existsSync(distIndexPath)) {
    throw new Error('Compiled production build missing (dist/server.js or dist/public/index.html).');
  }

  const sqlContent = fs.readFileSync(sqlExportPath, 'utf8');
  const totalTables = countTableDefinitions(sqlContent);
  const ledgerTables = 2;
  const domainTables = totalTables - ledgerTables;
  const uniquePermissions = countUniquePermissions(seedsDir);

  // 3. Recreate clean staging dir and artifacts dir
  fs.rmSync(STAGING_DIR, { recursive: true, force: true });
  fs.mkdirSync(STAGING_DIR, { recursive: true });
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

  // 4. Copy required runtime files into staging
  copyRecursive(path.join(ROOT_DIR, 'dist'), path.join(STAGING_DIR, 'dist'));
  copyRecursive(migrationsDir, path.join(STAGING_DIR, 'backend/database/migrations'));
  copyRecursive(seedsDir, path.join(STAGING_DIR, 'backend/database/seeds'));
  copyRecursive(sqlExportPath, path.join(STAGING_DIR, 'deployment/sql/colorlab_printers_install.sql'));

  for (const singleFile of [
    'package.json',
    'package-lock.json',
    '.env.example',
    'README.md',
    'CHANGELOG.md',
    'RELEASE_NOTES.md',
    'DEPLOYMENT_GUIDE.md',
    'INSTALLATION_GUIDE.md',
  ]) {
    const src = path.join(ROOT_DIR, singleFile);
    if (fs.existsSync(src)) {
      copyRecursive(src, path.join(STAGING_DIR, singleFile));
    }
  }

  // Copy operational deployment docs
  const deployDocs = [
    'cpanel-deployment.md',
    'cpanel-nodejs-configuration.md',
    'production-environment.md',
    'production-secret-management.md',
    'production-storage.md',
    'mysql-setup.md',
    'manual-phpmyadmin-installation.md',
    'installation-wizard.md',
    'deployment-package.md',
    'production-troubleshooting.md',
    'post-installation-checklist.md',
    'live-verification-checklist.md',
    'seo-deployment-checklist.md',
    'backup-and-recovery.md',
    'upgrade-and-rollback.md',
    'release-readiness-checklist.md',
    'known-limitations.md',
    'development-roadmap.md',
    'technical-seo.md',
    'seo-management.md',
  ];
  for (const docName of deployDocs) {
    const src = path.join(ROOT_DIR, 'docs', docName);
    if (fs.existsSync(src)) {
      copyRecursive(src, path.join(STAGING_DIR, 'docs', docName));
    }
  }

  // 5. Create empty persistent storage directory hierarchy (.gitkeep only)
  for (const dir of STORAGE_DIRS) {
    const full = path.join(STAGING_DIR, dir);
    fs.mkdirSync(full, { recursive: true });
    fs.writeFileSync(path.join(full, '.gitkeep'), '', 'utf8');
  }

  // 6. Generate release manifest
  const stagedFilesBeforeManifest = listFilesRelative(STAGING_DIR);
  const manifest = {
    applicationName: 'ColorLab Printers',
    version: VERSION,
    releaseStatus: RELEASE_STATUS,
    buildId: BUILD_ID,
    buildTimestamp: BUILD_TIMESTAMP,
    nodeVersionTested: process.version,
    nodeEngineRequirement: pkg.engines?.node || '>=20.0.0',
    recommendedHostingNode: 'Node.js 22 LTS (minimum 20 LTS)',
    startupEntryPoint: 'dist/server.js',
    frontendBuildDir: 'dist/public',
    backendBuildDir: 'dist/backend/src',
    migrationsDir: 'backend/database/migrations',
    seedsDir: 'backend/database/seeds',
    cleanInstallSql: 'deployment/sql/colorlab_printers_install.sql',
    databaseSchemaVersion: migrationFiles[migrationFiles.length - 1]?.slice(0, 4) || '0029',
    migrationCount: migrationFiles.length,
    seederCount: seedFiles.length,
    domainTableCount: domainTables,
    ledgerTableCount: ledgerTables,
    totalTableCount: totalTables,
    uniquePermissionCount: uniquePermissions,
    runtimeDependencies: pkg.dependencies || {},
    persistentStorageDirs: STORAGE_DIRS,
    renderingStrategy:
      'Server-side metadata and semantic crawlable summary injection into dist/public/index.html (not full React renderToString SSR).',
    notes: [
      'Release candidate built for owner-managed cPanel deployment (Phase 17B).',
      'Live MySQL, HTTPS, Search Console, and external integration verification pending (Phase 17C).',
      'GA4 measurement ID validation is stored only; gtag.js is not injected under strict production CSP.',
    ],
    fileCount: stagedFilesBeforeManifest.length + 1,
    files: [...stagedFilesBeforeManifest, 'release-manifest.json'].sort(),
  };
  fs.writeFileSync(
    path.join(STAGING_DIR, 'release-manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8',
  );

  // 7. Secret & forbidden file scan on staging directory
  const finalStagedFiles = listFilesRelative(STAGING_DIR);
  const forbiddenFound = finalStagedFiles.filter((rel) =>
    FORBIDDEN_PATTERNS.some((re) => re.test(rel)),
  );
  if (forbiddenFound.length > 0) {
    throw new Error(`Forbidden files detected in staging directory: ${forbiddenFound.join(', ')}`);
  }

  // 8. Build compiled cPanel deployment ZIP (flat app root for direct extraction)
  if (fs.existsSync(CPANEL_ZIP_PATH)) fs.unlinkSync(CPANEL_ZIP_PATH);
  createZipWithPython(STAGING_DIR, CPANEL_ZIP_PATH, '');

  // 9. Build clean full source code ZIP
  if (fs.existsSync(SOURCE_ZIP_PATH)) fs.unlinkSync(SOURCE_ZIP_PATH);
  createZipWithPython(ROOT_DIR, SOURCE_ZIP_PATH, 'colorlab-printers-source', [
    '^\\.env$',
    '^\\.env\\.(?!example$).+$',
    '^node_modules/',
    '^dist/',
    '^deployment/release/',
    '^deployment/artifacts/',
    '^\\.git/',
    '^\\.playwright-cli/',
    '^backend/storage/private/installed\\.lock\\.json$',
    '^backend/storage/private/installer-state\\.json$',
    '^backend/storage/private/\\.installer-mutation\\.lock$',
    '\\.log$',
    '\\.sqlite$',
    '^storage/private/.+/(?!\\.gitkeep$).+',
    '^storage/media/.+/(?!\\.gitkeep$).+',
  ]);

  // 10. Verify both archives
  verifyZipArchive(CPANEL_ZIP_PATH, [
    'dist/server.js',
    'dist/public/index.html',
    'package.json',
    ...(fs.existsSync(path.join(ROOT_DIR, 'package-lock.json')) ? ['package-lock.json'] : []),
    '.env.example',
    'release-manifest.json',
    'deployment/sql/colorlab_printers_install.sql',
    'backend/database/migrations/0029_phase16_1_seo_management.sql',
    'backend/database/seeds/0016_phase16_1_seo_permissions_and_defaults.sql',
    'backend/storage/private/.gitkeep',
    'storage/media/.gitkeep',
    'storage/private/artwork/.gitkeep',
  ]);
  verifyZipArchive(SOURCE_ZIP_PATH, [
    'colorlab-printers-source/package.json',
    'colorlab-printers-source/server.ts',
    'colorlab-printers-source/frontend/index.html',
    'colorlab-printers-source/backend/src/server.ts',
    'colorlab-printers-source/backend/database/migrations/0029_phase16_1_seo_management.sql',
    'colorlab-printers-source/backend/database/seeds/0016_phase16_1_seo_permissions_and_defaults.sql',
    'colorlab-printers-source/deployment/sql/colorlab_printers_install.sql',
    'colorlab-printers-source/scripts/package-release.mjs',
    'colorlab-printers-source/.env.example',
  ]);

  // 11. Generate external SHA-256 checksums file (never inside either archive)
  const cpanelStat = fs.statSync(CPANEL_ZIP_PATH);
  const sourceStat = fs.statSync(SOURCE_ZIP_PATH);
  const sqlStat = fs.statSync(sqlExportPath);
  const cpanelSha = sha256File(CPANEL_ZIP_PATH);
  const sourceSha = sha256File(SOURCE_ZIP_PATH);
  const sqlSha = sha256File(sqlExportPath);

  const checksumLines = [
    `# ColorLab Printers v${VERSION} (${BUILD_ID}) — SHA-256 Checksums`,
    `# Generated: ${BUILD_TIMESTAMP}`,
    `${cpanelSha}  ${CPANEL_ZIP_NAME}  (${cpanelStat.size} bytes)`,
    `${sourceSha}  ${SOURCE_ZIP_NAME}  (${sourceStat.size} bytes)`,
    `${sqlSha}  ../sql/colorlab_printers_install.sql  (${sqlStat.size} bytes)`,
    '',
  ];
  fs.writeFileSync(CHECKSUMS_PATH, checksumLines.join('\n'), 'utf8');

  console.log('\n=== RELEASE ARTIFACTS READY ===');
  console.log(JSON.stringify({
    version: VERSION,
    buildId: BUILD_ID,
    migrations: migrationFiles.length,
    seeds: seedFiles.length,
    domainTables,
    totalTables,
    uniquePermissions,
    cpanelZip: { path: CPANEL_ZIP_PATH, sizeBytes: cpanelStat.size, sha256: cpanelSha },
    sourceZip: { path: SOURCE_ZIP_PATH, sizeBytes: sourceStat.size, sha256: sourceSha },
    cleanInstallSql: { path: sqlExportPath, sizeBytes: sqlStat.size, sha256: sqlSha },
    checksumsFile: CHECKSUMS_PATH,
  }, null, 2));
}

main();

import type { CoreVersionInfo } from '../contracts/index.js';

/**
 * Single authoritative source of truth for ColorLab Printers V2.0 version metadata.
 * Version 2.0.0-alpha.1 reflects the Phase 17 architectural foundation prerelease —
 * NOT a completed V2.0 production release.
 */
export const CORE_VERSION_INFO: CoreVersionInfo = Object.freeze({
  appVersion: '2.0.0-alpha.1',
  coreVersion: '2.0.0-alpha.1',
  schemaVersion: '0032',
  extensionApiVersion: '1.0.0',
  releaseChannel: 'prerelease',
  minNodeVersion: '20.0.0',
});

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export function isValidSemver(version: string): boolean {
  return SEMVER_RE.test(version.trim());
}

/**
 * Compares two semantic version strings (ignoring build metadata).
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const parse = (v: string) => {
    const clean = v.trim().split('+')[0];
    const [core, pre] = clean.split('-', 2);
    const parts = core.split('.').map((n) => Number.parseInt(n, 10) || 0);
    return {
      major: parts[0] ?? 0,
      minor: parts[1] ?? 0,
      patch: parts[2] ?? 0,
      pre: pre ? pre.split('.') : [],
    };
  };

  const pa = parse(a);
  const pb = parse(b);

  for (const field of ['major', 'minor', 'patch'] as const) {
    if (pa[field] < pb[field]) return -1;
    if (pa[field] > pb[field]) return 1;
  }

  // No prerelease > has prerelease (semver precedence)
  if (pa.pre.length === 0 && pb.pre.length > 0) return 1;
  if (pa.pre.length > 0 && pb.pre.length === 0) return -1;

  const maxLen = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < maxLen; i += 1) {
    const ia = pa.pre[i];
    const ib = pb.pre[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    const na = /^\d+$/.test(ia);
    const nb = /^\d+$/.test(ib);
    if (na && nb) {
      const diff = Number(ia) - Number(ib);
      if (diff !== 0) return diff < 0 ? -1 : 1;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (ia !== ib) {
      return ia < ib ? -1 : 1;
    }
  }
  return 0;
}

export function isVersionCompatible(
  targetCoreVersion: string,
  minCoreVersion: string,
  maxCoreVersion?: string,
): boolean {
  if (!isValidSemver(targetCoreVersion) || !isValidSemver(minCoreVersion)) {
    return false;
  }
  if (compareSemver(targetCoreVersion, minCoreVersion) < 0) {
    return false;
  }
  if (maxCoreVersion) {
    if (!isValidSemver(maxCoreVersion)) return false;
    if (compareSemver(targetCoreVersion, maxCoreVersion) > 0) {
      return false;
    }
  }
  return true;
}

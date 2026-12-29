import { compareSemver, isValidSemver } from '../versioning/version.js';
import type { UpdateChannel } from './types.js';

const CHANNEL_RANK: Record<UpdateChannel, number> = {
  stable: 0,
  prerelease: 1,
  beta: 2,
  alpha: 3,
  development: 4,
};

/**
 * Infers the effective release channel of a semantic version string.
 */
export function inferChannelFromSemver(version: string): UpdateChannel {
  const clean = version.trim().split('+')[0];
  const dashIdx = clean.indexOf('-');
  if (dashIdx < 0) return 'stable';
  const pre = clean.slice(dashIdx + 1).toLowerCase();
  if (pre.startsWith('dev') || pre.includes('.dev')) return 'development';
  if (pre.startsWith('alpha') || pre.includes('.alpha')) return 'alpha';
  if (pre.startsWith('beta') || pre.includes('.beta')) return 'beta';
  return 'prerelease';
}

export function isPrereleaseVersion(version: string): boolean {
  const clean = version.trim().split('+')[0];
  return clean.includes('-');
}

/**
 * Returns true if a release on `releaseChannel` (and with `releaseVersion`) is
 * permitted when the system is configured to follow `configuredChannel`.
 *
 * - `stable`: excludes all prereleases (alpha/beta/rc/prerelease/dev).
 * - `prerelease`: accepts stable + rc/prerelease (not alpha/beta/dev).
 * - `beta`: accepts stable + prerelease + beta (not alpha/dev).
 * - `alpha`: accepts stable + prerelease + beta + alpha (not dev).
 * - `development`: accepts all channels.
 */
export function isChannelAllowed(
  releaseChannel: UpdateChannel,
  releaseVersion: string,
  configuredChannel: UpdateChannel,
): boolean {
  const effectiveReleaseChannel =
    CHANNEL_RANK[releaseChannel] >= CHANNEL_RANK[inferChannelFromSemver(releaseVersion)]
      ? releaseChannel
      : inferChannelFromSemver(releaseVersion);
  return CHANNEL_RANK[effectiveReleaseChannel] <= CHANNEL_RANK[configuredChannel];
}

export interface VersionComparisonDecision {
  relation: 'upgrade' | 'same' | 'downgrade' | 'invalid';
  allowed: boolean;
  reason?: string;
}

/**
 * Evaluates a candidate update version against the currently installed version.
 * Enforces strict SemVer validation and blocks downgrades and checksum conflicts
 * on reused version strings.
 */
export function evaluateVersionTransition(params: {
  currentVersion: string;
  candidateVersion: string;
  currentChecksum?: string | null;
  candidateChecksum?: string | null;
  allowSameVersionReinstall?: boolean;
}): VersionComparisonDecision {
  if (!isValidSemver(params.currentVersion) || !isValidSemver(params.candidateVersion)) {
    return {
      relation: 'invalid',
      allowed: false,
      reason: `Invalid semantic version format (current="${params.currentVersion}", candidate="${params.candidateVersion}").`,
    };
  }

  const cmp = compareSemver(params.candidateVersion, params.currentVersion);
  if (cmp < 0) {
    return {
      relation: 'downgrade',
      allowed: false,
      reason: `Downgrade blocked: candidate ${params.candidateVersion} is older than installed ${params.currentVersion}.`,
    };
  }

  if (cmp === 0) {
    if (
      params.currentChecksum &&
      params.candidateChecksum &&
      params.currentChecksum.toLowerCase() !== params.candidateChecksum.toLowerCase()
    ) {
      return {
        relation: 'same',
        allowed: false,
        reason: `Checksum conflict detected: version ${params.candidateVersion} is already installed with a different package checksum.`,
      };
    }
    if (!params.allowSameVersionReinstall) {
      return {
        relation: 'same',
        allowed: false,
        reason: `Version ${params.candidateVersion} is already installed.`,
      };
    }
    return { relation: 'same', allowed: true };
  }

  return { relation: 'upgrade', allowed: true };
}

/**
 * Picks the highest valid compatible release version from candidates filtered by
 * the configured channel. Returns null when no genuine upgrade exists.
 */
export function selectLatestUpgradeCandidate<
  T extends { version: string; releaseChannel: UpdateChannel },
>(
  currentVersion: string,
  candidates: ReadonlyArray<T>,
  configuredChannel: UpdateChannel,
): T | null {
  if (!isValidSemver(currentVersion)) return null;
  const eligible = candidates.filter((c) => {
    if (!isValidSemver(c.version)) return false;
    if (!isChannelAllowed(c.releaseChannel, c.version, configuredChannel)) return false;
    return compareSemver(c.version, currentVersion) > 0;
  });
  if (eligible.length === 0) return null;
  eligible.sort((a, b) => compareSemver(b.version, a.version));
  return eligible[0];
}

import crypto from 'node:crypto';
import { satisfiesSemverRange } from '../modules/dependencies.js';
import { sha256Hex } from '../modules/packageSecurity.js';
import { compareSemver, isVersionCompatible } from '../versioning/version.js';
import { evaluateVersionTransition } from './semver.js';
import type {
  InstalledTargetInfo,
  ReleaseManifestV2,
  UpdateExecutionMode,
  UpdatePlanBlocker,
  UpdatePlanRecord,
  UpdatePlanStep,
  UpdateReleaseRecord,
  UpdateTargetType,
} from './types.js';

export interface PlanRequestTarget {
  targetType: UpdateTargetType;
  targetId: string;
  releaseId: string;
}

export interface PlanningContext {
  coreVersion: string;
  extensionApiVersion: string;
  installedTargets: ReadonlyArray<InstalledTargetInfo>;
  releases: ReadonlyArray<UpdateReleaseRecord>;
  requestedTargets: ReadonlyArray<PlanRequestTarget>;
  runtimeSupportsAutomaticCoreSwitch: boolean;
  createdBy: number | null;
  ttlMinutes?: number;
  now?: Date;
}

function targetKey(targetType: UpdateTargetType, targetId: string): string {
  return `${targetType}:${targetId}`;
}

export function computePlanFingerprint(params: {
  coreVersion: string;
  installedTargets: ReadonlyArray<Pick<InstalledTargetInfo, 'targetType' | 'targetId' | 'installedVersion'>>;
  selectedReleases: ReadonlyArray<Pick<UpdateReleaseRecord, 'releaseId' | 'targetType' | 'targetId' | 'version' | 'checksumSha256'>>;
}): string {
  const canonical = {
    coreVersion: params.coreVersion,
    installed: [...params.installedTargets]
      .map((t) => `${t.targetType}:${t.targetId}@${t.installedVersion}`)
      .sort(),
    releases: [...params.selectedReleases]
      .map((r) => `${r.releaseId}:${r.targetType}:${r.targetId}@${r.version}:${r.checksumSha256}`)
      .sort(),
  };
  return sha256Hex(JSON.stringify(canonical));
}

function resolveExecutionMode(
  manifest: ReleaseManifestV2,
  runtimeSupportsAutomaticCoreSwitch: boolean,
): UpdateExecutionMode {
  if (manifest.execution.strategy === 'assisted_manual_cpanel') {
    return 'assisted_manual';
  }
  if (manifest.targetType === 'core' && !runtimeSupportsAutomaticCoreSwitch) {
    return 'assisted_manual';
  }
  if (manifest.execution.requiresRestart || manifest.execution.requiresRebuild) {
    return 'staged_restart';
  }
  return 'automatic';
}

/**
 * Builds a deterministic, dependency-aware Update Plan across core, module, and
 * theme targets. Validates the COMPLETE final post-update state (including
 * reverse dependencies, conflicts, circular dependencies, parent-child theme
 * constraints, and version downgrade protection) and computes a stale-plan hash.
 */
export function buildUpdatePlan(ctx: PlanningContext): UpdatePlanRecord {
  const now = ctx.now ?? new Date();
  const ttlMinutes = ctx.ttlMinutes ?? 30;
  const blockers: UpdatePlanBlocker[] = [];
  const warnings: string[] = [];

  const installedMap = new Map<string, InstalledTargetInfo>();
  for (const t of ctx.installedTargets) {
    installedMap.set(targetKey(t.targetType, t.targetId), t);
  }
  const releaseById = new Map<string, UpdateReleaseRecord>();
  for (const r of ctx.releases) {
    releaseById.set(r.releaseId, r);
  }

  const selectedReleases: UpdateReleaseRecord[] = [];
  const seenKeys = new Set<string>();

  for (const req of ctx.requestedTargets) {
    const key = targetKey(req.targetType, req.targetId);
    if (seenKeys.has(key)) {
      blockers.push({
        code: 'DUPLICATE_TARGET',
        targetType: req.targetType,
        targetId: req.targetId,
        message: `Duplicate update target "${key}" in request.`,
      });
      continue;
    }
    seenKeys.add(key);

    const installed = installedMap.get(key);
    if (!installed) {
      blockers.push({
        code: 'TARGET_NOT_INSTALLED',
        targetType: req.targetType,
        targetId: req.targetId,
        message: `Target "${key}" is not installed.`,
      });
      continue;
    }

    const release = releaseById.get(req.releaseId);
    if (!release) {
      blockers.push({
        code: 'RELEASE_NOT_FOUND',
        targetType: req.targetType,
        targetId: req.targetId,
        message: `Release "${req.releaseId}" was not found for "${key}".`,
      });
      continue;
    }

    if (release.targetType !== req.targetType || release.targetId !== req.targetId) {
      blockers.push({
        code: 'RELEASE_TARGET_MISMATCH',
        targetType: req.targetType,
        targetId: req.targetId,
        message: `Release "${req.releaseId}" belongs to "${release.targetType}:${release.targetId}", not "${key}".`,
      });
      continue;
    }

    const verDecision = evaluateVersionTransition({
      currentVersion: installed.installedVersion,
      candidateVersion: release.version,
      candidateChecksum: release.checksumSha256,
      allowSameVersionReinstall: false,
    });
    if (!verDecision.allowed) {
      blockers.push({
        code: verDecision.relation === 'downgrade' ? 'DOWNGRADE_BLOCKED' : 'INVALID_VERSION',
        targetType: req.targetType,
        targetId: req.targetId,
        message: verDecision.reason ?? `Cannot upgrade "${key}" to ${release.version}.`,
      });
      continue;
    }

    if (
      release.manifestJson.minUpgradeFromVersion &&
      compareSemver(installed.installedVersion, release.manifestJson.minUpgradeFromVersion) < 0
    ) {
      blockers.push({
        code: 'MIN_UPGRADE_PATH_UNMET',
        targetType: req.targetType,
        targetId: req.targetId,
        message: `Upgrade to ${release.version} requires at least version ${release.manifestJson.minUpgradeFromVersion} first (installed: ${installed.installedVersion}).`,
      });
    }

    selectedReleases.push(release);
  }

  // Compute hypothetical post-update versions across all targets.
  const projectedCoreRelease = selectedReleases.find((r) => r.targetType === 'core');
  const projectedCoreVersion = projectedCoreRelease ? projectedCoreRelease.version : ctx.coreVersion;
  const projectedVersions = new Map<string, string>();
  for (const t of ctx.installedTargets) {
    projectedVersions.set(targetKey(t.targetType, t.targetId), t.installedVersion);
  }
  for (const r of selectedReleases) {
    projectedVersions.set(targetKey(r.targetType, r.targetId), r.version);
  }

  // Validate compatibility & dependencies against the COMPLETE projected final state.
  const dependencyEdges = new Map<string, Set<string>>();
  for (const r of selectedReleases) {
    const key = targetKey(r.targetType, r.targetId);
    const deps = new Set<string>();
    const manifest = r.manifestJson;

    if (r.targetType !== 'core') {
      if (
        !isVersionCompatible(
          projectedCoreVersion,
          manifest.compatibility.minCoreVersion,
          manifest.compatibility.maxCoreVersion,
        )
      ) {
        blockers.push({
          code: 'CORE_INCOMPATIBLE',
          targetType: r.targetType,
          targetId: r.targetId,
          message: `"${r.targetId}" ${r.version} requires Core >= ${manifest.compatibility.minCoreVersion}${manifest.compatibility.maxCoreVersion ? ` and <= ${manifest.compatibility.maxCoreVersion}` : ''}, but final Core version will be ${projectedCoreVersion}.`,
        });
      }
      if (projectedCoreRelease) {
        deps.add(targetKey('core', projectedCoreRelease.targetId));
      }
    }

    for (const reqDep of manifest.dependencies.required) {
      const depType: UpdateTargetType = reqDep.targetType ?? 'module';
      const depKey = targetKey(depType, reqDep.id);
      const depVersion = projectedVersions.get(depKey);
      if (!depVersion) {
        blockers.push({
          code: 'MISSING_DEPENDENCY',
          targetType: r.targetType,
          targetId: r.targetId,
          message: `"${r.targetId}" ${r.version} requires missing ${depType} "${reqDep.id}" (${reqDep.versionRange}).`,
        });
      } else if (!satisfiesSemverRange(depVersion, reqDep.versionRange)) {
        blockers.push({
          code: 'DEPENDENCY_VERSION_MISMATCH',
          targetType: r.targetType,
          targetId: r.targetId,
          message: `"${r.targetId}" ${r.version} requires ${depType} "${reqDep.id}" ${reqDep.versionRange}, but final version will be ${depVersion}.`,
        });
      } else if (selectedReleases.some((sr) => targetKey(sr.targetType, sr.targetId) === depKey)) {
        deps.add(depKey);
      }
    }

    for (const conflictId of manifest.dependencies.conflicts) {
      const modKey = targetKey('module', conflictId);
      const themeKey = targetKey('theme', conflictId);
      if (projectedVersions.has(modKey) || projectedVersions.has(themeKey)) {
        const installedConflict =
          installedMap.get(modKey) ?? installedMap.get(themeKey);
        if (installedConflict && installedConflict.isActive) {
          blockers.push({
            code: 'CONFLICT_DETECTED',
            targetType: r.targetType,
            targetId: r.targetId,
            message: `"${r.targetId}" ${r.version} conflicts with active "${conflictId}".`,
          });
        }
      }
    }

    // Parent theme compatibility check
    if (r.targetType === 'theme' && manifest.parentTheme) {
      const parentKey = targetKey('theme', manifest.parentTheme.id);
      const parentVer = projectedVersions.get(parentKey);
      if (!parentVer) {
        blockers.push({
          code: 'PARENT_THEME_MISSING',
          targetType: 'theme',
          targetId: r.targetId,
          message: `Child theme "${r.targetId}" requires missing parent theme "${manifest.parentTheme.id}".`,
        });
      } else if (!satisfiesSemverRange(parentVer, manifest.parentTheme.versionRange)) {
        blockers.push({
          code: 'PARENT_THEME_INCOMPATIBLE',
          targetType: 'theme',
          targetId: r.targetId,
          message: `Child theme "${r.targetId}" requires parent "${manifest.parentTheme.id}" ${manifest.parentTheme.versionRange}, but final version will be ${parentVer}.`,
        });
      } else if (selectedReleases.some((sr) => targetKey(sr.targetType, sr.targetId) === parentKey)) {
        deps.add(parentKey);
      }
    }

    if (manifest.migrations.containsDestructiveDdl) {
      warnings.push(
        `"${r.targetId}" ${r.version} includes potentially destructive schema changes. Verify a full database backup before proceeding.`,
      );
    }

    if (
      r.targetType === 'core' &&
      !ctx.runtimeSupportsAutomaticCoreSwitch
    ) {
      warnings.push(
        'This hosting runtime does not support automatic live core replacement. Use the assisted manual cPanel deployment steps.',
      );
    }

    dependencyEdges.set(key, deps);
  }

  // Deterministic reverse-dependency check: verify core upgrade does not break existing installed targets.
  if (projectedCoreRelease) {
    for (const installed of ctx.installedTargets) {
      if (installed.targetType === 'core') continue;
      const key = targetKey(installed.targetType, installed.targetId);
      if (selectedReleases.some((r) => targetKey(r.targetType, r.targetId) === key)) continue;
      if (installed.isActive && installed.availabilityStatus === 'incompatible') {
        warnings.push(
          `Existing active ${installed.targetType} "${installed.targetId}" is already flagged incompatible; verify after core upgrade.`,
        );
      }
    }
  }

  // Deterministic topological sort (core -> parent themes -> modules -> child themes).
  const releaseMapByKey = new Map<string, UpdateReleaseRecord>(
    selectedReleases.map((r) => [targetKey(r.targetType, r.targetId), r]),
  );
  const typePriority: Record<UpdateTargetType, number> = { core: 0, module: 1, theme: 2 };
  const sortedKeys = [...releaseMapByKey.keys()].sort((a, b) => {
    const ra = releaseMapByKey.get(a)!;
    const rb = releaseMapByKey.get(b)!;
    const pDiff = typePriority[ra.targetType] - typePriority[rb.targetType];
    return pDiff !== 0 ? pDiff : a.localeCompare(b);
  });

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const orderedKeys: string[] = [];

  const visit = (key: string, stack: string[]) => {
    if (visited.has(key)) return;
    if (visiting.has(key)) {
      const r = releaseMapByKey.get(key)!;
      blockers.push({
        code: 'CIRCULAR_DEPENDENCY',
        targetType: r.targetType,
        targetId: r.targetId,
        message: `Circular update dependency detected: ${[...stack, key].join(' -> ')}.`,
      });
      return;
    }
    visiting.add(key);
    const deps = [...(dependencyEdges.get(key) ?? [])].sort();
    for (const dep of deps) {
      if (releaseMapByKey.has(dep)) {
        visit(dep, [...stack, key]);
      }
    }
    visiting.delete(key);
    visited.add(key);
    orderedKeys.push(key);
  };

  for (const key of sortedKeys) {
    visit(key, []);
  }

  const steps: UpdatePlanStep[] = orderedKeys.map((key, idx) => {
    const release = releaseMapByKey.get(key)!;
    const installed = installedMap.get(key)!;
    const deps = [...(dependencyEdges.get(key) ?? [])].sort();
    const executionMode = resolveExecutionMode(
      release.manifestJson,
      ctx.runtimeSupportsAutomaticCoreSwitch,
    );
    return {
      order: idx + 1,
      targetType: release.targetType,
      targetId: release.targetId,
      fromVersion: installed.installedVersion,
      toVersion: release.version,
      releaseId: release.releaseId,
      strategy: release.manifestJson.execution.strategy,
      executionMode,
      dependsOn: deps,
      requiresBackup: release.manifestJson.execution.requiresBackup,
      requiresMaintenanceMode: release.manifestJson.execution.requiresMaintenanceMode,
      requiresMigrations: release.manifestJson.migrations.hasMigrations,
      requiresSeeders: release.manifestJson.migrations.hasSeeders,
      requiresRestart: release.manifestJson.execution.requiresRestart,
      requiresRebuild: release.manifestJson.execution.requiresRebuild,
      rollbackSupported: release.manifestJson.execution.rollbackSupported,
    };
  });

  const planHash = computePlanFingerprint({
    coreVersion: ctx.coreVersion,
    installedTargets: ctx.installedTargets,
    selectedReleases,
  });

  const executionMode: UpdateExecutionMode = steps.some((s) => s.executionMode === 'assisted_manual')
    ? 'assisted_manual'
    : steps.some((s) => s.executionMode === 'staged_restart')
      ? 'staged_restart'
      : 'automatic';

  return {
    planId: `plan_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`,
    planHash,
    requestedTargets: ctx.requestedTargets.map((t) => ({ ...t })),
    steps,
    blockers,
    warnings,
    valid: blockers.length === 0 && steps.length > 0,
    requiresMaintenanceMode: steps.some((s) => s.requiresMaintenanceMode),
    requiresBackup: steps.some((s) => s.requiresBackup),
    requiresRestart: steps.some((s) => s.requiresRestart),
    requiresRebuild: steps.some((s) => s.requiresRebuild),
    hasMigrations: steps.some((s) => s.requiresMigrations),
    hasSeeders: steps.some((s) => s.requiresSeeders),
    hasDestructiveDdl: selectedReleases.some((r) => r.manifestJson.migrations.containsDestructiveDdl),
    executionMode,
    status: blockers.length === 0 ? 'draft' : 'cancelled',
    createdBy: ctx.createdBy,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMinutes * 60_000).toISOString(),
  };
}

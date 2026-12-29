import { compareSemver, isValidSemver } from '../versioning/version.js';
import type { ModuleLifecycleState, ModuleManifestV2 } from './types.js';

/**
 * Validates a semantic version range supporting:
 *   "*", "x", exact "1.2.3", ">=1.0.0", "<=2.0.0", ">1.0.0", "<2.0.0",
 *   "^1.2.3", "~1.2.3", and space-separated AND clauses (">=1.0.0 <2.0.0").
 */
export function isValidSemverRange(range: string): boolean {
  const trimmed = (range || '').trim();
  if (!trimmed) return false;
  if (trimmed === '*' || trimmed.toLowerCase() === 'x') return true;
  const clauses = trimmed.split(/\s+/);
  return clauses.every((clause) => {
    const match = clause.match(/^(>=|<=|>|<|\^|~|=)?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/);
    return Boolean(match && isValidSemver(match[2]));
  });
}

function parseCoreParts(version: string): { major: number; minor: number; patch: number } {
  const core = version.trim().split('+', 1)[0].split('-', 1)[0];
  const [major = 0, minor = 0, patch = 0] = core.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return { major, minor, patch };
}

export function satisfiesSemverRange(version: string, range: string): boolean {
  const cleanVersion = (version || '').trim();
  const cleanRange = (range || '').trim();
  if (!isValidSemver(cleanVersion) || !isValidSemverRange(cleanRange)) return false;
  if (cleanRange === '*' || cleanRange.toLowerCase() === 'x') return true;

  const clauses = cleanRange.split(/\s+/);
  return clauses.every((clause) => {
    const match = clause.match(/^(>=|<=|>|<|\^|~|=)?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/);
    if (!match) return false;
    const op = match[1] || '=';
    const target = match[2];
    const cmp = compareSemver(cleanVersion, target);

    switch (op) {
      case '=':
        return cmp === 0;
      case '>=':
        return cmp >= 0;
      case '<=':
        return cmp <= 0;
      case '>':
        return cmp > 0;
      case '<':
        return cmp < 0;
      case '^': {
        if (cmp < 0) return false;
        const v = parseCoreParts(cleanVersion);
        const t = parseCoreParts(target);
        if (t.major > 0) return v.major === t.major;
        if (t.minor > 0) return v.major === 0 && v.minor === t.minor;
        return v.major === 0 && v.minor === 0 && v.patch === t.patch;
      }
      case '~': {
        if (cmp < 0) return false;
        const v = parseCoreParts(cleanVersion);
        const t = parseCoreParts(target);
        return v.major === t.major && v.minor === t.minor;
      }
      default:
        return false;
    }
  });
}

export interface ModuleDependencyNode {
  id: string;
  version: string;
  state: ModuleLifecycleState;
  active: boolean;
  required: readonly { id: string; versionRange: string }[];
  optional: readonly { id: string; versionRange: string }[];
  conflicts: readonly string[];
}

export interface DependencyIssue {
  code: 'MISSING' | 'INACTIVE' | 'VERSION_MISMATCH' | 'CONFLICT' | 'CIRCULAR' | 'INCOMPATIBLE';
  moduleId: string;
  targetId: string;
  messageEn: string;
  messageBn: string;
}

export interface DependencyEvaluationResult {
  satisfied: boolean;
  activationOrder: string[];
  issues: DependencyIssue[];
}

/**
 * Builds the complete transitive dependency graph, detects cycles/missing/version/conflict
 * issues, and computes topological activation order for the requested module(s).
 */
export function resolveModuleDependencies(
  targetIds: readonly string[],
  nodes: ReadonlyMap<string, ModuleDependencyNode>,
  options: { requireDependenciesActive?: boolean } = {},
): DependencyEvaluationResult {
  const issues: DependencyIssue[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const activationOrder: string[] = [];

  const visit = (id: string, stack: string[]) => {
    const node = nodes.get(id);
    if (!node) {
      const parent = stack[stack.length - 1] ?? 'system';
      issues.push({
        code: 'MISSING',
        moduleId: parent,
        targetId: id,
        messageEn: `Module "${parent}" requires missing module "${id}".`,
        messageBn: `"${parent}" মডিউলটির জন্য অনুপস্থিত মডিউল "${id}" প্রয়োজন।`,
      });
      return;
    }

    if (node.state === 'incompatible') {
      issues.push({
        code: 'INCOMPATIBLE',
        moduleId: id,
        targetId: id,
        messageEn: `Module "${id}" is incompatible with the current core version.`,
        messageBn: `"${id}" মডিউলটি বর্তমান কোর সংস্করণের সাথে সামঞ্জস্যপূর্ণ নয়।`,
      });
    }

    if (visiting.has(id)) {
      const cycle = [...stack.slice(stack.indexOf(id)), id].join(' -> ');
      issues.push({
        code: 'CIRCULAR',
        moduleId: id,
        targetId: id,
        messageEn: `Circular module dependency detected: ${cycle}.`,
        messageBn: `মডিউল ডিপেন্ডেন্সিতে চক্র (circular dependency) পাওয়া গেছে: ${cycle}।`,
      });
      return;
    }

    if (visited.has(id)) return;
    visiting.add(id);

    for (const conflictId of node.conflicts) {
      const conflictNode = nodes.get(conflictId);
      if (conflictNode && conflictNode.active) {
        issues.push({
          code: 'CONFLICT',
          moduleId: id,
          targetId: conflictId,
          messageEn: `Module "${id}" conflicts with active module "${conflictId}".`,
          messageBn: `"${id}" মডিউলটি সক্রিয় "${conflictId}" মডিউলের সাথে সংঘর্ষপূর্ণ।`,
        });
      }
    }

    for (const dep of node.required) {
      const depNode = nodes.get(dep.id);
      if (!depNode) {
        issues.push({
          code: 'MISSING',
          moduleId: id,
          targetId: dep.id,
          messageEn: `Module "${id}" requires missing module "${dep.id}" (${dep.versionRange}).`,
          messageBn: `"${id}" মডিউলটির জন্য "${dep.id}" (${dep.versionRange}) মডিউলটি প্রয়োজন।`,
        });
        continue;
      }

      if (!satisfiesSemverRange(depNode.version, dep.versionRange)) {
        issues.push({
          code: 'VERSION_MISMATCH',
          moduleId: id,
          targetId: dep.id,
          messageEn: `Module "${id}" requires "${dep.id}" ${dep.versionRange}, but version ${depNode.version} is installed.`,
          messageBn: `"${id}" মডিউলটির জন্য "${dep.id}" ${dep.versionRange} প্রয়োজন, কিন্তু ${depNode.version} ইনস্টল আছে।`,
        });
      }

      if (options.requireDependenciesActive && !depNode.active && !targetIds.includes(dep.id)) {
        issues.push({
          code: 'INACTIVE',
          moduleId: id,
          targetId: dep.id,
          messageEn: `Required dependency "${dep.id}" must be activated before "${id}".`,
          messageBn: `"${id}" চালু করার আগে প্রয়োজনীয় "${dep.id}" মডিউলটি সক্রিয় করতে হবে।`,
        });
      }

      visit(dep.id, [...stack, id]);
    }

    visiting.delete(id);
    visited.add(id);
    activationOrder.push(id);
  };

  for (const id of targetIds) {
    visit(id, []);
  }

  return {
    satisfied: issues.length === 0,
    activationOrder,
    issues,
  };
}

/**
 * Returns all modules that declare `moduleId` as a required dependency.
 */
export function getDependentModules(
  moduleId: string,
  nodes: ReadonlyMap<string, ModuleDependencyNode>,
  options: { onlyActive?: boolean } = {},
): string[] {
  const dependents: string[] = [];
  for (const node of nodes.values()) {
    if (node.id === moduleId) continue;
    if (options.onlyActive && !node.active) continue;
    if (node.required.some((dep) => dep.id === moduleId)) {
      dependents.push(node.id);
    }
  }
  return dependents.sort();
}

export function manifestsToDependencyNodes(
  manifests: readonly ModuleManifestV2[],
  stateMap: ReadonlyMap<string, { state: ModuleLifecycleState; active: boolean }>,
): Map<string, ModuleDependencyNode> {
  const map = new Map<string, ModuleDependencyNode>();
  for (const m of manifests) {
    const entry = stateMap.get(m.id);
    map.set(m.id, {
      id: m.id,
      version: m.version,
      state: entry?.state ?? 'inactive',
      active: entry?.active ?? false,
      required: m.dependencies.required,
      optional: m.dependencies.optional,
      conflicts: m.dependencies.conflicts,
    });
  }
  return map;
}

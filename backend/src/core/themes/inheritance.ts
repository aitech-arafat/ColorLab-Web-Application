import { satisfiesSemverRange } from '../modules/dependencies.js';
import { COLORLAB_CLASSIC_DEFAULT_TOKENS, mergeDesignTokens } from './tokens.js';
import type { ThemeDesignTokens, ThemeManifestV2 } from './types.js';

export const MAX_THEME_INHERITANCE_DEPTH = 3;

export interface ThemeInheritanceResolution {
  valid: boolean;
  chain: string[]; // [targetChild, parent, grandparent, ...]
  ancestorManifests: ThemeManifestV2[]; // [rootParent, ..., targetChild]
  mergedTokens: ThemeDesignTokens;
  mergedComponentVariants: Record<string, string>;
  errors: string[];
}

/**
 * Resolves controlled parent-child theme inheritance with:
 * - Circular inheritance detection
 * - Max inheritance depth (3)
 * - Parent version range verification
 * - Deterministic token and component variant inheritance (child overrides parent)
 */
export function resolveThemeInheritance(
  themeId: string,
  manifests: ReadonlyMap<string, ThemeManifestV2>,
): ThemeInheritanceResolution {
  const errors: string[] = [];
  const chain: string[] = [];
  const visited = new Set<string>();
  let currentId: string | undefined = themeId;

  while (currentId) {
    if (visited.has(currentId)) {
      errors.push(
        `Circular theme inheritance detected: ${[...chain, currentId].join(' -> ')}.`,
      );
      break;
    }
    if (chain.length >= MAX_THEME_INHERITANCE_DEPTH) {
      errors.push(
        `Theme inheritance exceeds maximum supported depth of ${MAX_THEME_INHERITANCE_DEPTH}.`,
      );
      break;
    }

    const current = manifests.get(currentId);
    if (!current) {
      errors.push(`Parent theme "${currentId}" is missing or not registered.`);
      break;
    }

    visited.add(currentId);
    chain.push(currentId);

    if (!current.parentTheme) break;

    const parentManifest = manifests.get(current.parentTheme.id);
    if (!parentManifest) {
      errors.push(
        `Theme "${current.id}" requires missing parent theme "${current.parentTheme.id}".`,
      );
      break;
    }

    if (!satisfiesSemverRange(parentManifest.version, current.parentTheme.versionRange)) {
      errors.push(
        `Theme "${current.id}" requires parent "${parentManifest.id}" ${current.parentTheme.versionRange}, but version ${parentManifest.version} is installed.`,
      );
    }

    currentId = current.parentTheme.id;
  }

  const ancestorManifests = chain
    .map((id) => manifests.get(id))
    .filter((m): m is ThemeManifestV2 => Boolean(m))
    .reverse();

  const mergedTokens = mergeDesignTokens(
    COLORLAB_CLASSIC_DEFAULT_TOKENS,
    ...ancestorManifests.map((m) => m.tokens),
  );

  const mergedComponentVariants: Record<string, string> = {};
  for (const m of ancestorManifests) {
    Object.assign(mergedComponentVariants, m.componentVariants);
  }

  return {
    valid: errors.length === 0,
    chain,
    ancestorManifests,
    mergedTokens,
    mergedComponentVariants,
    errors,
  };
}

/**
 * Returns all themes that declare `parentThemeId` as their parent.
 * Used to block deleting/uninstalling a parent theme required by installed child themes.
 */
export function getChildThemes(
  parentThemeId: string,
  manifests: ReadonlyMap<string, ThemeManifestV2>,
): string[] {
  const children: string[] = [];
  for (const m of manifests.values()) {
    if (m.parentTheme?.id === parentThemeId) {
      children.push(m.id);
    }
  }
  return children.sort();
}

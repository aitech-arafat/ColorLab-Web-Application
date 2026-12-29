import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { validateThemeManifestV2 } from '../../../backend/src/core/themes/manifest.js';
import { resolveThemeInheritance } from '../../../backend/src/core/themes/inheritance.js';
import { COLORLAB_CLASSIC_THEME_MANIFEST_V2 } from '../../../backend/src/core/themes/classicCatalog.js';
import { validateAndSanitizeCustomCss } from '../../../backend/src/core/themes/tokens.js';
import { validateBrandingAssetBuffer } from '../../../backend/src/modules/settings/settings.pure.js';

const themeRoot = path.resolve(process.cwd(), 'themes/colorlab-reference-theme');

test('reference child theme manifest v2 is valid and inherits cleanly from colorlab-classic', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(themeRoot, 'theme.json'), 'utf8'));
  const result = validateThemeManifestV2(raw);
  assert.equal(result.valid, true, result.errors.join('; '));
  assert.ok(result.manifest);
  assert.equal(result.manifest.classification, 'child');
  assert.equal(result.manifest.parentTheme?.id, 'colorlab-classic');

  const manifests = new Map([
    [COLORLAB_CLASSIC_THEME_MANIFEST_V2.id, COLORLAB_CLASSIC_THEME_MANIFEST_V2],
    [result.manifest.id, result.manifest],
  ]);
  const inh = resolveThemeInheritance('colorlab-reference-theme', manifests);
  assert.equal(inh.valid, true, inh.errors.join('; '));
  assert.deepEqual(inh.chain, ['colorlab-reference-theme', 'colorlab-classic']);
  assert.equal(inh.mergedTokens.colors.primary, '#0F3D5E');
  assert.equal(inh.mergedTokens.colors.accent, '#0EA5A4');
  // Inherited token preserved from parent
  assert.equal(inh.mergedTokens.colors.error, '#B91C1C');
  assert.equal(inh.mergedComponentVariants.product_card, 'showcase');
  assert.equal(inh.mergedComponentVariants.pagination, 'numbered');
});

test('reference theme stylesheet and preview SVG pass security checks', () => {
  const css = fs.readFileSync(path.join(themeRoot, 'styles/theme.css'), 'utf8');
  const cssRes = validateAndSanitizeCustomCss(css);
  assert.equal(cssRes.valid, true, cssRes.errors.join('; '));

  const svgBuf = fs.readFileSync(path.join(themeRoot, 'preview/screenshot.svg'));
  const svgRes = validateBrandingAssetBuffer(svgBuf, 'image/svg+xml');
  assert.equal(svgRes.valid, true, svgRes.error);
});

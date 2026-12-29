import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildModuleZipBuffer } from '../src/core/modules/packageSecurity.js';
import {
  COLORLAB_CLASSIC_THEME_ID,
  COLORLAB_CLASSIC_THEME_MANIFEST_V2,
} from '../src/core/themes/classicCatalog.js';
import {
  getChildThemes,
  MAX_THEME_INHERITANCE_DEPTH,
  resolveThemeInheritance,
} from '../src/core/themes/inheritance.js';
import {
  computeThemeManifestChecksum,
  isThemeProtectedFallback,
  validateThemeManifestV2,
} from '../src/core/themes/manifest.js';
import { validateThemeZipPackage } from '../src/core/themes/packageSecurity.js';
import {
  buildThemeSettingsView,
  extractCustomCssFromSettings,
  extractTokenOverridesFromSettings,
  resolveEffectiveSettingsObject,
  validateThemeSettingsInput,
  type StoredThemeSettingsEnvelope,
} from '../src/core/themes/settings.js';
import {
  CORE_COMPONENT_VARIANTS,
  CORE_LAYOUT_SLOTS,
  CORE_STOREFRONT_TEMPLATES,
  resolveThemeTemplate,
  validateThemeComponentVariants,
} from '../src/core/themes/templates.js';
import {
  buildThemeStyleBlock,
  COLORLAB_CLASSIC_DEFAULT_TOKENS,
  isSafeFontFamily,
  isValidHexColor,
  MAX_CUSTOM_CSS_BYTES,
  mergeDesignTokens,
  tokensToCssVariables,
  validateAndSanitizeCustomCss,
  validateDesignTokens,
} from '../src/core/themes/tokens.js';
import type { ThemeManifestV2 } from '../src/core/themes/types.js';
import { injectThemeStyleIntoHtml } from '../src/modules/seo/seo.ssr.js';

function makeValidThemeManifest(overrides: Partial<ThemeManifestV2> = {}): ThemeManifestV2 {
  return {
    ...COLORLAB_CLASSIC_THEME_MANIFEST_V2,
    id: 'sample-print-theme',
    slug: 'sample-print-theme',
    name: 'Sample Print Theme',
    displayName: { en: 'Sample Print Theme', bn: 'স্যাম্পল প্রিন্ট থিম' },
    version: '1.0.0',
    classification: 'standard',
    bundled: false,
    uninstallable: true,
    settingsSchema: [...COLORLAB_CLASSIC_THEME_MANIFEST_V2.settingsSchema],
    templates: ['homepage', 'product_details'],
    layoutSlots: ['header', 'main_content', 'footer'],
    componentVariants: { button: 'soft', product_card: 'showcase' },
    tokens: { colors: { primary: '#0F3D5E', accent: '#0EA5A4' } },
    assets: ['tokens/defaults.json', 'styles/theme.css'],
    previewImage: 'preview/screenshot.svg',
    integrity: { signatureAlgorithm: 'ed25519', publisherId: 'test-publisher' },
    ...overrides,
  };
}

describe('Phase 19 — Theme Manifest v2 Validation', () => {
  it('validates the built-in protected fallback colorlab-classic manifest', () => {
    const res = validateThemeManifestV2(COLORLAB_CLASSIC_THEME_MANIFEST_V2);
    assert.equal(res.valid, true, res.errors.join('; '));
    assert.equal(res.compatibleWithCore, true);
    assert.equal(res.compatibleWithExtensionApi, true);
    assert.equal(isThemeProtectedFallback(COLORLAB_CLASSIC_THEME_MANIFEST_V2.classification), true);
    assert.match(computeThemeManifestChecksum(COLORLAB_CLASSIC_THEME_MANIFEST_V2), /^[a-f0-9]{64}$/);
  });

  it('validates on-disk manifests for colorlab-classic and colorlab-reference-theme', () => {
    const classicJson = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'themes/colorlab-classic/theme.json'), 'utf8'),
    );
    const refJson = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'themes/colorlab-reference-theme/theme.json'), 'utf8'),
    );

    const classicRes = validateThemeManifestV2(classicJson);
    assert.equal(classicRes.valid, true, classicRes.errors.join('; '));

    const refRes = validateThemeManifestV2(refJson);
    assert.equal(refRes.valid, true, refRes.errors.join('; '));
    assert.equal(refRes.manifest?.parentTheme?.id, COLORLAB_CLASSIC_THEME_ID);
  });

  it('rejects duplicate IDs, uninstallable protected fallback, missing parent on child, and self-inheritance', () => {
    const dup = validateThemeManifestV2(makeValidThemeManifest({ id: 'dup-theme' }), {
      existingIds: new Set(['dup-theme']),
    });
    assert.equal(dup.valid, false);
    assert.match(dup.errors.join(' '), /Duplicate theme identifier/i);

    const badFallback = validateThemeManifestV2(
      makeValidThemeManifest({ classification: 'protected_fallback', uninstallable: true }),
    );
    assert.equal(badFallback.valid, false);
    assert.match(badFallback.errors.join(' '), /uninstallable=false/i);

    const childNoParent = validateThemeManifestV2(
      makeValidThemeManifest({ classification: 'child', parentTheme: undefined }),
    );
    assert.equal(childNoParent.valid, false);
    assert.match(childNoParent.errors.join(' '), /must declare a parentTheme/i);

    const selfInherit = validateThemeManifestV2(
      makeValidThemeManifest({
        id: 'self-ref',
        classification: 'child',
        parentTheme: { id: 'self-ref', versionRange: '>=1.0.0' },
      }),
    );
    assert.equal(selfInherit.valid, false);
    assert.match(selfInherit.errors.join(' '), /cannot inherit from itself/i);
  });

  it('rejects incompatible core versions and incompatible Extension API major versions', () => {
    const badCore = validateThemeManifestV2(
      makeValidThemeManifest({
        compatibility: {
          extensionApiVersion: '1.0.0',
          minCoreVersion: '9.9.9',
        },
      }),
      { coreVersion: '2.0.0-alpha.1', extensionApiVersion: '1.0.0' },
    );
    assert.equal(badCore.valid, false);
    assert.equal(badCore.compatibleWithCore, false);

    const badApi = validateThemeManifestV2(
      makeValidThemeManifest({
        compatibility: {
          extensionApiVersion: '2.0.0',
          minCoreVersion: '2.0.0-alpha.1',
        },
      }),
      { coreVersion: '2.0.0-alpha.1', extensionApiVersion: '1.0.0' },
    );
    assert.equal(badApi.valid, false);
    assert.equal(badApi.compatibleWithExtensionApi, false);
  });
});

describe('Phase 19 — Design Tokens & Scoped Custom CSS Security', () => {
  it('validates default classic tokens and emits both --brand-* and --clp-* CSS variables', () => {
    const check = validateDesignTokens(COLORLAB_CLASSIC_DEFAULT_TOKENS);
    assert.equal(check.valid, true, check.errors.join('; '));

    const vars = tokensToCssVariables(COLORLAB_CLASSIC_DEFAULT_TOKENS);
    assert.equal(vars['--brand-navy'], '#142B4A');
    assert.equal(vars['--brand-orange'], '#F28C28');
    assert.equal(vars['--clp-color-primary'], '#142B4A');
    assert.equal(vars['--clp-color-accent'], '#F28C28');
    assert.equal(isValidHexColor('#0F3D5E'), true);
    assert.equal(isValidHexColor('red'), false);
    assert.equal(isSafeFontFamily("'Hind Siliguri', sans-serif"), true);
    assert.equal(isSafeFontFamily("Arial; background: url(http://evil)"), false);
  });

  it('blocks dangerous CSS patterns, admin selectors, unbalanced braces, and oversized payloads', () => {
    const safeCss = '.hero-title { letter-spacing: -0.02em; }';
    const ok = validateAndSanitizeCustomCss(safeCss);
    assert.equal(ok.valid, true);
    const block = buildThemeStyleBlock(tokensToCssVariables(COLORLAB_CLASSIC_DEFAULT_TOKENS), ok.sanitized);
    assert.match(block, /\[data-clp-surface="storefront"\]/);

    const blockedSamples = [
      '@import url("https://evil.example/a.css");',
      '.x { background: url(https://evil.example/tracker.png); }',
      '.x { background: url(javascript:alert(1)); }',
      '.x { width: expression(alert(1)); }',
      '.x { behavior: url(x.htc); }',
      '.x { -moz-binding: url(x.xml); }',
      '</style><script>alert(1)</script>',
      '<script>alert(1)</script>',
      '[data-clp-admin] { display: none; }',
      '.clp-admin-shell { opacity: 0; }',
      '.unclosed { color: red;',
      '.extra-close { color: red; }}',
      `.big { content: "${'a'.repeat(MAX_CUSTOM_CSS_BYTES)}"; }`,
    ];

    for (const sample of blockedSamples) {
      const res = validateAndSanitizeCustomCss(sample);
      assert.equal(res.valid, false, `Expected CSS to be blocked: ${sample.slice(0, 60)}`);
    }
  });

  it('escapes </style> breakout attempts in injectThemeStyleIntoHtml', () => {
    const template = '<!doctype html><html><head><title>Test</title></head><body><div id="root"></div></body></html>';
    const out = injectThemeStyleIntoHtml(
      template,
      ':root { --x: 1; } </style><script>alert(1)</script>',
      'colorlab-classic" data-evil="1',
    );
    assert.equal(out.includes('</style><script>'), false);
    assert.match(out, /id="clp-theme-tokens"/);
    assert.match(out, /&quot;/);
  });
});

describe('Phase 19 — Parent-Child Inheritance & Template Resolution', () => {
  it('merges parent and child tokens & component variants in deterministic order', () => {
    const parent = COLORLAB_CLASSIC_THEME_MANIFEST_V2;
    const child = makeValidThemeManifest({
      id: 'child-slate',
      classification: 'child',
      parentTheme: { id: COLORLAB_CLASSIC_THEME_ID, versionRange: '>=2.0.0-alpha.1' },
      tokens: { colors: { accent: '#0EA5A4' } },
      componentVariants: { product_card: 'showcase' },
      templates: ['homepage'],
    });
    const manifests = new Map<string, ThemeManifestV2>([
      [parent.id, parent],
      [child.id, child],
    ]);

    const inh = resolveThemeInheritance(child.id, manifests);
    assert.equal(inh.valid, true, inh.errors.join('; '));
    assert.deepEqual(inh.chain, ['child-slate', 'colorlab-classic']);
    assert.equal(inh.mergedTokens.colors.primary, '#142B4A');
    assert.equal(inh.mergedTokens.colors.accent, '#0EA5A4');
    assert.equal(inh.mergedComponentVariants.product_card, 'showcase');
    assert.equal(inh.mergedComponentVariants.button, 'solid');
    assert.deepEqual(getChildThemes(COLORLAB_CLASSIC_THEME_ID, manifests), ['child-slate']);

    // Template resolution: child -> parent -> fallback
    const home = resolveThemeTemplate({
      templateKey: 'homepage',
      ancestorManifests: inh.ancestorManifests,
    });
    assert.equal(home.resolvedByThemeId, 'child-slate');
    assert.equal(home.resolutionLayer, 'child');

    const cart = resolveThemeTemplate({
      templateKey: 'cart',
      ancestorManifests: inh.ancestorManifests,
    });
    assert.equal(cart.resolvedByThemeId, 'colorlab-classic');
    assert.equal(cart.resolutionLayer, 'parent');

    const customMissing = resolveThemeTemplate({
      templateKey: 'unknown_template',
      ancestorManifests: inh.ancestorManifests,
    });
    assert.equal(customMissing.resolutionLayer, 'fallback');
    assert.equal(customMissing.fallbackUsed, true);
  });

  it('detects circular inheritance, missing parent, version mismatch, and depth limit > 3', () => {
    const a = makeValidThemeManifest({
      id: 'theme-a',
      classification: 'child',
      parentTheme: { id: 'theme-b', versionRange: '>=1.0.0' },
    });
    const b = makeValidThemeManifest({
      id: 'theme-b',
      classification: 'child',
      parentTheme: { id: 'theme-a', versionRange: '>=1.0.0' },
    });
    const circular = resolveThemeInheritance('theme-a', new Map([[a.id, a], [b.id, b]]));
    assert.equal(circular.valid, false);
    assert.match(circular.errors.join(' '), /Circular/i);

    const orphan = makeValidThemeManifest({
      id: 'theme-orphan',
      classification: 'child',
      parentTheme: { id: 'missing-parent', versionRange: '>=1.0.0' },
    });
    const missingRes = resolveThemeInheritance('theme-orphan', new Map([[orphan.id, orphan]]));
    assert.equal(missingRes.valid, false);
    assert.match(missingRes.errors.join(' '), /missing parent/i);

    const mismatch = makeValidThemeManifest({
      id: 'theme-mismatch',
      classification: 'child',
      parentTheme: { id: COLORLAB_CLASSIC_THEME_ID, versionRange: '>=9.0.0' },
    });
    const mismatchRes = resolveThemeInheritance(
      'theme-mismatch',
      new Map([[COLORLAB_CLASSIC_THEME_ID, COLORLAB_CLASSIC_THEME_MANIFEST_V2], [mismatch.id, mismatch]]),
    );
    assert.equal(mismatchRes.valid, false);
    assert.match(mismatchRes.errors.join(' '), /requires parent/i);

    // Build chain longer than MAX_THEME_INHERITANCE_DEPTH
    const deepMap = new Map<string, ThemeManifestV2>();
    for (let i = 0; i <= MAX_THEME_INHERITANCE_DEPTH; i += 1) {
      deepMap.set(
        `lvl-${i}`,
        makeValidThemeManifest({
          id: `lvl-${i}`,
          classification: i === 0 ? 'parent' : 'child',
          parentTheme: i === 0 ? undefined : { id: `lvl-${i - 1}`, versionRange: '>=1.0.0' },
        }),
      );
    }
    const deepRes = resolveThemeInheritance(`lvl-${MAX_THEME_INHERITANCE_DEPTH}`, deepMap);
    assert.equal(deepRes.valid, false);
    assert.match(deepRes.errors.join(' '), /maximum supported depth/i);
  });

  it('validates component variants and core catalog counts', () => {
    assert.equal(CORE_STOREFRONT_TEMPLATES.length, 16);
    assert.equal(CORE_LAYOUT_SLOTS.length, 12);
    assert.equal(Object.keys(CORE_COMPONENT_VARIANTS).length, 14);
    assert.equal(validateThemeComponentVariants({ button: 'soft', product_card: 'showcase' }).valid, true);
    assert.equal(validateThemeComponentVariants({ button: 'rainbow' }).valid, false);
    assert.equal(validateThemeComponentVariants({ non_existent: 'foo' }).valid, false);
  });
});

describe('Phase 19 — Theme Settings Validation & Draft Isolation', () => {
  it('validates settings, separates draft from published, and extracts token overrides', () => {
    const schema = COLORLAB_CLASSIC_THEME_MANIFEST_V2.settingsSchema;
    const ok = validateThemeSettingsInput(schema, {
      color_primary: '#0f3d5e',
      announcement_enabled: false,
      buttons_style: 'outline',
      custom_css: '.hero { border-radius: 16px; }',
    });
    assert.equal(ok.valid, true, JSON.stringify(ok.errors));
    assert.equal(ok.normalized.color_primary, '#0F3D5E');

    const bad = validateThemeSettingsInput(schema, {
      color_primary: 'not-a-hex',
      unknown_key: 'x',
      buttons_style: 'neon',
      custom_css: '@import url(https://evil.example/x.css);',
    });
    assert.equal(bad.valid, false);
    assert.equal(bad.errors.length, 4);

    const envelope: StoredThemeSettingsEnvelope = {
      published: { color_primary: '#112233' },
      draft: { color_primary: '#0F3D5E', custom_css: '.card { padding: 8px; }' },
      settingsVersion: 2,
      hasUnpublishedDraft: true,
      updatedAt: new Date().toISOString(),
      publishedAt: new Date().toISOString(),
    };
    const liveObj = resolveEffectiveSettingsObject(schema, envelope, false);
    const previewObj = resolveEffectiveSettingsObject(schema, envelope, true);
    assert.equal(liveObj.color_primary, '#112233');
    assert.equal(previewObj.color_primary, '#0F3D5E');
    assert.equal(extractCustomCssFromSettings(liveObj), '');
    assert.equal(extractCustomCssFromSettings(previewObj), '.card { padding: 8px; }');

    const overrides = extractTokenOverridesFromSettings(schema, previewObj);
    const merged = mergeDesignTokens(COLORLAB_CLASSIC_DEFAULT_TOKENS, overrides);
    assert.equal(merged.colors.primary, '#0F3D5E');

    const view = buildThemeSettingsView(schema, envelope);
    const primaryItem = view.find((v) => v.key === 'color_primary');
    assert.equal(primaryItem?.isDraftModified, true);
    assert.equal(primaryItem?.publishedValue, '#112233');
    assert.equal(primaryItem?.effectiveValue, '#0F3D5E');
  });
});

describe('Phase 19 — Theme ZIP Package Security', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const trustedKeys = new Map([['clp-key-1', publicKeyPem]]);
  const safeSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><rect width="100" height="60" fill="#142B4A"/></svg>';

  it('accepts a properly signed theme ZIP containing only allowlisted static assets', () => {
    const manifest = makeValidThemeManifest();
    const zip = buildModuleZipBuffer(
      [
        { path: 'theme.json', content: JSON.stringify(manifest, null, 2) },
        { path: 'styles/theme.css', content: '.btn-primary { border-radius: 12px; }' },
        { path: 'preview/screenshot.svg', content: safeSvg },
      ],
      {
        includeChecksums: true,
        signWith: { keyId: 'clp-key-1', publisherId: 'colorlab-test', privateKeyPem },
      },
    );

    const res = validateThemeZipPackage(zip, {
      requireSignature: true,
      trustedPublicKeys: trustedKeys,
    });
    assert.equal(res.report.valid, true, res.report.errors.join('; '));
    assert.equal(res.report.trust.trusted, true);
    assert.equal(res.report.checksumsValid, true);
    assert.match(res.report.previewDataUrl ?? '', /^data:image\/svg\+xml;base64,/);
  });

  it('rejects unsigned packages, untrusted keys, and tampered checksums when signature required', () => {
    const manifest = makeValidThemeManifest();
    const unsignedZip = buildModuleZipBuffer([
      { path: 'theme.json', content: JSON.stringify(manifest) },
    ]);
    const unsignedRes = validateThemeZipPackage(unsignedZip, {
      requireSignature: true,
      trustedPublicKeys: trustedKeys,
    });
    assert.equal(unsignedRes.report.valid, false);
    assert.equal(unsignedRes.report.trust.status, 'unsigned_rejected');

    const untrustedZip = buildModuleZipBuffer(
      [{ path: 'theme.json', content: JSON.stringify(manifest) }],
      {
        includeChecksums: true,
        signWith: { keyId: 'unknown-key', publisherId: 'attacker', privateKeyPem },
      },
    );
    const untrustedRes = validateThemeZipPackage(untrustedZip, {
      requireSignature: true,
      trustedPublicKeys: trustedKeys,
    });
    assert.equal(untrustedRes.report.valid, false);
    assert.equal(untrustedRes.report.trust.status, 'untrusted_signer');

    // Tampered checksum
    const tamperedZip = buildModuleZipBuffer([
      { path: 'theme.json', content: JSON.stringify(manifest) },
      { path: 'checksums.json', content: JSON.stringify({ 'theme.json': '0'.repeat(64) }) },
    ]);
    const tamperedRes = validateThemeZipPackage(tamperedZip, {
      requireSignature: false,
      trustedPublicKeys: trustedKeys,
    });
    assert.equal(tamperedRes.report.valid, false);
    assert.equal(tamperedRes.report.checksumsValid, false);
  });

  it('blocks ZIP Slip traversal, executable files (.js/.html/.php), unsafe CSS, and unsafe SVG', () => {
    const manifest = makeValidThemeManifest();
    const slipZip = buildModuleZipBuffer([
      { path: 'theme.json', content: JSON.stringify(manifest) },
      { path: '../../evil.css', content: '.x { color: red; }' },
    ]);
    assert.equal(
      validateThemeZipPackage(slipZip, { requireSignature: false, trustedPublicKeys: trustedKeys }).report.valid,
      false,
    );

    for (const badFile of ['script.js', 'shell.php', 'index.html']) {
      const execZip = buildModuleZipBuffer(
        [
          { path: 'theme.json', content: JSON.stringify(manifest) },
          { path: badFile, content: 'console.log(1)' },
        ],
        {
          includeChecksums: true,
          signWith: { keyId: 'clp-key-1', publisherId: 'test', privateKeyPem },
        },
      );
      const res = validateThemeZipPackage(execZip, {
        requireSignature: true,
        trustedPublicKeys: trustedKeys,
      });
      assert.equal(res.report.valid, false, `Expected ${badFile} to be rejected`);
      assert.match(res.report.errors.join(' '), /blocked/i);
    }

    const badCssZip = buildModuleZipBuffer(
      [
        { path: 'theme.json', content: JSON.stringify(manifest) },
        { path: 'styles/theme.css', content: '@import url("https://evil.example/a.css");' },
      ],
      {
        includeChecksums: true,
        signWith: { keyId: 'clp-key-1', publisherId: 'test', privateKeyPem },
      },
    );
    assert.equal(
      validateThemeZipPackage(badCssZip, { requireSignature: true, trustedPublicKeys: trustedKeys }).report.valid,
      false,
    );

    const badSvgZip = buildModuleZipBuffer(
      [
        { path: 'theme.json', content: JSON.stringify(manifest) },
        { path: 'preview/screenshot.svg', content: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' },
      ],
      {
        includeChecksums: true,
        signWith: { keyId: 'clp-key-1', publisherId: 'test', privateKeyPem },
      },
    );
    assert.equal(
      validateThemeZipPackage(badSvgZip, { requireSignature: true, trustedPublicKeys: trustedKeys }).report.valid,
      false,
    );
  });
});

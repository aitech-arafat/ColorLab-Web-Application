import type { ThemeDesignTokens, ThemePartialTokens } from './types.js';

export const COLORLAB_CLASSIC_DEFAULT_TOKENS: ThemeDesignTokens = Object.freeze({
  colors: Object.freeze({
    primary: '#142B4A',
    secondary: '#0F213A',
    accent: '#F28C28',
    background: '#F7F8FA',
    surface: '#FFFFFF',
    text: '#142B4A',
    textMuted: '#475569',
    border: '#E2E8F0',
    success: '#047857',
    warning: '#B45309',
    error: '#B91C1C',
  }),
  typography: Object.freeze({
    fontEn: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    fontBn: "'Hind Siliguri', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    headingFont: "'Plus Jakarta Sans', 'Hind Siliguri', system-ui, -apple-system, sans-serif",
    bodyFont: "'Plus Jakarta Sans', 'Hind Siliguri', system-ui, -apple-system, sans-serif",
    baseFontSize: '16px',
    headingWeight: '700',
    bodyWeight: '400',
    lineHeight: '1.5',
    letterSpacing: '-0.01em',
  }),
  layout: Object.freeze({
    containerWidth: '1280px',
    contentWidth: '1024px',
    gridGap: '24px',
    sectionSpacing: '64px',
    sidebarWidth: '280px',
  }),
  components: Object.freeze({
    borderRadius: '12px',
    borderWidth: '1px',
    shadowLevel: 'subtle',
    buttonStyle: 'solid',
    cardStyle: 'bordered',
    inputStyle: 'bordered',
    transitionDuration: '180ms',
  }),
});

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const CSS_LENGTH_RE = /^\d+(?:\.\d+)?(?:px|rem|em|%|ms|s)$/;
const CSS_UNITLESS_RE = /^\d+(?:\.\d+)?$/;
const CSS_LETTER_SPACING_RE = /^-?\d+(?:\.\d+)?(?:px|em|rem)$/;
const SAFE_FONT_FAMILY_RE = /^[a-zA-Z0-9\s,'"-]{2,180}$/;

const FORBIDDEN_CUSTOM_CSS_PATTERNS: ReadonlyArray<{ re: RegExp; reason: string }> = [
  { re: /@import\b/i, reason: '@import directives are blocked in theme custom CSS.' },
  { re: /url\s*\(\s*['"]?\s*(?:https?:|\/\/|javascript:|data:text\/html)/i, reason: 'External or executable url() references are blocked in custom CSS.' },
  { re: /javascript\s*:/i, reason: 'javascript: URIs are blocked in custom CSS.' },
  { re: /expression\s*\(/i, reason: 'CSS expression() is blocked.' },
  { re: /behavior\s*:/i, reason: 'Legacy behavior property is blocked.' },
  { re: /-moz-binding\s*:/i, reason: '-moz-binding is blocked.' },
  { re: /<\s*\/?\s*style\b/i, reason: 'HTML <style> tags are blocked inside custom CSS.' },
  { re: /<\s*\/?\s*script\b/i, reason: 'HTML <script> tags are blocked inside custom CSS.' },
  { re: /\[data-clp-admin|data-admin-shell|\.clp-admin-shell/i, reason: 'Custom CSS cannot target protected administrative interfaces.' },
];

export const MAX_CUSTOM_CSS_BYTES = 16 * 1024;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_RE.test((value || '').trim());
}

export function isSafeFontFamily(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!SAFE_FONT_FAMILY_RE.test(trimmed)) return false;
  if (/url\(|;|<|>|expression/i.test(trimmed)) return false;
  return true;
}

export function mergeDesignTokens(
  base: ThemeDesignTokens,
  ...overrides: ReadonlyArray<ThemePartialTokens | undefined>
): ThemeDesignTokens {
  let result: ThemeDesignTokens = {
    colors: { ...base.colors },
    typography: { ...base.typography },
    layout: { ...base.layout },
    components: { ...base.components },
  };
  for (const ov of overrides) {
    if (!ov) continue;
    result = {
      colors: { ...result.colors, ...(ov.colors ?? {}) },
      typography: { ...result.typography, ...(ov.typography ?? {}) },
      layout: { ...result.layout, ...(ov.layout ?? {}) },
      components: { ...result.components, ...(ov.components ?? {}) },
    };
  }
  return result;
}

export function validateDesignTokens(tokens: ThemeDesignTokens): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  for (const [key, value] of Object.entries(tokens.colors)) {
    if (!isValidHexColor(value)) {
      errors.push(`Token colors.${key} must be a valid hex color (got "${value}").`);
    }
  }

  for (const key of ['fontEn', 'fontBn', 'headingFont', 'bodyFont'] as const) {
    if (!isSafeFontFamily(tokens.typography[key])) {
      errors.push(`Token typography.${key} contains unsafe or invalid characters.`);
    }
  }
  if (!CSS_LENGTH_RE.test(tokens.typography.baseFontSize)) {
    errors.push(`Token typography.baseFontSize must be a valid CSS length.`);
  }
  if (!/^(?:[1-9]00|normal|bold)$/.test(tokens.typography.headingWeight)) {
    errors.push(`Token typography.headingWeight must be a valid font weight.`);
  }
  if (!/^(?:[1-9]00|normal|bold)$/.test(tokens.typography.bodyWeight)) {
    errors.push(`Token typography.bodyWeight must be a valid font weight.`);
  }
  if (!CSS_UNITLESS_RE.test(tokens.typography.lineHeight)) {
    errors.push(`Token typography.lineHeight must be a positive unitless number.`);
  }
  if (!CSS_LETTER_SPACING_RE.test(tokens.typography.letterSpacing)) {
    errors.push(`Token typography.letterSpacing must be a valid CSS length.`);
  }

  for (const [key, value] of Object.entries(tokens.layout)) {
    if (!CSS_LENGTH_RE.test(value)) {
      errors.push(`Token layout.${key} must be a valid CSS length (got "${value}").`);
    }
  }

  if (!CSS_LENGTH_RE.test(tokens.components.borderRadius)) {
    errors.push('Token components.borderRadius must be a valid CSS length.');
  }
  if (!CSS_LENGTH_RE.test(tokens.components.borderWidth)) {
    errors.push('Token components.borderWidth must be a valid CSS length.');
  }
  if (!['none', 'subtle', 'elevated'].includes(tokens.components.shadowLevel)) {
    errors.push('Token components.shadowLevel must be none, subtle, or elevated.');
  }
  if (!['solid', 'soft', 'outline'].includes(tokens.components.buttonStyle)) {
    errors.push('Token components.buttonStyle must be solid, soft, or outline.');
  }
  if (!['bordered', 'elevated', 'flat'].includes(tokens.components.cardStyle)) {
    errors.push('Token components.cardStyle must be bordered, elevated, or flat.');
  }
  if (!['bordered', 'filled'].includes(tokens.components.inputStyle)) {
    errors.push('Token components.inputStyle must be bordered or filled.');
  }
  if (!CSS_LENGTH_RE.test(tokens.components.transitionDuration)) {
    errors.push('Token components.transitionDuration must be a valid CSS duration (e.g. 180ms).');
  }

  return { valid: errors.length === 0, errors };
}

export function validateAndSanitizeCustomCss(rawCss: string): {
  valid: boolean;
  sanitized: string;
  errors: string[];
} {
  const value = String(rawCss ?? '').trim();
  if (!value) {
    return { valid: true, sanitized: '', errors: [] };
  }
  const bytes = Buffer.byteLength(value, 'utf8');
  if (bytes > MAX_CUSTOM_CSS_BYTES) {
    return {
      valid: false,
      sanitized: '',
      errors: [`Custom CSS (${bytes} bytes) exceeds maximum allowed limit of ${MAX_CUSTOM_CSS_BYTES} bytes.`],
    };
  }
  const errors: string[] = [];
  for (const rule of FORBIDDEN_CUSTOM_CSS_PATTERNS) {
    if (rule.re.test(value)) {
      errors.push(rule.reason);
    }
  }
  // Check balanced braces to prevent escaping scope block
  let depth = 0;
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] === '{') depth += 1;
    else if (value[i] === '}') depth -= 1;
    if (depth < 0) {
      errors.push('Custom CSS has unbalanced closing brace "}".');
      break;
    }
  }
  if (depth !== 0) {
    errors.push('Custom CSS has unbalanced braces.');
  }

  return {
    valid: errors.length === 0,
    sanitized: errors.length === 0 ? value : '',
    errors,
  };
}

export function shadowLevelToCss(level: ThemeDesignTokens['components']['shadowLevel']): string {
  if (level === 'none') return 'none';
  if (level === 'elevated') return '0 10px 25px -5px rgba(15, 33, 58, 0.14), 0 4px 10px -4px rgba(15, 33, 58, 0.08)';
  return '0 1px 3px 0 rgba(15, 33, 58, 0.08), 0 1px 2px -1px rgba(15, 33, 58, 0.06)';
}

/**
 * Converts validated design tokens into CSS custom properties compatible with
 * the existing ColorLab storefront (`--brand-*`) AND new V2.0 `--clp-*` tokens.
 */
export function tokensToCssVariables(tokens: ThemeDesignTokens): Record<string, string> {
  return {
    '--brand-navy': tokens.colors.primary,
    '--brand-navy-deep': tokens.colors.secondary,
    '--brand-orange': tokens.colors.accent,
    '--brand-bg': tokens.colors.background,
    '--brand-surface': tokens.colors.surface,
    '--brand-border': tokens.colors.border,
    '--brand-text-muted': tokens.colors.textMuted,
    '--clp-color-primary': tokens.colors.primary,
    '--clp-color-secondary': tokens.colors.secondary,
    '--clp-color-accent': tokens.colors.accent,
    '--clp-color-bg': tokens.colors.background,
    '--clp-color-surface': tokens.colors.surface,
    '--clp-color-text': tokens.colors.text,
    '--clp-color-text-muted': tokens.colors.textMuted,
    '--clp-color-border': tokens.colors.border,
    '--clp-color-success': tokens.colors.success,
    '--clp-color-warning': tokens.colors.warning,
    '--clp-color-error': tokens.colors.error,
    '--clp-font-en': tokens.typography.fontEn,
    '--clp-font-bn': tokens.typography.fontBn,
    '--clp-font-heading': tokens.typography.headingFont,
    '--clp-font-body': tokens.typography.bodyFont,
    '--clp-font-size-base': tokens.typography.baseFontSize,
    '--clp-font-weight-heading': tokens.typography.headingWeight,
    '--clp-font-weight-body': tokens.typography.bodyWeight,
    '--clp-line-height': tokens.typography.lineHeight,
    '--clp-letter-spacing': tokens.typography.letterSpacing,
    '--clp-container-width': tokens.layout.containerWidth,
    '--clp-content-width': tokens.layout.contentWidth,
    '--clp-grid-gap': tokens.layout.gridGap,
    '--clp-section-spacing': tokens.layout.sectionSpacing,
    '--clp-sidebar-width': tokens.layout.sidebarWidth,
    '--clp-radius': tokens.components.borderRadius,
    '--clp-border-width': tokens.components.borderWidth,
    '--clp-shadow': shadowLevelToCss(tokens.components.shadowLevel),
    '--clp-transition': tokens.components.transitionDuration,
  };
}

export function buildThemeStyleBlock(cssVars: Record<string, string>, scopedCustomCss = ''): string {
  const declarations = Object.entries(cssVars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');
  const base = `:root {\n${declarations}\n}`;
  if (!scopedCustomCss.trim()) return base;
  // Scope custom CSS inside storefront root wrapper to prevent leaking onto admin shell
  return `${base}\n[data-clp-surface="storefront"] {\n${scopedCustomCss.trim()}\n}`;
}

import type { ThemeManifestV2 } from './types.js';

export const CORE_STOREFRONT_TEMPLATES: readonly string[] = Object.freeze([
  'homepage',
  'shop',
  'product_archive',
  'product_category',
  'product_search',
  'product_details',
  'cart',
  'checkout',
  'customer_auth',
  'cms_page',
  'printing_services',
  'order_tracking',
  'faq',
  'contact',
  'not_found',
  'maintenance',
]);

export const CORE_LAYOUT_SLOTS: readonly string[] = Object.freeze([
  'announcement_bar',
  'header',
  'primary_nav',
  'mega_menu',
  'search_area',
  'main_content',
  'sidebar',
  'promotional_sections',
  'product_grid',
  'footer',
  'mobile_nav',
  'floating_cart_actions',
]);

export const CORE_COMPONENT_VARIANTS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  button: ['solid', 'soft', 'outline'],
  input: ['bordered', 'filled'],
  product_card: ['classic', 'compact', 'showcase'],
  category_card: ['classic', 'overlay', 'minimal'],
  price_display: ['inline', 'stacked', 'badge'],
  product_gallery: ['thumbnails_bottom', 'thumbnails_side'],
  attribute_selector: ['pills', 'dropdown', 'swatches'],
  quantity_selector: ['stepper', 'input'],
  promo_banner: ['split', 'full_bleed', 'card'],
  breadcrumbs: ['slash', 'chevron'],
  pagination: ['numbered', 'compact'],
  empty_state: ['centered', 'card'],
  loading_state: ['skeleton', 'spinner'],
  error_state: ['inline', 'card'],
});

export interface TemplateResolutionResult {
  templateKey: string;
  resolvedByThemeId: string;
  resolutionLayer: 'child' | 'active' | 'parent' | 'fallback';
  fallbackUsed: boolean;
}

/**
 * Deterministic template resolution order:
 *   1. Compatible child theme override
 *   2. Compatible active theme template
 *   3. Compatible parent theme template
 *   4. Protected core fallback template (colorlab-classic)
 */
export function resolveThemeTemplate(params: {
  templateKey: string;
  ancestorManifests: readonly ThemeManifestV2[]; // [rootParent, ..., activeOrChild]
  fallbackThemeId?: string;
}): TemplateResolutionResult {
  const fallbackId = params.fallbackThemeId ?? 'colorlab-classic';
  const ordered = [...params.ancestorManifests].reverse(); // [target, parent, grandparent]

  for (let i = 0; i < ordered.length; i += 1) {
    const manifest = ordered[i];
    if (manifest.templates.includes(params.templateKey)) {
      const layer: TemplateResolutionResult['resolutionLayer'] =
        i === 0
          ? manifest.classification === 'child'
            ? 'child'
            : 'active'
          : 'parent';
      return {
        templateKey: params.templateKey,
        resolvedByThemeId: manifest.id,
        resolutionLayer: layer,
        fallbackUsed: false,
      };
    }
  }

  return {
    templateKey: params.templateKey,
    resolvedByThemeId: fallbackId,
    resolutionLayer: 'fallback',
    fallbackUsed: true,
  };
}

export function validateThemeComponentVariants(
  variants: Readonly<Record<string, string>>,
): { valid: boolean; errors: string[]; normalized: Record<string, string> } {
  const errors: string[] = [];
  const normalized: Record<string, string> = {};
  for (const [component, variant] of Object.entries(variants)) {
    const allowed = CORE_COMPONENT_VARIANTS[component];
    if (!allowed) {
      errors.push(`Unknown component variant key "${component}".`);
      continue;
    }
    if (!allowed.includes(variant)) {
      errors.push(
        `Invalid variant "${variant}" for component "${component}". Allowed: ${allowed.join(', ')}.`,
      );
      continue;
    }
    normalized[component] = variant;
  }
  return { valid: errors.length === 0, errors, normalized };
}

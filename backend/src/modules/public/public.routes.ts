import { Router, type NextFunction, type Request, type Response } from 'express';
import { type RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { checkDatabaseReadiness, queryRows } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';
import { validateProductConfiguration } from '../catalog/catalog.rules.js';
import type {
  OptionInputType,
  ProductOptionDetail,
  ProductOptionRuleDetail,
  ProductQuantityPresetDetail,
  RuleAction,
  RuleOperator,
} from '../catalog/catalog.types.js';
import { validateConfigurationBodySchema } from '../catalog/catalog.validator.js';

export const publicRouter = Router();

const listProductsQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().max(120).optional().default(''),
  subcategory: z.string().trim().max(120).optional().default(''),
  productType: z
    .enum([
      'all',
      'standard_print',
      'custom_print',
      'packaging',
      'publication',
      'large_format',
      'merchandise',
      'document',
    ])
    .optional()
    .default('all'),
  featured: z.enum(['0', '1', 'true', 'false']).optional(),
  sort: z.enum(['newest', 'display_order', 'name_asc', 'name_desc']).optional().default('display_order'),
  lang: z.enum(['en', 'bn']).optional().default('en'),
  page: z.coerce.number().int().min(1).max(100).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
});

const slugParamSchema = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9-]+$/i, 'Invalid slug format.');

interface CategoryRow extends RowDataPacket {
  id: string;
  parent_id: string | null;
  slug: string;
  name_en: string;
  name_bn: string;
  description_en: string | null;
  description_bn: string | null;
  image_path: string | null;
  icon_name: string | null;
  sort_order: number;
  is_featured: number;
  show_in_nav: number;
  show_in_home: number;
  seo_title: string | null;
  seo_description: string | null;
  active_product_count: string | number;
}

interface ProductListRow extends RowDataPacket {
  id: string;
  sku: string;
  slug: string;
  category_slug: string;
  category_name_en: string;
  category_name_bn: string;
  subcategory_slug: string | null;
  subcategory_name_en: string | null;
  subcategory_name_bn: string | null;
  product_type: string;
  name: string | null;
  short_description: string | null;
  pricing_mode: 'calculated' | 'manual_quote' | 'hybrid';
  minimum_quantity: number;
  maximum_quantity: number | null;
  quantity_increment: number;
  allow_custom_quantity: number;
  supports_single_side: number;
  supports_double_side: number;
  requires_artwork: number;
  design_service_available: number;
  is_urgent_eligible: number;
  estimated_delivery_text_en: string | null;
  estimated_delivery_text_bn: string | null;
  is_featured: number;
  base_price: string | number | null;
  rule_min_charge: string | number | null;
  has_published_rule: number;
  primary_image_path: string | null;
  primary_thumbnail_path: string | null;
  primary_image_alt: string | null;
}

interface CountRow extends RowDataPacket {
  total: string | number;
}

interface ProductDetailRow extends RowDataPacket {
  id: string;
  sku: string;
  slug: string;
  category_id: string;
  category_slug: string;
  category_name_en: string;
  category_name_bn: string;
  subcategory_slug: string | null;
  subcategory_name_en: string | null;
  subcategory_name_bn: string | null;
  product_type: string;
  tags_json: unknown;
  pricing_mode: 'calculated' | 'manual_quote' | 'hybrid';
  minimum_quantity: number;
  maximum_quantity: number | null;
  quantity_increment: number;
  allow_custom_quantity: number;
  supports_single_side: number;
  supports_double_side: number;
  requires_artwork: number;
  design_service_available: number;
  is_urgent_eligible: number;
  estimated_production_hours: number | null;
  estimated_delivery_text_en: string | null;
  estimated_delivery_text_bn: string | null;
  material_spec_notes: string | null;
  artwork_spec_notes: string | null;
  is_featured: number;
  seo_title: string | null;
  seo_description: string | null;
  seo_keywords: string | null;
  canonical_url: string | null;
  social_image_path: string | null;
  name_en: string | null;
  short_description_en: string | null;
  description_en: string | null;
  printing_guidelines_en: string | null;
  name_bn: string | null;
  short_description_bn: string | null;
  description_bn: string | null;
  printing_guidelines_bn: string | null;
}

function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function parseJsonValue<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

async function fetchPublicProductConfiguration(productId: string | number): Promise<{
  options: ProductOptionDetail[];
  optionRules: ProductOptionRuleDetail[];
  quantityPresets: ProductQuantityPresetDetail[];
}> {
  const [optionRows, ruleRows, presetRows] = await Promise.all([
    queryRows<RowDataPacket[]>(
      `SELECT
         po.id AS option_id, po.option_code, po.name_en AS option_name_en, po.name_bn AS option_name_bn,
         po.input_type, po.is_required, po.is_active, po.is_customer_visible, po.is_internal_only,
         po.default_value, po.min_value, po.max_value, po.help_text_en, po.help_text_bn,
         po.validation_rules_json, po.sort_order AS option_sort,
         ov.id AS value_id, ov.value_code, ov.label_en, ov.label_bn, ov.is_default,
         ov.is_active AS val_is_active, ov.sort_order AS val_sort
       FROM product_options po
       LEFT JOIN option_values ov ON ov.product_option_id = po.id AND ov.is_active = 1
       WHERE po.product_id = ?
         AND po.is_active = 1
         AND po.is_customer_visible = 1
         AND po.is_internal_only = 0
       ORDER BY po.sort_order ASC, po.id ASC, ov.sort_order ASC, ov.id ASC`,
      [productId],
    ),
    queryRows<RowDataPacket[]>(
      `SELECT * FROM product_option_rules
       WHERE product_id = ? AND is_active = 1
       ORDER BY sort_order ASC, id ASC`,
      [productId],
    ),
    queryRows<RowDataPacket[]>(
      `SELECT * FROM product_quantity_presets
       WHERE product_id = ? AND is_active = 1
       ORDER BY sort_order ASC, quantity_value ASC`,
      [productId],
    ),
  ]);

  const optionsMap = new Map<string, ProductOptionDetail>();
  for (const row of optionRows) {
    const optId = String(row.option_id);
    let existing = optionsMap.get(optId);
    if (!existing) {
      existing = {
        id: Number(row.option_id),
        optionCode: String(row.option_code),
        nameEn: String(row.option_name_en),
        nameBn: String(row.option_name_bn),
        inputType: row.input_type as OptionInputType,
        isRequired: Boolean(row.is_required),
        isActive: Boolean(row.is_active),
        isCustomerVisible: Boolean(row.is_customer_visible),
        isInternalOnly: Boolean(row.is_internal_only),
        defaultValue: row.default_value ? String(row.default_value) : null,
        minValue: row.min_value !== null && row.min_value !== undefined ? Number(row.min_value) : null,
        maxValue: row.max_value !== null && row.max_value !== undefined ? Number(row.max_value) : null,
        helpTextEn: row.help_text_en ? String(row.help_text_en) : null,
        helpTextBn: row.help_text_bn ? String(row.help_text_bn) : null,
        validationRules: parseJsonValue<Record<string, unknown> | null>(row.validation_rules_json, null),
        sortOrder: Number(row.option_sort ?? 0),
        values: [],
      };
      optionsMap.set(optId, existing);
    }

    if (row.value_id && row.value_code) {
      existing.values.push({
        id: Number(row.value_id),
        valueCode: String(row.value_code),
        labelEn: String(row.label_en ?? row.value_code),
        labelBn: String(row.label_bn ?? row.label_en ?? row.value_code),
        isDefault: Boolean(row.is_default),
        isActive: Boolean(row.val_is_active ?? 1),
        sortOrder: Number(row.val_sort ?? 0),
        pricingFactorCode: null,
        paperTypeId: null,
        finishingOptionId: null,
        metadata: null,
      });
    }
  }

  const optionRules: ProductOptionRuleDetail[] = ruleRows.map((rule) => ({
    id: Number(rule.id),
    sourceOptionCode: String(rule.source_option_code),
    operator: rule.operator as RuleOperator,
    triggerValues: parseJsonValue<string[]>(rule.trigger_values_json, []),
    targetOptionCode: String(rule.target_option_code),
    ruleAction: rule.rule_action as RuleAction,
    allowedValues: parseJsonValue<string[] | null>(rule.allowed_values_json, null),
    errorMessageEn: rule.error_message_en ? String(rule.error_message_en) : null,
    errorMessageBn: rule.error_message_bn ? String(rule.error_message_bn) : null,
    isActive: Boolean(rule.is_active),
    sortOrder: Number(rule.sort_order ?? 0),
  }));

  const quantityPresets: ProductQuantityPresetDetail[] = presetRows.map((p) => ({
    id: Number(p.id),
    quantityValue: Number(p.quantity_value),
    labelEn: p.label_en ? String(p.label_en) : null,
    labelBn: p.label_bn ? String(p.label_bn) : null,
    isDefault: Boolean(p.is_default),
    sortOrder: Number(p.sort_order ?? 0),
    isActive: Boolean(p.is_active),
  }));

  return {
    options: Array.from(optionsMap.values()),
    optionRules,
    quantityPresets,
  };
}

publicRouter.get('/categories', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);

    if (readiness.status !== 'ready') {
      res.status(200).json({
        success: true,
        data: {
          items: [],
          catalogReady: false,
          databaseStatus: readiness.status,
        },
      });
      return;
    }

    const rows = await queryRows<CategoryRow[]>(
      `SELECT
         c.id,
         c.parent_id,
         c.slug,
         c.name_en,
         c.name_bn,
         c.description_en,
         c.description_bn,
         c.image_path,
         c.icon_name,
         c.sort_order,
         c.is_featured,
         c.show_in_nav,
         c.show_in_home,
         c.seo_title,
         c.seo_description,
         (
           SELECT COUNT(*) FROM products p
           WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
             AND p.status = 'active'
             AND p.deleted_at IS NULL
         ) AS active_product_count
       FROM categories c
       WHERE c.is_active = 1
         AND c.deleted_at IS NULL
       ORDER BY COALESCE(c.parent_id, 0) ASC, c.sort_order ASC, c.id ASC`,
    );

    res.status(200).json({
      success: true,
      data: {
        items: rows.map((row) => ({
          id: String(row.id),
          parentId: row.parent_id ? String(row.parent_id) : null,
          slug: row.slug,
          nameEn: row.name_en,
          nameBn: row.name_bn,
          descriptionEn: row.description_en,
          descriptionBn: row.description_bn,
          imagePath: row.image_path,
          iconName: row.icon_name,
          sortOrder: Number(row.sort_order),
          isFeatured: Boolean(row.is_featured),
          showInNav: Boolean(row.show_in_nav),
          showInHome: Boolean(row.show_in_home),
          seoTitle: row.seo_title,
          seoDescription: row.seo_description,
          activeProductCount: Number(row.active_product_count ?? 0),
        })),
        catalogReady: true,
        databaseStatus: readiness.status,
      },
    });
  } catch (error) {
    next(error);
  }
});

publicRouter.get('/categories/:slug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const slugCheck = slugParamSchema.safeParse(req.params.slug);
    if (!slugCheck.success) {
      throw new AppError('Invalid category slug.', 400, 'VALIDATION_ERROR');
    }

    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);
    if (readiness.status !== 'ready') {
      res.status(200).json({
        success: true,
        data: { category: null, subcategories: [], catalogReady: false, databaseStatus: readiness.status },
      });
      return;
    }

    const rows = await queryRows<CategoryRow[]>(
      `SELECT
         c.id, c.parent_id, c.slug, c.name_en, c.name_bn, c.description_en, c.description_bn,
         c.image_path, c.icon_name, c.sort_order, c.is_featured, c.show_in_nav, c.show_in_home,
         c.seo_title, c.seo_description,
         (
           SELECT COUNT(*) FROM products p
           WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
             AND p.status = 'active' AND p.deleted_at IS NULL
         ) AS active_product_count
       FROM categories c
       WHERE c.slug = ? AND c.is_active = 1 AND c.deleted_at IS NULL
       LIMIT 1`,
      [slugCheck.data],
    );
    const cat = rows[0];
    if (!cat) {
      throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
    }

    const childRows = await queryRows<CategoryRow[]>(
      `SELECT
         c.id, c.parent_id, c.slug, c.name_en, c.name_bn, c.description_en, c.description_bn,
         c.image_path, c.icon_name, c.sort_order, c.is_featured, c.show_in_nav, c.show_in_home,
         c.seo_title, c.seo_description,
         (
           SELECT COUNT(*) FROM products p
           WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
             AND p.status = 'active' AND p.deleted_at IS NULL
         ) AS active_product_count
       FROM categories c
       WHERE c.parent_id = ? AND c.is_active = 1 AND c.deleted_at IS NULL
       ORDER BY c.sort_order ASC, c.id ASC`,
      [cat.id],
    );

    const mapCat = (row: CategoryRow) => ({
      id: String(row.id),
      parentId: row.parent_id ? String(row.parent_id) : null,
      slug: row.slug,
      nameEn: row.name_en,
      nameBn: row.name_bn,
      descriptionEn: row.description_en,
      descriptionBn: row.description_bn,
      imagePath: row.image_path,
      iconName: row.icon_name,
      sortOrder: Number(row.sort_order),
      isFeatured: Boolean(row.is_featured),
      showInNav: Boolean(row.show_in_nav),
      showInHome: Boolean(row.show_in_home),
      seoTitle: row.seo_title,
      seoDescription: row.seo_description,
      activeProductCount: Number(row.active_product_count ?? 0),
    });

    res.status(200).json({
      success: true,
      data: {
        category: mapCat(cat),
        subcategories: childRows.map(mapCat),
        catalogReady: true,
        databaseStatus: readiness.status,
      },
    });
  } catch (error) {
    next(error);
  }
});

publicRouter.get('/products', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = listProductsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError('Invalid catalog query parameters.', 400, 'VALIDATION_ERROR');
    }

    const { q, category, subcategory, productType, featured, sort, lang, page, limit } = parsed.data;
    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);

    if (readiness.status !== 'ready') {
      res.status(200).json({
        success: true,
        data: {
          items: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
          catalogReady: false,
          databaseStatus: readiness.status,
        },
      });
      return;
    }

    const whereClauses: string[] = [
      "p.status = 'active'",
      'p.deleted_at IS NULL',
      'c.is_active = 1',
      'c.deleted_at IS NULL',
    ];
    const filterParams: (string | number)[] = [];

    if (category) {
      whereClauses.push('(c.slug = ? OR sub_c.slug = ?)');
      filterParams.push(category, category);
    }

    if (subcategory) {
      whereClauses.push('sub_c.slug = ?');
      filterParams.push(subcategory);
    }

    if (productType && productType !== 'all') {
      whereClauses.push('p.product_type = ?');
      filterParams.push(productType);
    }

    if (featured === '1' || featured === 'true') {
      whereClauses.push('p.is_featured = 1');
    }

    if (q) {
      const pattern = `%${escapeLikePattern(q)}%`;
      whereClauses.push('p.is_search_visible = 1');
      whereClauses.push(
        '(pt_en.name LIKE ? OR pt_bn.name LIKE ? OR pt_en.short_description LIKE ? OR pt_bn.short_description LIKE ? OR p.sku LIKE ? OR c.name_en LIKE ? OR c.name_bn LIKE ?)',
      );
      filterParams.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const whereSql = whereClauses.join(' AND ');
    const orderSql =
      sort === 'name_asc'
        ? 'COALESCE(pt.name, pt_en.name, p.slug) ASC, p.id DESC'
        : sort === 'name_desc'
          ? 'COALESCE(pt.name, pt_en.name, p.slug) DESC, p.id DESC'
          : sort === 'newest'
            ? 'p.is_featured DESC, COALESCE(p.published_at, p.created_at) DESC, p.id DESC'
            : 'p.is_featured DESC, p.display_order ASC, p.id DESC';

    const countRows = await queryRows<CountRow[]>(
      `SELECT COUNT(DISTINCT p.id) AS total
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sub_c ON sub_c.id = p.subcategory_id
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
       WHERE ${whereSql}`,
      filterParams,
    );

    const total = Number(countRows[0]?.total ?? 0);
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const offset = (page - 1) * limit;

    const listRows = await queryRows<ProductListRow[]>(
      `SELECT
         p.id,
         p.sku,
         p.slug,
         c.slug AS category_slug,
         c.name_en AS category_name_en,
         c.name_bn AS category_name_bn,
         sub_c.slug AS subcategory_slug,
         sub_c.name_en AS subcategory_name_en,
         sub_c.name_bn AS subcategory_name_bn,
         p.product_type,
         COALESCE(pt.name, pt_en.name, p.slug) AS name,
         COALESCE(pt.short_description, pt_en.short_description) AS short_description,
         p.pricing_mode,
         p.minimum_quantity,
         p.maximum_quantity,
         p.quantity_increment,
         p.allow_custom_quantity,
         p.supports_single_side,
         p.supports_double_side,
         p.requires_artwork,
         p.design_service_available,
         p.is_urgent_eligible,
         p.estimated_delivery_text_en,
         p.estimated_delivery_text_bn,
         p.is_featured,
         p.base_price,
         (
           SELECT COALESCE(NULLIF(pr.minimum_selling_price, 0), NULLIF(pr.minimum_order_charge, 0))
           FROM pricing_rules pr
           WHERE (pr.product_id = p.id OR (pr.product_id IS NULL AND pr.category_id = p.category_id))
             AND pr.is_active = 1 AND pr.version_status = 'published'
           ORDER BY (pr.product_id IS NOT NULL) DESC, pr.priority ASC, pr.id DESC
           LIMIT 1
         ) AS rule_min_charge,
         (
           SELECT CASE WHEN COUNT(*) > 0 THEN 1 ELSE 0 END
           FROM pricing_rules pr
           WHERE (pr.product_id = p.id OR (pr.product_id IS NULL AND pr.category_id = p.category_id))
             AND pr.is_active = 1 AND pr.version_status = 'published'
         ) AS has_published_rule,
         (
           SELECT pi.image_path FROM product_images pi
           WHERE pi.product_id = p.id
           ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
         ) AS primary_image_path,
         (
           SELECT COALESCE(pi.thumbnail_path, pi.image_path) FROM product_images pi
           WHERE pi.product_id = p.id
           ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
         ) AS primary_thumbnail_path,
         (
           SELECT COALESCE(pi.alt_text_en, pt_en.name, p.slug) FROM product_images pi
           WHERE pi.product_id = p.id
           ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
         ) AS primary_image_alt
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sub_c ON sub_c.id = p.subcategory_id
       LEFT JOIN product_translations pt ON pt.product_id = p.id AND pt.language_code = ?
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
       WHERE ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [lang, ...filterParams, limit, offset],
    );

    const resolveStartingPrice = (row: ProductListRow) => {
      if (row.pricing_mode === 'manual_quote') {
        return { displayType: 'manual_quote' as const, amount: null, currency: 'BDT' as const };
      }
      const ruleAmt = row.rule_min_charge !== null ? Number(row.rule_min_charge) : 0;
      const baseAmt = row.base_price !== null ? Number(row.base_price) : 0;
      const candidate = ruleAmt > 0 ? ruleAmt : baseAmt > 0 ? baseAmt : 0;
      if (candidate > 0) {
        return {
          displayType: row.has_published_rule ? ('starting_from' as const) : ('base_unit' as const),
          amount: Number(candidate.toFixed(2)),
          currency: 'BDT' as const,
        };
      }
      return {
        displayType: row.has_published_rule ? ('configured' as const) : ('manual_quote' as const),
        amount: null,
        currency: 'BDT' as const,
      };
    };

    res.status(200).json({
      success: true,
      data: {
        items: listRows.map((row) => ({
          id: String(row.id),
          sku: row.sku,
          slug: row.slug,
          categorySlug: row.category_slug,
          categoryNameEn: row.category_name_en,
          categoryNameBn: row.category_name_bn,
          subcategorySlug: row.subcategory_slug,
          subcategoryNameEn: row.subcategory_name_en,
          subcategoryNameBn: row.subcategory_name_bn,
          productType: row.product_type,
          name: row.name ?? row.slug,
          shortDescription: row.short_description ?? '',
          pricingMode: row.pricing_mode,
          startingPrice: resolveStartingPrice(row),
          minimumQuantity: Number(row.minimum_quantity),
          maximumQuantity: row.maximum_quantity !== null ? Number(row.maximum_quantity) : null,
          quantityIncrement: Number(row.quantity_increment ?? 1),
          allowCustomQuantity: Boolean(row.allow_custom_quantity),
          supportsSingleSide: Boolean(row.supports_single_side),
          supportsDoubleSide: Boolean(row.supports_double_side),
          requiresArtwork: Boolean(row.requires_artwork),
          designServiceAvailable: Boolean(row.design_service_available),
          isUrgentEligible: Boolean(row.is_urgent_eligible),
          estimatedDeliveryTextEn: row.estimated_delivery_text_en,
          estimatedDeliveryTextBn: row.estimated_delivery_text_bn,
          isFeatured: Boolean(row.is_featured),
          primaryImagePath: row.primary_image_path,
          primaryThumbnailPath: row.primary_thumbnail_path,
          primaryImageAlt: row.primary_image_alt,
        })),
        pagination: { page, limit, total, totalPages },
        catalogReady: true,
        databaseStatus: readiness.status,
      },
    });
  } catch (error) {
    next(error);
  }
});

publicRouter.get('/products/:slug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const slugCheck = slugParamSchema.safeParse(req.params.slug);
    if (!slugCheck.success) {
      throw new AppError('Invalid product slug.', 400, 'VALIDATION_ERROR');
    }
    const slug = slugCheck.data;

    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);

    if (readiness.status !== 'ready') {
      res.status(200).json({
        success: true,
        data: { product: null, relatedProducts: [], catalogReady: false, databaseStatus: readiness.status },
      });
      return;
    }

    const rows = await queryRows<ProductDetailRow[]>(
      `SELECT
         p.id, p.sku, p.slug, p.category_id,
         c.slug AS category_slug, c.name_en AS category_name_en, c.name_bn AS category_name_bn,
         sub_c.slug AS subcategory_slug, sub_c.name_en AS subcategory_name_en, sub_c.name_bn AS subcategory_name_bn,
         p.product_type, p.tags_json, p.pricing_mode, p.minimum_quantity, p.maximum_quantity,
         p.quantity_increment, p.allow_custom_quantity, p.supports_single_side, p.supports_double_side,
         p.requires_artwork, p.design_service_available, p.is_urgent_eligible,
         p.estimated_production_hours, p.estimated_delivery_text_en, p.estimated_delivery_text_bn,
         p.material_spec_notes, p.artwork_spec_notes, p.is_featured,
         p.seo_title, p.seo_description, p.seo_keywords, p.canonical_url, p.social_image_path,
         pt_en.name AS name_en, pt_en.short_description AS short_description_en,
         pt_en.description AS description_en, pt_en.printing_guidelines AS printing_guidelines_en,
         pt_bn.name AS name_bn, pt_bn.short_description AS short_description_bn,
         pt_bn.description AS description_bn, pt_bn.printing_guidelines AS printing_guidelines_bn
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sub_c ON sub_c.id = p.subcategory_id
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
       WHERE p.slug = ?
         AND p.status = 'active'
         AND p.deleted_at IS NULL
         AND c.is_active = 1
         AND c.deleted_at IS NULL
       LIMIT 1`,
      [slug],
    );

    const product = rows[0];
    if (!product) {
      throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    }

    const [imageRows, configData, specRows, variantRows, relatedRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT id, image_path, thumbnail_path, alt_text_en, alt_text_bn, width_px, height_px, is_primary, sort_order
         FROM product_images
         WHERE product_id = ?
         ORDER BY is_primary DESC, sort_order ASC, id ASC`,
        [product.id],
      ),
      fetchPublicProductConfiguration(product.id),
      queryRows<RowDataPacket[]>(
        `SELECT spec_group, spec_key, spec_label_en, spec_label_bn, spec_value_en, spec_value_bn
         FROM product_specifications
         WHERE product_id = ? AND is_customer_visible = 1
         ORDER BY sort_order ASC, id ASC`,
        [product.id],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, variant_sku, title_en, title_bn, attributes_json, image_id, minimum_quantity
         FROM product_variants
         WHERE product_id = ? AND status = 'active' AND is_active = 1
         ORDER BY id ASC`,
        [product.id],
      ),
      queryRows<ProductListRow[]>(
        `SELECT
           p.id, p.sku, p.slug, c.slug AS category_slug,
           c.name_en AS category_name_en, c.name_bn AS category_name_bn,
           NULL AS subcategory_slug, NULL AS subcategory_name_en, NULL AS subcategory_name_bn,
           p.product_type, COALESCE(pt_en.name, p.slug) AS name,
           pt_en.short_description, p.pricing_mode, p.minimum_quantity, p.maximum_quantity,
           p.quantity_increment, p.allow_custom_quantity, p.supports_single_side, p.supports_double_side,
           p.requires_artwork, p.design_service_available, p.is_urgent_eligible,
           p.estimated_delivery_text_en, p.estimated_delivery_text_bn, p.is_featured,
           (
             SELECT pi.image_path FROM product_images pi
             WHERE pi.product_id = p.id
             ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
           ) AS primary_image_path,
           (
             SELECT COALESCE(pi.thumbnail_path, pi.image_path) FROM product_images pi
             WHERE pi.product_id = p.id
             ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
           ) AS primary_thumbnail_path,
           pt_en.name AS primary_image_alt
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
         WHERE p.category_id = ?
           AND p.id <> ?
           AND p.status = 'active'
           AND p.deleted_at IS NULL
         ORDER BY p.is_featured DESC, p.display_order ASC, p.id DESC
         LIMIT 4`,
        [product.category_id, product.id],
      ),
    ]);

    res.status(200).json({
      success: true,
      data: {
        product: {
          id: String(product.id),
          sku: product.sku,
          slug: product.slug,
          categorySlug: product.category_slug,
          categoryNameEn: product.category_name_en,
          categoryNameBn: product.category_name_bn,
          subcategorySlug: product.subcategory_slug,
          subcategoryNameEn: product.subcategory_name_en,
          subcategoryNameBn: product.subcategory_name_bn,
          productType: product.product_type,
          tags: parseJsonValue<string[]>(product.tags_json, []),
          pricingMode: product.pricing_mode,
          minimumQuantity: Number(product.minimum_quantity),
          maximumQuantity: product.maximum_quantity !== null ? Number(product.maximum_quantity) : null,
          quantityIncrement: Number(product.quantity_increment ?? 1),
          allowCustomQuantity: Boolean(product.allow_custom_quantity),
          supportsSingleSide: Boolean(product.supports_single_side),
          supportsDoubleSide: Boolean(product.supports_double_side),
          requiresArtwork: Boolean(product.requires_artwork),
          designServiceAvailable: Boolean(product.design_service_available),
          isUrgentEligible: Boolean(product.is_urgent_eligible),
          estimatedProductionHours:
            product.estimated_production_hours !== null ? Number(product.estimated_production_hours) : null,
          estimatedDeliveryTextEn: product.estimated_delivery_text_en,
          estimatedDeliveryTextBn: product.estimated_delivery_text_bn,
          materialSpecNotes: product.material_spec_notes,
          artworkSpecNotes: product.artwork_spec_notes,
          isFeatured: Boolean(product.is_featured),
          seoTitle: product.seo_title,
          seoDescription: product.seo_description,
          seoKeywords: product.seo_keywords,
          canonicalUrl: product.canonical_url,
          socialImagePath: product.social_image_path,
          nameEn: product.name_en ?? product.slug,
          shortDescriptionEn: product.short_description_en ?? '',
          descriptionEn: product.description_en ?? '',
          printingGuidelinesEn: product.printing_guidelines_en ?? '',
          nameBn: product.name_bn ?? product.name_en ?? product.slug,
          shortDescriptionBn: product.short_description_bn ?? product.short_description_en ?? '',
          descriptionBn: product.description_bn ?? product.description_en ?? '',
          printingGuidelinesBn: product.printing_guidelines_bn ?? product.printing_guidelines_en ?? '',
          images: imageRows.map((img) => ({
            id: String(img.id),
            imagePath: String(img.image_path),
            thumbnailPath: img.thumbnail_path ? String(img.thumbnail_path) : String(img.image_path),
            altTextEn: String(img.alt_text_en ?? product.name_en ?? product.slug),
            altTextBn: String(img.alt_text_bn ?? img.alt_text_en ?? product.name_bn ?? product.slug),
            widthPx: img.width_px ? Number(img.width_px) : null,
            heightPx: img.height_px ? Number(img.height_px) : null,
            isPrimary: Boolean(img.is_primary),
          })),
          options: configData.options.map((o) => ({
            id: String(o.id),
            code: o.optionCode,
            nameEn: o.nameEn,
            nameBn: o.nameBn,
            inputType: o.inputType,
            isRequired: o.isRequired,
            defaultValue: o.defaultValue,
            minValue: o.minValue,
            maxValue: o.maxValue,
            helpTextEn: o.helpTextEn,
            helpTextBn: o.helpTextBn,
            values: o.values.map((v) => ({
              id: String(v.id),
              code: v.valueCode,
              labelEn: v.labelEn,
              labelBn: v.labelBn,
              isDefault: v.isDefault,
            })),
          })),
          optionRules: configData.optionRules,
          quantityPresets: configData.quantityPresets,
          specifications: specRows.map((spec) => ({
            group: String(spec.spec_group || 'general'),
            key: String(spec.spec_key),
            labelEn: String(spec.spec_label_en),
            labelBn: String(spec.spec_label_bn),
            valueEn: String(spec.spec_value_en),
            valueBn: String(spec.spec_value_bn),
          })),
          variants: variantRows.map((v) => ({
            id: String(v.id),
            variantSku: String(v.variant_sku),
            titleEn: String(v.title_en),
            titleBn: String(v.title_bn),
            attributes: parseJsonValue<Record<string, string>>(v.attributes_json, {}),
            imageId: v.image_id ? String(v.image_id) : null,
            minimumQuantity: v.minimum_quantity ? Number(v.minimum_quantity) : null,
          })),
        },
        relatedProducts: relatedRows.map((row) => ({
          id: String(row.id),
          sku: row.sku,
          slug: row.slug,
          categorySlug: row.category_slug,
          categoryNameEn: row.category_name_en,
          categoryNameBn: row.category_name_bn,
          subcategorySlug: null,
          subcategoryNameEn: null,
          subcategoryNameBn: null,
          productType: row.product_type,
          name: row.name ?? row.slug,
          shortDescription: row.short_description ?? '',
          pricingMode: row.pricing_mode,
          minimumQuantity: Number(row.minimum_quantity),
          maximumQuantity: row.maximum_quantity !== null ? Number(row.maximum_quantity) : null,
          quantityIncrement: Number(row.quantity_increment ?? 1),
          allowCustomQuantity: Boolean(row.allow_custom_quantity),
          supportsSingleSide: Boolean(row.supports_single_side),
          supportsDoubleSide: Boolean(row.supports_double_side),
          requiresArtwork: Boolean(row.requires_artwork),
          designServiceAvailable: Boolean(row.design_service_available),
          isUrgentEligible: Boolean(row.is_urgent_eligible),
          estimatedDeliveryTextEn: row.estimated_delivery_text_en,
          estimatedDeliveryTextBn: row.estimated_delivery_text_bn,
          isFeatured: Boolean(row.is_featured),
          primaryImagePath: row.primary_image_path,
          primaryThumbnailPath: row.primary_thumbnail_path,
          primaryImageAlt: row.primary_image_alt,
        })),
        catalogReady: true,
        databaseStatus: readiness.status,
      },
    });
  } catch (error) {
    next(error);
  }
});

publicRouter.post(
  '/products/:slug/validate-configuration',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const slugCheck = slugParamSchema.safeParse(req.params.slug);
      if (!slugCheck.success) {
        throw new AppError('Invalid product slug.', 400, 'VALIDATION_ERROR');
      }
      const bodyParsed = validateConfigurationBodySchema.safeParse(req.body);
      if (!bodyParsed.success) {
        throw new AppError(
          bodyParsed.error.issues.map((i) => i.message).join('; ') || 'Invalid configuration payload.',
          400,
          'VALIDATION_ERROR',
        );
      }

      const rows = await queryRows<RowDataPacket[]>(
        `SELECT p.id, p.minimum_quantity, p.maximum_quantity, p.quantity_increment, p.allow_custom_quantity
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.slug = ? AND p.status = 'active' AND p.deleted_at IS NULL
           AND c.is_active = 1 AND c.deleted_at IS NULL
         LIMIT 1`,
        [slugCheck.data],
      );
      const product = rows[0];
      if (!product) {
        throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      }

      const configData = await fetchPublicProductConfiguration(product.id);
      const validation = validateProductConfiguration(
        {
          minimumQuantity: Number(product.minimum_quantity),
          maximumQuantity:
            product.maximum_quantity !== null ? Number(product.maximum_quantity) : null,
          quantityIncrement: Number(product.quantity_increment ?? 1),
          allowCustomQuantity: Boolean(product.allow_custom_quantity),
          quantityPresets: configData.quantityPresets,
          options: configData.options,
          optionRules: configData.optionRules,
        },
        bodyParsed.data,
      );

      res.status(validation.valid ? 200 : 422).json({
        success: validation.valid,
        data: validation,
      });
    } catch (error) {
      next(error);
    }
  },
);

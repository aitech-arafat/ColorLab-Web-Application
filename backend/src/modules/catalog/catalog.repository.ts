import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
  executeWithConnection,
  queryRows,
  queryWithConnection,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { redactSensitiveData } from '../../utils/password.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { computeVariantCombinationHash, evaluatePublishReadiness } from './catalog.rules.js';
import type {
  AdminProductDetail,
  AdminProductSummary,
  CatalogReferencesPayload,
  OptionInputType,
  PricingMode,
  ProductImageDetail,
  ProductMaterialLinkDetail,
  ProductOptionDetail,
  ProductOptionRuleDetail,
  ProductOptionValueDetail,
  ProductQuantityPresetDetail,
  ProductSpecDetail,
  ProductStatus,
  ProductType,
  ProductVariantDetail,
  RuleAction,
  RuleOperator,
  SpecGroup,
} from './catalog.types.js';

interface CountRow extends RowDataPacket {
  total: number | string;
}

interface ProductSummaryRow extends RowDataPacket {
  id: number | string;
  sku: string;
  slug: string;
  category_id: number | string;
  category_slug: string;
  category_name_en: string;
  category_name_bn: string;
  subcategory_id: number | string | null;
  subcategory_name_en: string | null;
  subcategory_name_bn: string | null;
  product_type: ProductType;
  pricing_mode: PricingMode;
  base_price: string | number | null;
  status: ProductStatus;
  is_featured: number;
  display_order: number;
  minimum_quantity: number;
  maximum_quantity: number | null;
  quantity_increment: number;
  requires_artwork: number;
  is_urgent_eligible: number;
  name_en: string | null;
  name_bn: string | null;
  short_description_en: string | null;
  short_description_bn: string | null;
  primary_image_path: string | null;
  thumbnail_path: string | null;
  option_count: number | string;
  variant_count: number | string;
  version: number;
  published_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
  deleted_at: string | Date | null;
}

interface ProductDetailRow extends RowDataPacket {
  id: number | string;
  category_id: number | string;
  category_slug: string;
  category_name_en: string;
  category_name_bn: string;
  category_is_active: number;
  subcategory_id: number | string | null;
  subcategory_slug: string | null;
  subcategory_name_en: string | null;
  subcategory_name_bn: string | null;
  sku: string;
  slug: string;
  product_type: ProductType;
  tags_json: unknown;
  pricing_mode: PricingMode;
  base_price: string | number | null;
  tax_rate_id: number | string | null;
  is_discount_eligible: number;
  minimum_quantity: number;
  maximum_quantity: number | null;
  quantity_increment: number;
  unit_id: number | string | null;
  allow_custom_quantity: number;
  supports_single_side: number;
  supports_double_side: number;
  requires_artwork: number;
  design_service_available: number;
  is_urgent_eligible: number;
  estimated_production_hours: number | null;
  estimated_delivery_text_en: string | null;
  estimated_delivery_text_bn: string | null;
  default_machine_id: number | string | null;
  production_workflow_code: string | null;
  material_spec_notes: string | null;
  artwork_spec_notes: string | null;
  production_notes: string | null;
  internal_admin_notes: string | null;
  is_featured: number;
  display_order: number;
  status: ProductStatus;
  seo_title: string | null;
  seo_description: string | null;
  seo_keywords: string | null;
  canonical_url: string | null;
  social_image_path: string | null;
  is_search_visible: number;
  version: number;
  published_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
  deleted_at: string | Date | null;
  name_en: string | null;
  short_description_en: string | null;
  description_en: string | null;
  printing_guidelines_en: string | null;
  name_bn: string | null;
  short_description_bn: string | null;
  description_bn: string | null;
  printing_guidelines_bn: string | null;
}

function toIso(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  return new Date(val).toISOString();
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

export class CatalogRepository {
  private async writeAuditLog(
    conn: PoolConnection,
    actor: AuthContextData,
    actionType: string,
    entityType: string,
    entityId: number | string,
    summary: string,
    oldValues: unknown,
    newValues: unknown,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await executeWithConnection(
      conn,
      `INSERT INTO system_audit_logs (
        actor_user_id, module_key, action_type, entity_type, entity_id,
        summary, old_values_json, new_values_json, ip_address, user_agent
      ) VALUES (?, 'product_management', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actor.user.id,
        actionType,
        entityType,
        String(entityId),
        summary,
        oldValues ? JSON.stringify(redactSensitiveData(oldValues)) : null,
        newValues ? JSON.stringify(redactSensitiveData(newValues)) : null,
        meta.ipAddress,
        meta.userAgent.slice(0, 500),
      ],
    );
  }

  async getCatalogReferences(): Promise<CatalogReferencesPayload> {
    const [paperRows, finishRows, specRows, unitRows, machineRows, taxRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        'SELECT id, code, name_en, name_bn FROM paper_types WHERE is_active = 1 ORDER BY id ASC',
      ),
      queryRows<RowDataPacket[]>(
        'SELECT id, code, category, name_en, name_bn FROM finishing_options WHERE is_active = 1 ORDER BY id ASC',
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, spec_key, spec_group, label_en, label_bn, placeholder_en, placeholder_bn, unit_id
         FROM product_specification_templates WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`,
      ),
      queryRows<RowDataPacket[]>(
        'SELECT id, unit_code, name_en, name_bn, symbol FROM measurement_units WHERE is_active = 1 ORDER BY id ASC',
      ),
      queryRows<RowDataPacket[]>(
        'SELECT id, machine_code, name, machine_type FROM printing_machines WHERE is_active = 1 ORDER BY id ASC',
      ),
      queryRows<RowDataPacket[]>(
        'SELECT id, code, name_en, rate_percent FROM tax_rates WHERE is_active = 1 ORDER BY id ASC',
      ),
    ]);

    return {
      paperTypes: paperRows.map((r) => ({
        id: Number(r.id),
        code: String(r.code),
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
      })),
      finishingOptions: finishRows.map((r) => ({
        id: Number(r.id),
        code: String(r.code),
        category: String(r.category),
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
      })),
      specificationTemplates: specRows.map((r) => ({
        id: Number(r.id),
        specKey: String(r.spec_key),
        specGroup: r.spec_group as SpecGroup,
        labelEn: String(r.label_en),
        labelBn: String(r.label_bn),
        placeholderEn: r.placeholder_en ? String(r.placeholder_en) : null,
        placeholderBn: r.placeholder_bn ? String(r.placeholder_bn) : null,
        unitId: r.unit_id ? Number(r.unit_id) : null,
      })),
      measurementUnits: unitRows.map((r) => ({
        id: Number(r.id),
        code: String(r.unit_code),
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        symbol: String(r.symbol),
      })),
      printingMachines: machineRows.map((r) => ({
        id: Number(r.id),
        code: String(r.machine_code),
        name: String(r.name),
        machineType: String(r.machine_type),
      })),
      taxRates: taxRows.map((r) => ({
        id: Number(r.id),
        code: String(r.code),
        name: String(r.name_en),
        ratePercent: String(r.rate_percent),
      })),
    };
  }

  async listProducts(params: {
    q: string;
    categoryId?: number;
    subcategoryId?: number;
    status: 'all' | 'draft' | 'active' | 'inactive' | 'archived';
    productType: string;
    featured: string;
    sort: string;
    page: number;
    limit: number;
  }): Promise<{
    items: AdminProductSummary[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const conditions: string[] = [];
    const args: (string | number)[] = [];

    if (params.status === 'all') {
      conditions.push("(p.status <> 'archived' AND p.deleted_at IS NULL)");
    } else if (params.status === 'archived') {
      conditions.push("(p.status = 'archived' OR p.deleted_at IS NOT NULL)");
    } else {
      conditions.push('p.status = ? AND p.deleted_at IS NULL');
      args.push(params.status);
    }

    if (params.categoryId) {
      conditions.push('(p.category_id = ? OR p.subcategory_id = ?)');
      args.push(params.categoryId, params.categoryId);
    }

    if (params.subcategoryId) {
      conditions.push('p.subcategory_id = ?');
      args.push(params.subcategoryId);
    }

    if (params.productType && params.productType !== 'all') {
      conditions.push('p.product_type = ?');
      args.push(params.productType);
    }

    if (params.featured === 'true') {
      conditions.push('p.is_featured = 1');
    } else if (params.featured === 'false') {
      conditions.push('p.is_featured = 0');
    }

    if (params.q.trim()) {
      const pattern = `%${params.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      conditions.push(
        '(pt_en.name LIKE ? OR pt_bn.name LIKE ? OR p.sku LIKE ? OR p.slug LIKE ? OR c.name_en LIKE ? OR c.name_bn LIKE ?)',
      );
      args.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderSql =
      params.sort === 'name_asc'
        ? 'COALESCE(pt_en.name, p.slug) ASC, p.id DESC'
        : params.sort === 'name_desc'
          ? 'COALESCE(pt_en.name, p.slug) DESC, p.id DESC'
          : params.sort === 'sku_asc'
            ? 'p.sku ASC, p.id DESC'
            : params.sort === 'display_order'
              ? 'p.display_order ASC, p.updated_at DESC'
              : params.sort === 'created_desc'
                ? 'p.created_at DESC, p.id DESC'
                : 'p.updated_at DESC, p.id DESC';

    const countRows = await queryRows<CountRow[]>(
      `SELECT COUNT(DISTINCT p.id) AS total
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
       ${whereSql}`,
      args,
    );

    const total = Number(countRows[0]?.total ?? 0);
    const totalPages = total === 0 ? 0 : Math.ceil(total / params.limit);
    const offset = (params.page - 1) * params.limit;

    const rows = await queryRows<ProductSummaryRow[]>(
      `SELECT
         p.id, p.sku, p.slug, p.category_id,
         c.slug AS category_slug, c.name_en AS category_name_en, c.name_bn AS category_name_bn,
         p.subcategory_id, sub_c.name_en AS subcategory_name_en, sub_c.name_bn AS subcategory_name_bn,
         p.product_type, p.pricing_mode, p.base_price, p.status, p.is_featured, p.display_order,
         p.minimum_quantity, p.maximum_quantity, p.quantity_increment,
         p.requires_artwork, p.is_urgent_eligible, p.version, p.published_at,
         p.created_at, p.updated_at, p.deleted_at,
         pt_en.name AS name_en, pt_en.short_description AS short_description_en,
         pt_bn.name AS name_bn, pt_bn.short_description AS short_description_bn,
         (
           SELECT pi.image_path FROM product_images pi
           WHERE pi.product_id = p.id
           ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
         ) AS primary_image_path,
         (
           SELECT pi.thumbnail_path FROM product_images pi
           WHERE pi.product_id = p.id
           ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
         ) AS thumbnail_path,
         (SELECT COUNT(*) FROM product_options po WHERE po.product_id = p.id AND po.is_active = 1) AS option_count,
         (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id = p.id AND pv.status <> 'archived') AS variant_count
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sub_c ON sub_c.id = p.subcategory_id
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...args, params.limit, offset],
    );

    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        sku: row.sku,
        slug: row.slug,
        categoryId: Number(row.category_id),
        categorySlug: row.category_slug,
        categoryNameEn: row.category_name_en,
        categoryNameBn: row.category_name_bn,
        subcategoryId: row.subcategory_id ? Number(row.subcategory_id) : null,
        subcategoryNameEn: row.subcategory_name_en ?? null,
        subcategoryNameBn: row.subcategory_name_bn ?? null,
        productType: row.product_type,
        pricingMode: row.pricing_mode,
        basePrice: row.base_price !== null && row.base_price !== undefined ? String(row.base_price) : null,
        status: row.status,
        isFeatured: Boolean(row.is_featured),
        displayOrder: Number(row.display_order ?? 0),
        minimumQuantity: Number(row.minimum_quantity),
        maximumQuantity: row.maximum_quantity !== null ? Number(row.maximum_quantity) : null,
        quantityIncrement: Number(row.quantity_increment ?? 1),
        requiresArtwork: Boolean(row.requires_artwork),
        isUrgentEligible: Boolean(row.is_urgent_eligible),
        nameEn: row.name_en ?? row.slug,
        nameBn: row.name_bn ?? row.name_en ?? row.slug,
        shortDescriptionEn: row.short_description_en ?? '',
        shortDescriptionBn: row.short_description_bn ?? '',
        primaryImagePath: row.primary_image_path ?? null,
        thumbnailPath: row.thumbnail_path ?? row.primary_image_path ?? null,
        optionCount: Number(row.option_count ?? 0),
        variantCount: Number(row.variant_count ?? 0),
        version: Number(row.version ?? 1),
        publishedAt: toIso(row.published_at),
        createdAt: toIso(row.created_at) ?? '',
        updatedAt: toIso(row.updated_at) ?? '',
        deletedAt: toIso(row.deleted_at),
      })),
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages,
      },
    };
  }

  async getProductById(productId: number, conn?: PoolConnection): Promise<AdminProductDetail | null> {
    const query = conn
      ? <T extends RowDataPacket[]>(sql: string, args?: SqlParam[]) => queryWithConnection<T>(conn, sql, args)
      : <T extends RowDataPacket[]>(sql: string, args?: SqlParam[]) => queryRows<T>(sql, args);

    const rows = await query<ProductDetailRow[]>(
      `SELECT
         p.*,
         c.slug AS category_slug, c.name_en AS category_name_en, c.name_bn AS category_name_bn,
         (c.is_active = 1 AND c.deleted_at IS NULL) AS category_is_active,
         sub_c.slug AS subcategory_slug, sub_c.name_en AS subcategory_name_en, sub_c.name_bn AS subcategory_name_bn,
         pt_en.name AS name_en, pt_en.short_description AS short_description_en,
         pt_en.description AS description_en, pt_en.printing_guidelines AS printing_guidelines_en,
         pt_bn.name AS name_bn, pt_bn.short_description AS short_description_bn,
         pt_bn.description AS description_bn, pt_bn.printing_guidelines AS printing_guidelines_bn
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories sub_c ON sub_c.id = p.subcategory_id
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
       WHERE p.id = ?
       LIMIT 1`,
      [productId],
    );

    const p = rows[0];
    if (!p) return null;

    const [imageRows, specRows, optionRows, ruleRows, materialRows, presetRows, variantRows] =
      await Promise.all([
        query<RowDataPacket[]>(
          `SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC`,
          [productId],
        ),
        query<RowDataPacket[]>(
          `SELECT * FROM product_specifications WHERE product_id = ? ORDER BY sort_order ASC, id ASC`,
          [productId],
        ),
        query<RowDataPacket[]>(
          `SELECT
             po.*,
             ov.id AS value_id, ov.value_code, ov.label_en, ov.label_bn,
             ov.is_default AS val_is_default, ov.is_active AS val_is_active,
             ov.sort_order AS val_sort_order, ov.pricing_factor_code,
             ov.paper_type_id, ov.finishing_option_id, ov.metadata_json
           FROM product_options po
           LEFT JOIN option_values ov ON ov.product_option_id = po.id
           WHERE po.product_id = ?
           ORDER BY po.sort_order ASC, po.id ASC, ov.sort_order ASC, ov.id ASC`,
          [productId],
        ),
        query<RowDataPacket[]>(
          `SELECT * FROM product_option_rules WHERE product_id = ? ORDER BY sort_order ASC, id ASC`,
          [productId],
        ),
        query<RowDataPacket[]>(
          `SELECT * FROM product_material_links WHERE product_id = ? ORDER BY is_default DESC, id ASC`,
          [productId],
        ),
        query<RowDataPacket[]>(
          `SELECT * FROM product_quantity_presets WHERE product_id = ? ORDER BY sort_order ASC, quantity_value ASC`,
          [productId],
        ),
        query<RowDataPacket[]>(
          `SELECT * FROM product_variants WHERE product_id = ? ORDER BY id ASC`,
          [productId],
        ),
      ]);

    const optionsMap = new Map<number, ProductOptionDetail>();
    for (const r of optionRows) {
      const optId = Number(r.id);
      let opt = optionsMap.get(optId);
      if (!opt) {
        opt = {
          id: optId,
          optionCode: String(r.option_code),
          nameEn: String(r.name_en),
          nameBn: String(r.name_bn),
          inputType: r.input_type as OptionInputType,
          isRequired: Boolean(r.is_required),
          isActive: Boolean(r.is_active ?? 1),
          isCustomerVisible: Boolean(r.is_customer_visible ?? 1),
          isInternalOnly: Boolean(r.is_internal_only ?? 0),
          defaultValue: r.default_value ? String(r.default_value) : null,
          minValue: r.min_value !== null && r.min_value !== undefined ? Number(r.min_value) : null,
          maxValue: r.max_value !== null && r.max_value !== undefined ? Number(r.max_value) : null,
          helpTextEn: r.help_text_en ? String(r.help_text_en) : null,
          helpTextBn: r.help_text_bn ? String(r.help_text_bn) : null,
          validationRules: parseJsonValue<Record<string, unknown> | null>(r.validation_rules_json, null),
          sortOrder: Number(r.sort_order ?? 0),
          values: [],
        };
        optionsMap.set(optId, opt);
      }

      if (r.value_id) {
        const val: ProductOptionValueDetail = {
          id: Number(r.value_id),
          valueCode: String(r.value_code),
          labelEn: String(r.label_en),
          labelBn: String(r.label_bn),
          isDefault: Boolean(r.val_is_default),
          isActive: Boolean(r.val_is_active ?? 1),
          sortOrder: Number(r.val_sort_order ?? 0),
          pricingFactorCode: r.pricing_factor_code ? String(r.pricing_factor_code) : null,
          paperTypeId: r.paper_type_id ? Number(r.paper_type_id) : null,
          finishingOptionId: r.finishing_option_id ? Number(r.finishing_option_id) : null,
          metadata: parseJsonValue<Record<string, unknown> | null>(r.metadata_json, null),
        };
        opt.values.push(val);
      }
    }

    const images: ProductImageDetail[] = imageRows.map((img) => ({
      id: Number(img.id),
      productId,
      imagePath: String(img.image_path),
      thumbnailPath: img.thumbnail_path ? String(img.thumbnail_path) : null,
      altTextEn: img.alt_text_en ? String(img.alt_text_en) : null,
      altTextBn: img.alt_text_bn ? String(img.alt_text_bn) : null,
      mimeType: img.mime_type ? String(img.mime_type) : null,
      fileSizeBytes: img.file_size_bytes ? Number(img.file_size_bytes) : null,
      widthPx: img.width_px ? Number(img.width_px) : null,
      heightPx: img.height_px ? Number(img.height_px) : null,
      isPrimary: Boolean(img.is_primary),
      sortOrder: Number(img.sort_order ?? 0),
      createdAt: toIso(img.created_at) ?? '',
    }));

    const specifications: ProductSpecDetail[] = specRows.map((s) => ({
      id: Number(s.id),
      specGroup: (s.spec_group || 'general') as SpecGroup,
      specKey: String(s.spec_key),
      specLabelEn: String(s.spec_label_en),
      specLabelBn: String(s.spec_label_bn),
      specValueEn: String(s.spec_value_en),
      specValueBn: String(s.spec_value_bn),
      unitId: s.unit_id ? Number(s.unit_id) : null,
      isCustomerVisible: Boolean(s.is_customer_visible ?? 1),
      sortOrder: Number(s.sort_order ?? 0),
    }));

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

    const materialLinks: ProductMaterialLinkDetail[] = materialRows.map((m) => ({
      id: Number(m.id),
      paperTypeId: m.paper_type_id ? Number(m.paper_type_id) : null,
      finishingOptionId: m.finishing_option_id ? Number(m.finishing_option_id) : null,
      machineId: m.machine_id ? Number(m.machine_id) : null,
      supportedGsm: parseJsonValue<number[] | null>(m.supported_gsm_json, null),
      isDefault: Boolean(m.is_default),
      notes: m.notes ? String(m.notes) : null,
    }));

    const quantityPresets: ProductQuantityPresetDetail[] = presetRows.map((q) => ({
      id: Number(q.id),
      quantityValue: Number(q.quantity_value),
      labelEn: q.label_en ? String(q.label_en) : null,
      labelBn: q.label_bn ? String(q.label_bn) : null,
      isDefault: Boolean(q.is_default),
      sortOrder: Number(q.sort_order ?? 0),
      isActive: Boolean(q.is_active),
    }));

    const variants: ProductVariantDetail[] = variantRows.map((v) => ({
      id: Number(v.id),
      productId,
      variantSku: String(v.variant_sku),
      titleEn: String(v.title_en),
      titleBn: String(v.title_bn),
      attributes: parseJsonValue<Record<string, string>>(v.attributes_json, {}),
      combinationHash: v.combination_hash
        ? String(v.combination_hash)
        : computeVariantCombinationHash(parseJsonValue<Record<string, string>>(v.attributes_json, {})),
      imageId: v.image_id ? Number(v.image_id) : null,
      minimumQuantity: v.minimum_quantity ? Number(v.minimum_quantity) : null,
      config: parseJsonValue<Record<string, unknown> | null>(v.config_json, null),
      pricingReferenceCode: v.pricing_reference_code ? String(v.pricing_reference_code) : null,
      inventoryItemId: v.inventory_item_id ? Number(v.inventory_item_id) : null,
      isActive: Boolean(v.is_active),
      status: (v.status || (v.is_active ? 'active' : 'inactive')) as 'active' | 'inactive' | 'archived',
      createdAt: toIso(v.created_at) ?? '',
      updatedAt: toIso(v.updated_at) ?? '',
    }));

    return {
      id: Number(p.id),
      categoryId: Number(p.category_id),
      categorySlug: p.category_slug,
      categoryNameEn: p.category_name_en,
      categoryNameBn: p.category_name_bn,
      categoryIsActive: Boolean(p.category_is_active),
      subcategoryId: p.subcategory_id ? Number(p.subcategory_id) : null,
      subcategorySlug: p.subcategory_slug ?? null,
      subcategoryNameEn: p.subcategory_name_en ?? null,
      subcategoryNameBn: p.subcategory_name_bn ?? null,
      sku: p.sku,
      slug: p.slug,
      productType: p.product_type,
      tags: parseJsonValue<string[]>(p.tags_json, []),
      pricingMode: p.pricing_mode,
      basePrice: p.base_price !== null && p.base_price !== undefined ? String(p.base_price) : null,
      taxRateId: p.tax_rate_id ? Number(p.tax_rate_id) : null,
      isDiscountEligible: Boolean(p.is_discount_eligible),
      minimumQuantity: Number(p.minimum_quantity),
      maximumQuantity: p.maximum_quantity !== null ? Number(p.maximum_quantity) : null,
      quantityIncrement: Number(p.quantity_increment ?? 1),
      unitId: p.unit_id ? Number(p.unit_id) : null,
      allowCustomQuantity: Boolean(p.allow_custom_quantity),
      supportsSingleSide: Boolean(p.supports_single_side),
      supportsDoubleSide: Boolean(p.supports_double_side),
      requiresArtwork: Boolean(p.requires_artwork),
      designServiceAvailable: Boolean(p.design_service_available),
      isUrgentEligible: Boolean(p.is_urgent_eligible),
      estimatedProductionHours:
        p.estimated_production_hours !== null ? Number(p.estimated_production_hours) : null,
      estimatedDeliveryTextEn: p.estimated_delivery_text_en ?? null,
      estimatedDeliveryTextBn: p.estimated_delivery_text_bn ?? null,
      defaultMachineId: p.default_machine_id ? Number(p.default_machine_id) : null,
      productionWorkflowCode: p.production_workflow_code ?? null,
      materialSpecNotes: p.material_spec_notes ?? null,
      artworkSpecNotes: p.artwork_spec_notes ?? null,
      productionNotes: p.production_notes ?? null,
      internalAdminNotes: p.internal_admin_notes ?? null,
      isFeatured: Boolean(p.is_featured),
      displayOrder: Number(p.display_order ?? 0),
      status: p.status,
      seoTitle: p.seo_title ?? null,
      seoDescription: p.seo_description ?? null,
      seoKeywords: p.seo_keywords ?? null,
      canonicalUrl: p.canonical_url ?? null,
      socialImagePath: p.social_image_path ?? null,
      isSearchVisible: Boolean(p.is_search_visible),
      version: Number(p.version ?? 1),
      publishedAt: toIso(p.published_at),
      createdAt: toIso(p.created_at) ?? '',
      updatedAt: toIso(p.updated_at) ?? '',
      deletedAt: toIso(p.deleted_at),
      nameEn: p.name_en ?? p.slug,
      shortDescriptionEn: p.short_description_en ?? '',
      descriptionEn: p.description_en ?? '',
      printingGuidelinesEn: p.printing_guidelines_en ?? '',
      nameBn: p.name_bn ?? p.name_en ?? p.slug,
      shortDescriptionBn: p.short_description_bn ?? '',
      descriptionBn: p.description_bn ?? '',
      printingGuidelinesBn: p.printing_guidelines_bn ?? '',
      images,
      specifications,
      options: Array.from(optionsMap.values()),
      optionRules,
      materialLinks,
      quantityPresets,
      variants,
    };
  }

  private async validateCategorySelection(
    conn: PoolConnection,
    categoryId: number,
    subcategoryId: number | null,
  ): Promise<void> {
    const catRows = await queryWithConnection<RowDataPacket[]>(
      conn,
      'SELECT id, deleted_at FROM categories WHERE id = ? LIMIT 1',
      [categoryId],
    );
    if (catRows.length === 0 || catRows[0].deleted_at) {
      throw new AppError('Selected parent category does not exist or is archived.', 400, 'INVALID_CATEGORY');
    }

    if (subcategoryId !== null) {
      if (subcategoryId === categoryId) {
        throw new AppError('Subcategory cannot be identical to parent category.', 400, 'INVALID_SUBCATEGORY');
      }
      const subRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, parent_id, deleted_at FROM categories WHERE id = ? LIMIT 1',
        [subcategoryId],
      );
      if (subRows.length === 0 || subRows[0].deleted_at) {
        throw new AppError('Selected subcategory does not exist or is archived.', 400, 'INVALID_SUBCATEGORY');
      }
      if (subRows[0].parent_id && Number(subRows[0].parent_id) !== categoryId) {
        throw new AppError(
          'Selected subcategory does not belong to the chosen parent category.',
          400,
          'SUBCATEGORY_MISMATCH',
        );
      }
    }
  }

  private async syncQuantityPresets(
    conn: PoolConnection,
    productId: number,
    presets: ProductQuantityPresetDetail[],
  ): Promise<void> {
    await executeWithConnection(conn, 'DELETE FROM product_quantity_presets WHERE product_id = ?', [
      productId,
    ]);
    for (let i = 0; i < presets.length; i += 1) {
      const p = presets[i];
      await executeWithConnection(
        conn,
        `INSERT INTO product_quantity_presets (
          product_id, quantity_value, label_en, label_bn, is_default, sort_order, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          productId,
          p.quantityValue,
          p.labelEn,
          p.labelBn,
          p.isDefault ? 1 : 0,
          p.sortOrder ?? i,
          p.isActive ? 1 : 0,
        ],
      );
    }
  }

  private async syncMaterialLinks(
    conn: PoolConnection,
    productId: number,
    links: ProductMaterialLinkDetail[],
  ): Promise<void> {
    await executeWithConnection(conn, 'DELETE FROM product_material_links WHERE product_id = ?', [
      productId,
    ]);
    for (const m of links) {
      await executeWithConnection(
        conn,
        `INSERT INTO product_material_links (
          product_id, paper_type_id, finishing_option_id, machine_id, supported_gsm_json, is_default, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          productId,
          m.paperTypeId,
          m.finishingOptionId,
          m.machineId,
          m.supportedGsm ? JSON.stringify(m.supportedGsm) : null,
          m.isDefault ? 1 : 0,
          m.notes,
        ],
      );
    }
  }

  async createProduct(
    actor: AuthContextData,
    input: {
      categoryId: number;
      subcategoryId: number | null;
      sku: string;
      slug: string;
      productType: ProductType;
      tags: string[];
      pricingMode: PricingMode;
      basePrice: string | null;
      taxRateId: number | null;
      isDiscountEligible: boolean;
      minimumQuantity: number;
      maximumQuantity: number | null;
      quantityIncrement: number;
      unitId: number | null;
      allowCustomQuantity: boolean;
      supportsSingleSide: boolean;
      supportsDoubleSide: boolean;
      requiresArtwork: boolean;
      designServiceAvailable: boolean;
      isUrgentEligible: boolean;
      estimatedProductionHours: number | null;
      estimatedDeliveryTextEn: string | null;
      estimatedDeliveryTextBn: string | null;
      defaultMachineId: number | null;
      productionWorkflowCode: string | null;
      materialSpecNotes: string | null;
      artworkSpecNotes: string | null;
      productionNotes: string | null;
      internalAdminNotes: string | null;
      isFeatured: boolean;
      displayOrder: number;
      status: 'draft' | 'inactive';
      seoTitle: string | null;
      seoDescription: string | null;
      seoKeywords: string | null;
      canonicalUrl: string | null;
      socialImagePath: string | null;
      isSearchVisible: boolean;
      nameEn: string;
      shortDescriptionEn: string;
      descriptionEn: string;
      printingGuidelinesEn: string;
      nameBn: string;
      shortDescriptionBn: string;
      descriptionBn: string;
      printingGuidelinesBn: string;
      quantityPresets?: ProductQuantityPresetDetail[];
      materialLinks?: ProductMaterialLinkDetail[];
    },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    if (input.maximumQuantity !== null && input.maximumQuantity < input.minimumQuantity) {
      throw new AppError(
        'Maximum quantity cannot be lower than minimum quantity.',
        400,
        'INVALID_QUANTITY_RANGE',
      );
    }

    const createdId = await withTransaction(async (conn) => {
      await this.validateCategorySelection(conn, input.categoryId, input.subcategoryId);

      const dupRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, sku, slug FROM products WHERE sku = ? OR slug = ? LIMIT 1',
        [input.sku, input.slug],
      );
      if (dupRows.length > 0) {
        if (String(dupRows[0].sku).toLowerCase() === input.sku.toLowerCase()) {
          throw new AppError('A product with this SKU already exists.', 409, 'DUPLICATE_PRODUCT_SKU');
        }
        throw new AppError('A product with this slug already exists.', 409, 'DUPLICATE_PRODUCT_SLUG');
      }

      const res = await executeWithConnection(
        conn,
        `INSERT INTO products (
          category_id, subcategory_id, sku, slug, product_type, tags_json,
          pricing_mode, base_price, tax_rate_id, is_discount_eligible,
          minimum_quantity, maximum_quantity, quantity_increment, unit_id,
          allow_custom_quantity, supports_single_side, supports_double_side,
          requires_artwork, design_service_available, is_urgent_eligible,
          estimated_production_hours, estimated_delivery_text_en, estimated_delivery_text_bn,
          default_machine_id, production_workflow_code, material_spec_notes, artwork_spec_notes,
          production_notes, internal_admin_notes, is_featured, display_order, status,
          seo_title, seo_description, seo_keywords, canonical_url, social_image_path,
          is_search_visible, version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          input.categoryId,
          input.subcategoryId,
          input.sku,
          input.slug,
          input.productType,
          JSON.stringify(input.tags ?? []),
          input.pricingMode,
          input.basePrice,
          input.taxRateId,
          input.isDiscountEligible ? 1 : 0,
          input.minimumQuantity,
          input.maximumQuantity,
          input.quantityIncrement,
          input.unitId,
          input.allowCustomQuantity ? 1 : 0,
          input.supportsSingleSide ? 1 : 0,
          input.supportsDoubleSide ? 1 : 0,
          input.requiresArtwork ? 1 : 0,
          input.designServiceAvailable ? 1 : 0,
          input.isUrgentEligible ? 1 : 0,
          input.estimatedProductionHours,
          input.estimatedDeliveryTextEn,
          input.estimatedDeliveryTextBn,
          input.defaultMachineId,
          input.productionWorkflowCode,
          input.materialSpecNotes,
          input.artworkSpecNotes,
          input.productionNotes,
          input.internalAdminNotes,
          input.isFeatured ? 1 : 0,
          input.displayOrder,
          input.status,
          input.seoTitle,
          input.seoDescription,
          input.seoKeywords,
          input.canonicalUrl,
          input.socialImagePath,
          input.isSearchVisible ? 1 : 0,
        ],
      );

      const productId = Number(res.insertId);

      await executeWithConnection(
        conn,
        `INSERT INTO product_translations (product_id, language_code, name, short_description, description, printing_guidelines)
         VALUES (?, 'en', ?, ?, ?, ?), (?, 'bn', ?, ?, ?, ?)`,
        [
          productId,
          input.nameEn,
          input.shortDescriptionEn,
          input.descriptionEn,
          input.printingGuidelinesEn,
          productId,
          input.nameBn,
          input.shortDescriptionBn,
          input.descriptionBn,
          input.printingGuidelinesBn,
        ],
      );

      if (input.quantityPresets) {
        await this.syncQuantityPresets(conn, productId, input.quantityPresets);
      }
      if (input.materialLinks) {
        await this.syncMaterialLinks(conn, productId, input.materialLinks);
      }

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_CREATED',
        'product',
        productId,
        `Created printing product ${input.nameEn} (${input.sku})`,
        null,
        { sku: input.sku, slug: input.slug, status: input.status, productType: input.productType },
        meta,
      );

      return productId;
    });

    const created = await this.getProductById(createdId);
    if (!created) throw new AppError('Product could not be loaded after creation.', 500);
    return created;
  }

  async updateProduct(
    actor: AuthContextData,
    productId: number,
    input: Record<string, unknown> & { expectedVersion?: number },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    await withTransaction(async (conn) => {
      const existing = await this.getProductById(productId, conn);
      if (!existing) {
        throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      }

      if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
        throw new AppError(
          'This product was modified by another administrator. Reload the latest version before saving.',
          409,
          'VERSION_CONFLICT',
        );
      }

      const nextCategoryId =
        input.categoryId !== undefined ? Number(input.categoryId) : existing.categoryId;
      const nextSubcategoryId =
        input.subcategoryId !== undefined
          ? (input.subcategoryId as number | null)
          : existing.subcategoryId;
      await this.validateCategorySelection(conn, nextCategoryId, nextSubcategoryId);

      const nextSku = typeof input.sku === 'string' ? input.sku : existing.sku;
      const nextSlug = typeof input.slug === 'string' ? input.slug : existing.slug;
      const dupRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, sku, slug FROM products WHERE (sku = ? OR slug = ?) AND id <> ? LIMIT 1',
        [nextSku, nextSlug, productId],
      );
      if (dupRows.length > 0) {
        if (String(dupRows[0].sku).toLowerCase() === nextSku.toLowerCase()) {
          throw new AppError('Another product already uses this SKU.', 409, 'DUPLICATE_PRODUCT_SKU');
        }
        throw new AppError('Another product already uses this slug.', 409, 'DUPLICATE_PRODUCT_SLUG');
      }

      const nextMinQty =
        input.minimumQuantity !== undefined ? Number(input.minimumQuantity) : existing.minimumQuantity;
      const nextMaxQty =
        input.maximumQuantity !== undefined
          ? (input.maximumQuantity as number | null)
          : existing.maximumQuantity;
      if (nextMaxQty !== null && nextMaxQty < nextMinQty) {
        throw new AppError(
          'Maximum quantity cannot be lower than minimum quantity.',
          400,
          'INVALID_QUANTITY_RANGE',
        );
      }

      const nextStatus = (input.status as ProductStatus | undefined) ?? existing.status;

      await executeWithConnection(
        conn,
        `UPDATE products SET
          category_id = ?, subcategory_id = ?, sku = ?, slug = ?, product_type = ?, tags_json = ?,
          pricing_mode = ?, base_price = ?, tax_rate_id = ?, is_discount_eligible = ?,
          minimum_quantity = ?, maximum_quantity = ?, quantity_increment = ?, unit_id = ?,
          allow_custom_quantity = ?, supports_single_side = ?, supports_double_side = ?,
          requires_artwork = ?, design_service_available = ?, is_urgent_eligible = ?,
          estimated_production_hours = ?, estimated_delivery_text_en = ?, estimated_delivery_text_bn = ?,
          default_machine_id = ?, production_workflow_code = ?, material_spec_notes = ?, artwork_spec_notes = ?,
          production_notes = ?, internal_admin_notes = ?, is_featured = ?, display_order = ?, status = ?,
          seo_title = ?, seo_description = ?, seo_keywords = ?, canonical_url = ?, social_image_path = ?,
          is_search_visible = ?, version = version + 1
         WHERE id = ?`,
        [
          nextCategoryId,
          nextSubcategoryId,
          nextSku,
          nextSlug,
          (input.productType as ProductType) ?? existing.productType,
          JSON.stringify((input.tags as string[]) ?? existing.tags),
          (input.pricingMode as PricingMode) ?? existing.pricingMode,
          input.basePrice !== undefined ? (input.basePrice as string | null) : existing.basePrice,
          input.taxRateId !== undefined ? (input.taxRateId as number | null) : existing.taxRateId,
          input.isDiscountEligible !== undefined
            ? Number(Boolean(input.isDiscountEligible))
            : Number(existing.isDiscountEligible),
          nextMinQty,
          nextMaxQty,
          input.quantityIncrement !== undefined
            ? Number(input.quantityIncrement)
            : existing.quantityIncrement,
          input.unitId !== undefined ? (input.unitId as number | null) : existing.unitId,
          input.allowCustomQuantity !== undefined
            ? Number(Boolean(input.allowCustomQuantity))
            : Number(existing.allowCustomQuantity),
          input.supportsSingleSide !== undefined
            ? Number(Boolean(input.supportsSingleSide))
            : Number(existing.supportsSingleSide),
          input.supportsDoubleSide !== undefined
            ? Number(Boolean(input.supportsDoubleSide))
            : Number(existing.supportsDoubleSide),
          input.requiresArtwork !== undefined
            ? Number(Boolean(input.requiresArtwork))
            : Number(existing.requiresArtwork),
          input.designServiceAvailable !== undefined
            ? Number(Boolean(input.designServiceAvailable))
            : Number(existing.designServiceAvailable),
          input.isUrgentEligible !== undefined
            ? Number(Boolean(input.isUrgentEligible))
            : Number(existing.isUrgentEligible),
          input.estimatedProductionHours !== undefined
            ? (input.estimatedProductionHours as number | null)
            : existing.estimatedProductionHours,
          input.estimatedDeliveryTextEn !== undefined
            ? (input.estimatedDeliveryTextEn as string | null)
            : existing.estimatedDeliveryTextEn,
          input.estimatedDeliveryTextBn !== undefined
            ? (input.estimatedDeliveryTextBn as string | null)
            : existing.estimatedDeliveryTextBn,
          input.defaultMachineId !== undefined
            ? (input.defaultMachineId as number | null)
            : existing.defaultMachineId,
          input.productionWorkflowCode !== undefined
            ? (input.productionWorkflowCode as string | null)
            : existing.productionWorkflowCode,
          input.materialSpecNotes !== undefined
            ? (input.materialSpecNotes as string | null)
            : existing.materialSpecNotes,
          input.artworkSpecNotes !== undefined
            ? (input.artworkSpecNotes as string | null)
            : existing.artworkSpecNotes,
          input.productionNotes !== undefined
            ? (input.productionNotes as string | null)
            : existing.productionNotes,
          input.internalAdminNotes !== undefined
            ? (input.internalAdminNotes as string | null)
            : existing.internalAdminNotes,
          input.isFeatured !== undefined
            ? Number(Boolean(input.isFeatured))
            : Number(existing.isFeatured),
          input.displayOrder !== undefined ? Number(input.displayOrder) : existing.displayOrder,
          nextStatus,
          input.seoTitle !== undefined ? (input.seoTitle as string | null) : existing.seoTitle,
          input.seoDescription !== undefined
            ? (input.seoDescription as string | null)
            : existing.seoDescription,
          input.seoKeywords !== undefined
            ? (input.seoKeywords as string | null)
            : existing.seoKeywords,
          input.canonicalUrl !== undefined
            ? (input.canonicalUrl as string | null)
            : existing.canonicalUrl,
          input.socialImagePath !== undefined
            ? (input.socialImagePath as string | null)
            : existing.socialImagePath,
          input.isSearchVisible !== undefined
            ? Number(Boolean(input.isSearchVisible))
            : Number(existing.isSearchVisible),
          productId,
        ],
      );

      await executeWithConnection(
        conn,
        `INSERT INTO product_translations (product_id, language_code, name, short_description, description, printing_guidelines)
         VALUES (?, 'en', ?, ?, ?, ?), (?, 'bn', ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           short_description = VALUES(short_description),
           description = VALUES(description),
           printing_guidelines = VALUES(printing_guidelines)`,
        [
          productId,
          (input.nameEn as string | undefined) ?? existing.nameEn,
          (input.shortDescriptionEn as string | undefined) ?? existing.shortDescriptionEn,
          (input.descriptionEn as string | undefined) ?? existing.descriptionEn,
          (input.printingGuidelinesEn as string | undefined) ?? existing.printingGuidelinesEn,
          productId,
          (input.nameBn as string | undefined) ?? existing.nameBn,
          (input.shortDescriptionBn as string | undefined) ?? existing.shortDescriptionBn,
          (input.descriptionBn as string | undefined) ?? existing.descriptionBn,
          (input.printingGuidelinesBn as string | undefined) ?? existing.printingGuidelinesBn,
        ],
      );

      if (Array.isArray(input.quantityPresets)) {
        await this.syncQuantityPresets(
          conn,
          productId,
          input.quantityPresets as ProductQuantityPresetDetail[],
        );
      }
      if (Array.isArray(input.materialLinks)) {
        await this.syncMaterialLinks(
          conn,
          productId,
          input.materialLinks as ProductMaterialLinkDetail[],
        );
      }

      if (nextStatus === 'active') {
        const refreshed = await this.getProductById(productId, conn);
        if (refreshed) {
          const check = evaluatePublishReadiness(refreshed);
          if (!check.ready) {
            throw new AppError(check.issues[0], 400, 'PUBLISH_VALIDATION_FAILED');
          }
        }
      }

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_UPDATED',
        'product',
        productId,
        `Updated printing product ${nextSku}`,
        { sku: existing.sku, slug: existing.slug, status: existing.status, version: existing.version },
        { sku: nextSku, slug: nextSlug, status: nextStatus, version: existing.version + 1 },
        meta,
      );
    });

    const updated = await this.getProductById(productId);
    if (!updated) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    return updated;
  }

  async publishOrUnpublish(
    actor: AuthContextData,
    productId: number,
    action: 'publish' | 'unpublish',
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    await withTransaction(async (conn) => {
      const detail = await this.getProductById(productId, conn);
      if (!detail) {
        throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      }

      if (action === 'publish') {
        const readiness = evaluatePublishReadiness(detail);
        if (!readiness.ready) {
          throw new AppError(
            `Cannot publish product: ${readiness.issues.join(' ')}`,
            400,
            'PUBLISH_VALIDATION_FAILED',
          );
        }
        await executeWithConnection(
          conn,
          `UPDATE products
           SET status = 'active',
               published_at = COALESCE(published_at, UTC_TIMESTAMP()),
               version = version + 1
           WHERE id = ?`,
          [productId],
        );
      } else {
        if (detail.deletedAt || detail.status === 'archived') {
          throw new AppError('Archived products cannot be unpublished.', 400, 'PRODUCT_ARCHIVED');
        }
        await executeWithConnection(
          conn,
          `UPDATE products SET status = 'inactive', version = version + 1 WHERE id = ?`,
          [productId],
        );
      }

      await this.writeAuditLog(
        conn,
        actor,
        action === 'publish' ? 'PRODUCT_PUBLISHED' : 'PRODUCT_UNPUBLISHED',
        'product',
        productId,
        `${action === 'publish' ? 'Published' : 'Unpublished'} product ${detail.sku}`,
        { status: detail.status },
        { status: action === 'publish' ? 'active' : 'inactive' },
        meta,
      );
    });

    const updated = await this.getProductById(productId);
    if (!updated) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    return updated;
  }

  async archiveProduct(
    actor: AuthContextData,
    productId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<{ archived: true; hasHistoricalReferences: boolean }> {
    let hasHistoricalReferences = false;
    await withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, sku, status, deleted_at FROM products WHERE id = ? LIMIT 1',
        [productId],
      );
      if (rows.length === 0) {
        throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      }
      if (rows[0].deleted_at && rows[0].status === 'archived') {
        throw new AppError('Product is already archived.', 400, 'PRODUCT_ALREADY_ARCHIVED');
      }

      const [orderRefs, quoteRefs] = await Promise.all([
        queryWithConnection<CountRow[]>(
          conn,
          'SELECT COUNT(*) AS total FROM order_items WHERE product_id = ?',
          [productId],
        ),
        queryWithConnection<CountRow[]>(
          conn,
          'SELECT COUNT(*) AS total FROM custom_quote_items WHERE product_id = ?',
          [productId],
        ),
      ]);
      hasHistoricalReferences =
        Number(orderRefs[0]?.total ?? 0) > 0 || Number(quoteRefs[0]?.total ?? 0) > 0;

      // Preserve relational integrity for quotes/orders via soft archival rather than physical DELETE
      await executeWithConnection(
        conn,
        `UPDATE products
         SET status = 'archived', deleted_at = UTC_TIMESTAMP(), is_featured = 0, version = version + 1
         WHERE id = ?`,
        [productId],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_ARCHIVED',
        'product',
        productId,
        `Archived product ${rows[0].sku}`,
        { status: rows[0].status },
        { status: 'archived', hasHistoricalReferences },
        meta,
      );
    });

    return { archived: true, hasHistoricalReferences };
  }

  async restoreProduct(
    actor: AuthContextData,
    productId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminProductDetail> {
    await withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, sku, status, deleted_at FROM products WHERE id = ? LIMIT 1',
        [productId],
      );
      if (rows.length === 0) {
        throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      }
      if (!rows[0].deleted_at && rows[0].status !== 'archived') {
        throw new AppError('Product is not archived.', 400, 'PRODUCT_NOT_ARCHIVED');
      }

      await executeWithConnection(
        conn,
        `UPDATE products SET status = 'draft', deleted_at = NULL, version = version + 1 WHERE id = ?`,
        [productId],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_RESTORED',
        'product',
        productId,
        `Restored archived product ${rows[0].sku} to draft`,
        { status: 'archived' },
        { status: 'draft' },
        meta,
      );
    });

    const restored = await this.getProductById(productId);
    if (!restored) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    return restored;
  }

  async bulkAction(
    actor: AuthContextData,
    input: {
      productIds: number[];
      action:
        | 'activate'
        | 'deactivate'
        | 'archive'
        | 'restore'
        | 'change_category'
        | 'set_featured'
        | 'unset_featured';
      categoryId?: number;
      subcategoryId?: number | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<{ affectedCount: number }> {
    const affectedCount = await withTransaction(async (conn) => {
      if (input.action === 'change_category') {
        if (!input.categoryId) {
          throw new AppError('Target categoryId is required for category reassignment.', 400, 'VALIDATION_ERROR');
        }
        await this.validateCategorySelection(conn, input.categoryId, input.subcategoryId ?? null);
      }

      let count = 0;
      for (const productId of input.productIds) {
        const detail = await this.getProductById(productId, conn);
        if (!detail) continue;

        if (input.action === 'activate') {
          const check = evaluatePublishReadiness(detail);
          if (!check.ready) {
            throw new AppError(
              `Product ${detail.sku} cannot be published: ${check.issues.join(' ')}`,
              400,
              'PUBLISH_VALIDATION_FAILED',
            );
          }
          await executeWithConnection(
            conn,
            `UPDATE products
             SET status = 'active', published_at = COALESCE(published_at, UTC_TIMESTAMP()), version = version + 1
             WHERE id = ? AND deleted_at IS NULL`,
            [productId],
          );
          count += 1;
        } else if (input.action === 'deactivate') {
          await executeWithConnection(
            conn,
            `UPDATE products SET status = 'inactive', version = version + 1 WHERE id = ? AND deleted_at IS NULL`,
            [productId],
          );
          count += 1;
        } else if (input.action === 'archive') {
          await executeWithConnection(
            conn,
            `UPDATE products SET status = 'archived', deleted_at = UTC_TIMESTAMP(), is_featured = 0, version = version + 1 WHERE id = ?`,
            [productId],
          );
          count += 1;
        } else if (input.action === 'restore') {
          await executeWithConnection(
            conn,
            `UPDATE products SET status = 'draft', deleted_at = NULL, version = version + 1 WHERE id = ?`,
            [productId],
          );
          count += 1;
        } else if (input.action === 'change_category' && input.categoryId) {
          await executeWithConnection(
            conn,
            `UPDATE products SET category_id = ?, subcategory_id = ?, version = version + 1 WHERE id = ?`,
            [input.categoryId, input.subcategoryId ?? null, productId],
          );
          count += 1;
        } else if (input.action === 'set_featured') {
          await executeWithConnection(
            conn,
            `UPDATE products SET is_featured = 1, version = version + 1 WHERE id = ? AND deleted_at IS NULL`,
            [productId],
          );
          count += 1;
        } else if (input.action === 'unset_featured') {
          await executeWithConnection(
            conn,
            `UPDATE products SET is_featured = 0, version = version + 1 WHERE id = ?`,
            [productId],
          );
          count += 1;
        }
      }

      await this.writeAuditLog(
        conn,
        actor,
        `PRODUCT_BULK_${input.action.toUpperCase()}`,
        'product',
        'batch',
        `Bulk action ${input.action} applied to ${count} product(s)`,
        null,
        { productIds: input.productIds, action: input.action, affectedCount: count },
        meta,
      );
      return count;
    });

    return { affectedCount };
  }

  async addProductImage(
    actor: AuthContextData,
    productId: number,
    img: {
      imagePath: string;
      thumbnailPath: string | null;
      altTextEn: string | null;
      altTextBn: string | null;
      mimeType: string;
      fileSizeBytes: number;
      widthPx: number;
      heightPx: number;
      isPrimary: boolean;
    },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductImageDetail> {
    const imageId = await withTransaction(async (conn) => {
      const existingImgs = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id FROM product_images WHERE product_id = ?',
        [productId],
      );
      const shouldBePrimary = img.isPrimary || existingImgs.length === 0;
      if (shouldBePrimary) {
        await executeWithConnection(
          conn,
          'UPDATE product_images SET is_primary = 0 WHERE product_id = ?',
          [productId],
        );
      }

      const res = await executeWithConnection(
        conn,
        `INSERT INTO product_images (
          product_id, image_path, thumbnail_path, alt_text_en, alt_text_bn,
          mime_type, file_size_bytes, width_px, height_px, is_primary, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          productId,
          img.imagePath,
          img.thumbnailPath,
          img.altTextEn,
          img.altTextBn,
          img.mimeType,
          img.fileSizeBytes,
          img.widthPx,
          img.heightPx,
          shouldBePrimary ? 1 : 0,
          existingImgs.length,
        ],
      );

      const newId = Number(res.insertId);
      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_IMAGE_ADDED',
        'product_image',
        newId,
        `Added gallery image to product #${productId}`,
        null,
        { productId, imagePath: img.imagePath, isPrimary: shouldBePrimary },
        meta,
      );
      return newId;
    });

    const rows = await queryRows<RowDataPacket[]>('SELECT * FROM product_images WHERE id = ? LIMIT 1', [
      imageId,
    ]);
    const r = rows[0];
    return {
      id: Number(r.id),
      productId,
      imagePath: String(r.image_path),
      thumbnailPath: r.thumbnail_path ? String(r.thumbnail_path) : null,
      altTextEn: r.alt_text_en ? String(r.alt_text_en) : null,
      altTextBn: r.alt_text_bn ? String(r.alt_text_bn) : null,
      mimeType: r.mime_type ? String(r.mime_type) : null,
      fileSizeBytes: r.file_size_bytes ? Number(r.file_size_bytes) : null,
      widthPx: r.width_px ? Number(r.width_px) : null,
      heightPx: r.height_px ? Number(r.height_px) : null,
      isPrimary: Boolean(r.is_primary),
      sortOrder: Number(r.sort_order ?? 0),
      createdAt: toIso(r.created_at) ?? '',
    };
  }

  async updateProductImage(
    actor: AuthContextData,
    productId: number,
    imageId: number,
    input: { altTextEn?: string | null; altTextBn?: string | null; isPrimary?: boolean; sortOrder?: number },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT * FROM product_images WHERE id = ? AND product_id = ? LIMIT 1',
        [imageId, productId],
      );
      if (rows.length === 0) {
        throw new AppError('Product image not found.', 404, 'PRODUCT_IMAGE_NOT_FOUND');
      }
      const existing = rows[0];

      if (input.isPrimary) {
        await executeWithConnection(
          conn,
          'UPDATE product_images SET is_primary = 0 WHERE product_id = ?',
          [productId],
        );
      }

      await executeWithConnection(
        conn,
        `UPDATE product_images SET
          alt_text_en = ?, alt_text_bn = ?, is_primary = ?, sort_order = ?
         WHERE id = ? AND product_id = ?`,
        [
          input.altTextEn !== undefined ? input.altTextEn : existing.alt_text_en,
          input.altTextBn !== undefined ? input.altTextBn : existing.alt_text_bn,
          input.isPrimary !== undefined ? Number(input.isPrimary) : Number(existing.is_primary),
          input.sortOrder !== undefined ? input.sortOrder : Number(existing.sort_order),
          imageId,
          productId,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_IMAGE_UPDATED',
        'product_image',
        imageId,
        `Updated metadata for product image #${imageId}`,
        null,
        input,
        meta,
      );
    });
  }

  async deleteProductImage(
    actor: AuthContextData,
    productId: number,
    imageId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<{ imagePath: string; thumbnailPath: string | null }> {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT * FROM product_images WHERE id = ? AND product_id = ? LIMIT 1',
        [imageId, productId],
      );
      if (rows.length === 0) {
        throw new AppError('Product image not found.', 404, 'PRODUCT_IMAGE_NOT_FOUND');
      }
      const target = rows[0];

      await executeWithConnection(conn, 'DELETE FROM product_images WHERE id = ? AND product_id = ?', [
        imageId,
        productId,
      ]);

      if (target.is_primary) {
        const nextPrimary = await queryWithConnection<RowDataPacket[]>(
          conn,
          'SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1',
          [productId],
        );
        if (nextPrimary.length > 0) {
          await executeWithConnection(conn, 'UPDATE product_images SET is_primary = 1 WHERE id = ?', [
            Number(nextPrimary[0].id),
          ]);
        }
      }

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_IMAGE_DELETED',
        'product_image',
        imageId,
        `Removed gallery image #${imageId} from product #${productId}`,
        { imagePath: target.image_path },
        null,
        meta,
      );

      return {
        imagePath: String(target.image_path),
        thumbnailPath: target.thumbnail_path ? String(target.thumbnail_path) : null,
      };
    });
  }

  async reorderProductImages(
    actor: AuthContextData,
    productId: number,
    items: { id: number; sortOrder: number; isPrimary?: boolean }[],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      const primaryItem = items.find((i) => i.isPrimary);
      if (primaryItem) {
        await executeWithConnection(
          conn,
          'UPDATE product_images SET is_primary = 0 WHERE product_id = ?',
          [productId],
        );
      }
      for (const item of items) {
        await executeWithConnection(
          conn,
          `UPDATE product_images SET sort_order = ?, is_primary = COALESCE(?, is_primary)
           WHERE id = ? AND product_id = ?`,
          [item.sortOrder, item.isPrimary === undefined ? null : item.isPrimary ? 1 : 0, item.id, productId],
        );
      }

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_IMAGES_REORDERED',
        'product',
        productId,
        `Reordered ${items.length} images on product #${productId}`,
        null,
        { items },
        meta,
      );
    });
  }

  async putSpecifications(
    actor: AuthContextData,
    productId: number,
    specifications: ProductSpecDetail[],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductSpecDetail[]> {
    await withTransaction(async (conn) => {
      const prodRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, sku FROM products WHERE id = ? LIMIT 1',
        [productId],
      );
      if (prodRows.length === 0) {
        throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      }

      const keys = specifications.map((s) => s.specKey);
      if (new Set(keys).size !== keys.length) {
        throw new AppError('Duplicate specification keys are not permitted.', 400, 'DUPLICATE_SPEC_KEY');
      }

      await executeWithConnection(conn, 'DELETE FROM product_specifications WHERE product_id = ?', [
        productId,
      ]);
      for (let i = 0; i < specifications.length; i += 1) {
        const s = specifications[i];
        await executeWithConnection(
          conn,
          `INSERT INTO product_specifications (
            product_id, spec_group, spec_key, spec_label_en, spec_label_bn,
            spec_value_en, spec_value_bn, unit_id, is_customer_visible, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            productId,
            s.specGroup,
            s.specKey,
            s.specLabelEn,
            s.specLabelBn,
            s.specValueEn,
            s.specValueBn,
            s.unitId,
            s.isCustomerVisible ? 1 : 0,
            s.sortOrder ?? i,
          ],
        );
      }

      await executeWithConnection(conn, 'UPDATE products SET version = version + 1 WHERE id = ?', [
        productId,
      ]);

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_SPECIFICATIONS_SAVED',
        'product',
        productId,
        `Saved ${specifications.length} specifications on product ${prodRows[0].sku}`,
        null,
        { count: specifications.length },
        meta,
      );
    });

    const updated = await this.getProductById(productId);
    if (!updated) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    return updated.specifications;
  }

  async putOptionsAndRules(
    actor: AuthContextData,
    productId: number,
    payload: { options: ProductOptionDetail[]; optionRules: ProductOptionRuleDetail[] },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<{ options: ProductOptionDetail[]; optionRules: ProductOptionRuleDetail[] }> {
    const optCodes = payload.options.map((o) => o.optionCode);
    if (new Set(optCodes).size !== optCodes.length) {
      throw new AppError('Duplicate option codes are not permitted.', 400, 'DUPLICATE_OPTION_CODE');
    }
    const optCodeSet = new Set(optCodes);

    for (const rule of payload.optionRules) {
      if (!optCodeSet.has(rule.sourceOptionCode) || !optCodeSet.has(rule.targetOptionCode)) {
        throw new AppError(
          `Rule references undefined option codes (${rule.sourceOptionCode} -> ${rule.targetOptionCode}).`,
          400,
          'INVALID_RULE_OPTION_CODE',
        );
      }
      if (rule.sourceOptionCode === rule.targetOptionCode) {
        throw new AppError(
          `Rule source and target option cannot be identical (${rule.sourceOptionCode}).`,
          400,
          'SELF_REFERENCING_RULE',
        );
      }
    }

    await withTransaction(async (conn) => {
      const prodRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, sku FROM products WHERE id = ? LIMIT 1',
        [productId],
      );
      if (prodRows.length === 0) {
        throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      }

      await executeWithConnection(conn, 'DELETE FROM product_option_rules WHERE product_id = ?', [
        productId,
      ]);
      await executeWithConnection(conn, 'DELETE FROM product_options WHERE product_id = ?', [
        productId,
      ]);

      for (let i = 0; i < payload.options.length; i += 1) {
        const opt = payload.options[i];
        const valueCodes = opt.values.map((v) => v.valueCode);
        if (new Set(valueCodes).size !== valueCodes.length) {
          throw new AppError(
            `Duplicate value codes found in option "${opt.nameEn}".`,
            400,
            'DUPLICATE_VALUE_CODE',
          );
        }

        const optRes = await executeWithConnection(
          conn,
          `INSERT INTO product_options (
            product_id, option_code, name_en, name_bn, input_type,
            is_required, is_active, is_customer_visible, is_internal_only,
            default_value, min_value, max_value, help_text_en, help_text_bn,
            validation_rules_json, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            productId,
            opt.optionCode,
            opt.nameEn,
            opt.nameBn,
            opt.inputType,
            opt.isRequired ? 1 : 0,
            opt.isActive ? 1 : 0,
            opt.isCustomerVisible ? 1 : 0,
            opt.isInternalOnly ? 1 : 0,
            opt.defaultValue,
            opt.minValue,
            opt.maxValue,
            opt.helpTextEn,
            opt.helpTextBn,
            opt.validationRules ? JSON.stringify(opt.validationRules) : null,
            opt.sortOrder ?? i,
          ],
        );
        const optionId = Number(optRes.insertId);

        for (let j = 0; j < opt.values.length; j += 1) {
          const val = opt.values[j];
          await executeWithConnection(
            conn,
            `INSERT INTO option_values (
              product_option_id, value_code, label_en, label_bn,
              is_default, is_active, sort_order, pricing_factor_code,
              paper_type_id, finishing_option_id, metadata_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              optionId,
              val.valueCode,
              val.labelEn,
              val.labelBn,
              val.isDefault ? 1 : 0,
              val.isActive ? 1 : 0,
              val.sortOrder ?? j,
              val.pricingFactorCode,
              val.paperTypeId,
              val.finishingOptionId,
              val.metadata ? JSON.stringify(val.metadata) : null,
            ],
          );
        }
      }

      for (let i = 0; i < payload.optionRules.length; i += 1) {
        const rule = payload.optionRules[i];
        await executeWithConnection(
          conn,
          `INSERT INTO product_option_rules (
            product_id, source_option_code, operator, trigger_values_json,
            target_option_code, rule_action, allowed_values_json,
            error_message_en, error_message_bn, is_active, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            productId,
            rule.sourceOptionCode,
            rule.operator,
            JSON.stringify(rule.triggerValues),
            rule.targetOptionCode,
            rule.ruleAction,
            rule.allowedValues ? JSON.stringify(rule.allowedValues) : null,
            rule.errorMessageEn,
            rule.errorMessageBn,
            rule.isActive ? 1 : 0,
            rule.sortOrder ?? i,
          ],
        );
      }

      await executeWithConnection(conn, 'UPDATE products SET version = version + 1 WHERE id = ?', [
        productId,
      ]);

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_OPTIONS_RULES_SAVED',
        'product',
        productId,
        `Saved ${payload.options.length} options and ${payload.optionRules.length} conditional rules on ${prodRows[0].sku}`,
        null,
        { optionCount: payload.options.length, ruleCount: payload.optionRules.length },
        meta,
      );
    });

    const updated = await this.getProductById(productId);
    if (!updated) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    return {
      options: updated.options,
      optionRules: updated.optionRules,
    };
  }

  async createVariant(
    actor: AuthContextData,
    productId: number,
    input: {
      variantSku: string;
      titleEn: string;
      titleBn: string;
      attributes: Record<string, string>;
      imageId: number | null;
      minimumQuantity: number | null;
      config: Record<string, unknown> | null;
      pricingReferenceCode: string | null;
      inventoryItemId: number | null;
      status: 'active' | 'inactive';
    },
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductVariantDetail> {
    const comboHash = computeVariantCombinationHash(input.attributes);
    const variantId = await withTransaction(async (conn) => {
      const dup = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, variant_sku, combination_hash FROM product_variants WHERE variant_sku = ? OR (product_id = ? AND combination_hash = ?) LIMIT 1',
        [input.variantSku, productId, comboHash],
      );
      if (dup.length > 0) {
        if (String(dup[0].variant_sku).toLowerCase() === input.variantSku.toLowerCase()) {
          throw new AppError('A product variant with this SKU already exists.', 409, 'DUPLICATE_VARIANT_SKU');
        }
        throw new AppError(
          'A variant with this exact attribute combination already exists for this product.',
          409,
          'DUPLICATE_VARIANT_COMBINATION',
        );
      }

      const res = await executeWithConnection(
        conn,
        `INSERT INTO product_variants (
          product_id, variant_sku, title_en, title_bn, attributes_json, combination_hash,
          image_id, minimum_quantity, config_json, pricing_reference_code,
          inventory_item_id, is_active, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          productId,
          input.variantSku,
          input.titleEn,
          input.titleBn,
          JSON.stringify(input.attributes),
          comboHash,
          input.imageId,
          input.minimumQuantity,
          input.config ? JSON.stringify(input.config) : null,
          input.pricingReferenceCode,
          input.inventoryItemId,
          input.status === 'active' ? 1 : 0,
          input.status,
        ],
      );

      const newId = Number(res.insertId);
      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_VARIANT_CREATED',
        'product_variant',
        newId,
        `Created variant ${input.variantSku} for product #${productId}`,
        null,
        { variantSku: input.variantSku, attributes: input.attributes },
        meta,
      );
      return newId;
    });

    const updated = await this.getProductById(productId);
    const found = updated?.variants.find((v) => v.id === variantId);
    if (!found) throw new AppError('Variant not found after creation.', 500);
    return found;
  }

  async generateVariants(
    actor: AuthContextData,
    productId: number,
    combinations: {
      variantSku: string;
      titleEn: string;
      titleBn: string;
      attributes: Record<string, string>;
      minimumQuantity: number | null;
      pricingReferenceCode: string | null;
    }[],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductVariantDetail[]> {
    await withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT variant_sku, combination_hash FROM product_variants WHERE product_id = ?',
        [productId],
      );
      const existingHashes = new Set(existing.map((e) => String(e.combination_hash || '')));

      for (const item of combinations) {
        const hash = computeVariantCombinationHash(item.attributes);
        if (existingHashes.has(hash)) {
          continue; // Idempotently skip already generated combinations
        }
        const dupSku = await queryWithConnection<RowDataPacket[]>(
          conn,
          'SELECT id FROM product_variants WHERE variant_sku = ? LIMIT 1',
          [item.variantSku],
        );
        if (dupSku.length > 0) {
          throw new AppError(
            `Variant SKU "${item.variantSku}" already exists.`,
            409,
            'DUPLICATE_VARIANT_SKU',
          );
        }

        await executeWithConnection(
          conn,
          `INSERT INTO product_variants (
            product_id, variant_sku, title_en, title_bn, attributes_json, combination_hash,
            minimum_quantity, pricing_reference_code, is_active, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'active')`,
          [
            productId,
            item.variantSku,
            item.titleEn,
            item.titleBn,
            JSON.stringify(item.attributes),
            hash,
            item.minimumQuantity,
            item.pricingReferenceCode,
          ],
        );
        existingHashes.add(hash);
      }

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_VARIANTS_GENERATED',
        'product',
        productId,
        `Generated selected variants batch (${combinations.length} candidate combinations) for product #${productId}`,
        null,
        { count: combinations.length },
        meta,
      );
    });

    const updated = await this.getProductById(productId);
    if (!updated) throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
    return updated.variants;
  }

  async updateVariant(
    actor: AuthContextData,
    productId: number,
    variantId: number,
    input: Partial<{
      variantSku: string;
      titleEn: string;
      titleBn: string;
      attributes: Record<string, string>;
      imageId: number | null;
      minimumQuantity: number | null;
      config: Record<string, unknown> | null;
      pricingReferenceCode: string | null;
      inventoryItemId: number | null;
      status: 'active' | 'inactive' | 'archived';
    }>,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<ProductVariantDetail> {
    await withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT * FROM product_variants WHERE id = ? AND product_id = ? LIMIT 1',
        [variantId, productId],
      );
      if (rows.length === 0) {
        throw new AppError('Product variant not found.', 404, 'VARIANT_NOT_FOUND');
      }
      const existing = rows[0];
      const nextSku = input.variantSku ?? String(existing.variant_sku);
      const nextAttrs =
        input.attributes ?? parseJsonValue<Record<string, string>>(existing.attributes_json, {});
      const nextHash = computeVariantCombinationHash(nextAttrs);
      const nextStatus =
        input.status ?? (existing.status as 'active' | 'inactive' | 'archived');

      const dup = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, variant_sku FROM product_variants WHERE (variant_sku = ? OR (product_id = ? AND combination_hash = ?)) AND id <> ? LIMIT 1',
        [nextSku, productId, nextHash, variantId],
      );
      if (dup.length > 0) {
        if (String(dup[0].variant_sku).toLowerCase() === nextSku.toLowerCase()) {
          throw new AppError('Another variant already uses this SKU.', 409, 'DUPLICATE_VARIANT_SKU');
        }
        throw new AppError(
          'Another variant already has this attribute combination.',
          409,
          'DUPLICATE_VARIANT_COMBINATION',
        );
      }

      await executeWithConnection(
        conn,
        `UPDATE product_variants SET
          variant_sku = ?, title_en = ?, title_bn = ?, attributes_json = ?, combination_hash = ?,
          image_id = ?, minimum_quantity = ?, config_json = ?, pricing_reference_code = ?,
          inventory_item_id = ?, is_active = ?, status = ?
         WHERE id = ? AND product_id = ?`,
        [
          nextSku,
          input.titleEn ?? String(existing.title_en),
          input.titleBn ?? String(existing.title_bn),
          JSON.stringify(nextAttrs),
          nextHash,
          input.imageId !== undefined ? input.imageId : existing.image_id,
          input.minimumQuantity !== undefined ? input.minimumQuantity : existing.minimum_quantity,
          input.config !== undefined
            ? input.config
              ? JSON.stringify(input.config)
              : null
            : existing.config_json
              ? typeof existing.config_json === 'string'
                ? existing.config_json
                : JSON.stringify(existing.config_json)
              : null,
          input.pricingReferenceCode !== undefined
            ? input.pricingReferenceCode
            : existing.pricing_reference_code,
          input.inventoryItemId !== undefined
            ? input.inventoryItemId
            : existing.inventory_item_id,
          nextStatus === 'active' ? 1 : 0,
          nextStatus,
          variantId,
          productId,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_VARIANT_UPDATED',
        'product_variant',
        variantId,
        `Updated variant ${nextSku} on product #${productId}`,
        { variantSku: existing.variant_sku, status: existing.status },
        { variantSku: nextSku, status: nextStatus },
        meta,
      );
    });

    const updated = await this.getProductById(productId);
    const found = updated?.variants.find((v) => v.id === variantId);
    if (!found) throw new AppError('Product variant not found.', 404, 'VARIANT_NOT_FOUND');
    return found;
  }

  async deleteVariant(
    actor: AuthContextData,
    productId: number,
    variantId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id, variant_sku FROM product_variants WHERE id = ? AND product_id = ? LIMIT 1',
        [variantId, productId],
      );
      if (rows.length === 0) {
        throw new AppError('Product variant not found.', 404, 'VARIANT_NOT_FOUND');
      }

      const orderRefs = await queryWithConnection<CountRow[]>(
        conn,
        'SELECT COUNT(*) AS total FROM order_items WHERE product_variant_id = ?',
        [variantId],
      );
      if (Number(orderRefs[0]?.total ?? 0) > 0) {
        await executeWithConnection(
          conn,
          `UPDATE product_variants SET is_active = 0, status = 'archived' WHERE id = ?`,
          [variantId],
        );
      } else {
        await executeWithConnection(
          conn,
          'DELETE FROM product_variants WHERE id = ? AND product_id = ?',
          [variantId, productId],
        );
      }

      await this.writeAuditLog(
        conn,
        actor,
        'PRODUCT_VARIANT_REMOVED',
        'product_variant',
        variantId,
        `Removed/archived variant ${rows[0].variant_sku} on product #${productId}`,
        { variantSku: rows[0].variant_sku },
        null,
        meta,
      );
    });
  }
}

export const catalogRepository = new CatalogRepository();

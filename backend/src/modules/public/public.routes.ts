import { Router, type NextFunction, type Request, type Response } from 'express';
import { type RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { checkDatabaseReadiness, queryRows } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';

export const publicRouter = Router();

const listProductsQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().max(120).optional().default(''),
  featured: z.enum(['0', '1', 'true', 'false']).optional(),
  sort: z.enum(['newest', 'name_asc', 'name_desc']).optional().default('newest'),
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
  slug: string;
  name_en: string;
  name_bn: string;
  description_en: string | null;
  description_bn: string | null;
  sort_order: number;
  active_product_count: string | number;
}

interface ProductListRow extends RowDataPacket {
  id: string;
  sku: string;
  slug: string;
  category_slug: string;
  category_name_en: string;
  category_name_bn: string;
  name: string | null;
  short_description: string | null;
  pricing_mode: 'calculated' | 'manual_quote' | 'hybrid';
  minimum_quantity: number;
  allow_custom_quantity: number;
  supports_single_side: number;
  supports_double_side: number;
  requires_artwork: number;
  is_featured: number;
  primary_image_path: string | null;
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
  pricing_mode: 'calculated' | 'manual_quote' | 'hybrid';
  minimum_quantity: number;
  allow_custom_quantity: number;
  supports_single_side: number;
  supports_double_side: number;
  requires_artwork: number;
  is_featured: number;
  seo_title: string | null;
  seo_description: string | null;
  name_en: string | null;
  short_description_en: string | null;
  description_en: string | null;
  printing_guidelines_en: string | null;
  name_bn: string | null;
  short_description_bn: string | null;
  description_bn: string | null;
  printing_guidelines_bn: string | null;
}

interface ProductImageRow extends RowDataPacket {
  id: string;
  image_path: string;
  alt_text_en: string | null;
  alt_text_bn: string | null;
  is_primary: number;
  sort_order: number;
}

interface ProductOptionRow extends RowDataPacket {
  option_id: string;
  option_code: string;
  option_name_en: string;
  option_name_bn: string;
  input_type: string;
  is_required: number;
  option_sort: number;
  value_id: string | null;
  value_code: string | null;
  label_en: string | null;
  label_bn: string | null;
  is_default: number | null;
}

interface ProductSpecRow extends RowDataPacket {
  spec_key: string;
  spec_label_en: string;
  spec_label_bn: string;
  spec_value_en: string;
  spec_value_bn: string;
}

function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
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
         c.slug,
         c.name_en,
         c.name_bn,
         c.description_en,
         c.description_bn,
         c.sort_order,
         COUNT(p.id) AS active_product_count
       FROM categories c
       LEFT JOIN products p
         ON p.category_id = c.id
        AND p.status = 'active'
        AND p.deleted_at IS NULL
       WHERE c.is_active = 1
         AND c.deleted_at IS NULL
       GROUP BY c.id, c.slug, c.name_en, c.name_bn, c.description_en, c.description_bn, c.sort_order
       ORDER BY c.sort_order ASC, c.id ASC`,
    );

    res.status(200).json({
      success: true,
      data: {
        items: rows.map((row) => ({
          id: row.id,
          slug: row.slug,
          nameEn: row.name_en,
          nameBn: row.name_bn,
          descriptionEn: row.description_en,
          descriptionBn: row.description_bn,
          sortOrder: row.sort_order,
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

publicRouter.get('/products', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = listProductsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError('Invalid catalog query parameters.', 400, 'VALIDATION_ERROR');
    }

    const { q, category, featured, sort, lang, page, limit } = parsed.data;
    const migrationFiles = await loadMigrationFiles();
    const readiness = await checkDatabaseReadiness(migrationFiles.length);

    if (readiness.status !== 'ready') {
      res.status(200).json({
        success: true,
        data: {
          items: [],
          pagination: {
            page,
            limit,
            total: 0,
            totalPages: 0,
          },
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
    const params: (string | number)[] = [lang];

    if (category) {
      whereClauses.push('c.slug = ?');
      params.push(category);
    }

    if (featured === '1' || featured === 'true') {
      whereClauses.push('p.is_featured = 1');
    }

    if (q) {
      const pattern = `%${escapeLikePattern(q)}%`;
      whereClauses.push('(pt.name LIKE ? OR pt.short_description LIKE ? OR p.sku LIKE ?)');
      params.push(pattern, pattern, pattern);
    }

    const whereSql = whereClauses.join(' AND ');
    const orderSql =
      sort === 'name_asc'
        ? 'COALESCE(pt.name, p.slug) ASC, p.id DESC'
        : sort === 'name_desc'
          ? 'COALESCE(pt.name, p.slug) DESC, p.id DESC'
          : 'p.is_featured DESC, p.created_at DESC, p.id DESC';

    const countRows = await queryRows<CountRow[]>(
      `SELECT COUNT(DISTINCT p.id) AS total
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_translations pt ON pt.product_id = p.id AND pt.language_code = ?
       WHERE ${whereSql}`,
      params,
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
         COALESCE(pt.name, pt_en.name, p.slug) AS name,
         COALESCE(pt.short_description, pt_en.short_description) AS short_description,
         p.pricing_mode,
         p.minimum_quantity,
         p.allow_custom_quantity,
         p.supports_single_side,
         p.supports_double_side,
         p.requires_artwork,
         p.is_featured,
         pi.image_path AS primary_image_path,
         COALESCE(pi.alt_text_en, pt_en.name, p.slug) AS primary_image_alt
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_translations pt ON pt.product_id = p.id AND pt.language_code = ?
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_images pi ON pi.product_id = p.id AND pi.is_primary = 1
       WHERE ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [lang, ...params.slice(1), limit, offset],
    );

    res.status(200).json({
      success: true,
      data: {
        items: listRows.map((row) => ({
          id: row.id,
          sku: row.sku,
          slug: row.slug,
          categorySlug: row.category_slug,
          categoryNameEn: row.category_name_en,
          categoryNameBn: row.category_name_bn,
          name: row.name ?? row.slug,
          shortDescription: row.short_description ?? '',
          pricingMode: row.pricing_mode,
          minimumQuantity: Number(row.minimum_quantity),
          allowCustomQuantity: Boolean(row.allow_custom_quantity),
          supportsSingleSide: Boolean(row.supports_single_side),
          supportsDoubleSide: Boolean(row.supports_double_side),
          requiresArtwork: Boolean(row.requires_artwork),
          isFeatured: Boolean(row.is_featured),
          primaryImagePath: row.primary_image_path,
          primaryImageAlt: row.primary_image_alt,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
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
        data: {
          product: null,
          catalogReady: false,
          databaseStatus: readiness.status,
        },
      });
      return;
    }

    const rows = await queryRows<ProductDetailRow[]>(
      `SELECT
         p.id,
         p.sku,
         p.slug,
         p.category_id,
         c.slug AS category_slug,
         c.name_en AS category_name_en,
         c.name_bn AS category_name_bn,
         p.pricing_mode,
         p.minimum_quantity,
         p.allow_custom_quantity,
         p.supports_single_side,
         p.supports_double_side,
         p.requires_artwork,
         p.is_featured,
         p.seo_title,
         p.seo_description,
         pt_en.name AS name_en,
         pt_en.short_description AS short_description_en,
         pt_en.description AS description_en,
         pt_en.printing_guidelines AS printing_guidelines_en,
         pt_bn.name AS name_bn,
         pt_bn.short_description AS short_description_bn,
         pt_bn.description AS description_bn,
         pt_bn.printing_guidelines AS printing_guidelines_bn
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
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

    const [images, optionRows, specRows] = await Promise.all([
      queryRows<ProductImageRow[]>(
        `SELECT id, image_path, alt_text_en, alt_text_bn, is_primary, sort_order
         FROM product_images
         WHERE product_id = ?
         ORDER BY is_primary DESC, sort_order ASC, id ASC`,
        [product.id],
      ),
      queryRows<ProductOptionRow[]>(
        `SELECT
           po.id AS option_id,
           po.option_code,
           po.name_en AS option_name_en,
           po.name_bn AS option_name_bn,
           po.input_type,
           po.is_required,
           po.sort_order AS option_sort,
           ov.id AS value_id,
           ov.value_code,
           ov.label_en,
           ov.label_bn,
           ov.is_default
         FROM product_options po
         LEFT JOIN option_values ov ON ov.product_option_id = po.id
         WHERE po.product_id = ?
         ORDER BY po.sort_order ASC, ov.sort_order ASC, ov.id ASC`,
        [product.id],
      ),
      queryRows<ProductSpecRow[]>(
        `SELECT spec_key, spec_label_en, spec_label_bn, spec_value_en, spec_value_bn
         FROM product_specifications
         WHERE product_id = ?
         ORDER BY sort_order ASC, id ASC`,
        [product.id],
      ),
    ]);

    const optionsMap = new Map<
      string,
      {
        id: string;
        code: string;
        nameEn: string;
        nameBn: string;
        inputType: string;
        isRequired: boolean;
        values: { id: string; code: string; labelEn: string; labelBn: string; isDefault: boolean }[];
      }
    >();

    for (const row of optionRows) {
      let existing = optionsMap.get(row.option_id);
      if (!existing) {
        existing = {
          id: row.option_id,
          code: row.option_code,
          nameEn: row.option_name_en,
          nameBn: row.option_name_bn,
          inputType: row.input_type,
          isRequired: Boolean(row.is_required),
          values: [],
        };
        optionsMap.set(row.option_id, existing);
      }
      if (row.value_id && row.value_code) {
        existing.values.push({
          id: row.value_id,
          code: row.value_code,
          labelEn: row.label_en ?? row.value_code,
          labelBn: row.label_bn ?? row.label_en ?? row.value_code,
          isDefault: Boolean(row.is_default),
        });
      }
    }

    res.status(200).json({
      success: true,
      data: {
        product: {
          id: product.id,
          sku: product.sku,
          slug: product.slug,
          categorySlug: product.category_slug,
          categoryNameEn: product.category_name_en,
          categoryNameBn: product.category_name_bn,
          pricingMode: product.pricing_mode,
          minimumQuantity: Number(product.minimum_quantity),
          allowCustomQuantity: Boolean(product.allow_custom_quantity),
          supportsSingleSide: Boolean(product.supports_single_side),
          supportsDoubleSide: Boolean(product.supports_double_side),
          requiresArtwork: Boolean(product.requires_artwork),
          isFeatured: Boolean(product.is_featured),
          seoTitle: product.seo_title,
          seoDescription: product.seo_description,
          nameEn: product.name_en ?? product.slug,
          shortDescriptionEn: product.short_description_en ?? '',
          descriptionEn: product.description_en ?? '',
          printingGuidelinesEn: product.printing_guidelines_en ?? '',
          nameBn: product.name_bn ?? product.name_en ?? product.slug,
          shortDescriptionBn: product.short_description_bn ?? product.short_description_en ?? '',
          descriptionBn: product.description_bn ?? product.description_en ?? '',
          printingGuidelinesBn: product.printing_guidelines_bn ?? product.printing_guidelines_en ?? '',
          images: images.map((img) => ({
            id: img.id,
            imagePath: img.image_path,
            altTextEn: img.alt_text_en ?? product.name_en ?? product.slug,
            altTextBn: img.alt_text_bn ?? img.alt_text_en ?? product.name_bn ?? product.slug,
            isPrimary: Boolean(img.is_primary),
          })),
          options: Array.from(optionsMap.values()),
          specifications: specRows.map((spec) => ({
            key: spec.spec_key,
            labelEn: spec.spec_label_en,
            labelBn: spec.spec_label_bn,
            valueEn: spec.spec_value_en,
            valueBn: spec.spec_value_bn,
          })),
        },
        catalogReady: true,
        databaseStatus: readiness.status,
      },
    });
  } catch (error) {
    next(error);
  }
});

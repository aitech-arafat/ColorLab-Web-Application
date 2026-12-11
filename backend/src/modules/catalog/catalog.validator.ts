import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const skuRegex = /^[A-Za-z0-9._-]+$/;
const codeRegex = /^[a-z0-9_]+$/;

export function normalizeProductSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

export const productIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const productImageParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  imageId: z.coerce.number().int().positive(),
});

export const productVariantParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  variantId: z.coerce.number().int().positive(),
});

export const listAdminProductsQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  categoryId: z.coerce.number().int().positive().optional(),
  subcategoryId: z.coerce.number().int().positive().optional(),
  status: z.enum(['all', 'draft', 'active', 'inactive', 'archived']).optional().default('all'),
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
  featured: z.enum(['all', 'true', 'false']).optional().default('all'),
  sort: z
    .enum(['updated_desc', 'created_desc', 'display_order', 'name_asc', 'name_desc', 'sku_asc'])
    .optional()
    .default('updated_desc'),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const optionalDecimalPrice = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((val) => {
    if (val === null || val === undefined || val === '') return null;
    const str = String(val).trim();
    if (!/^\d+(\.\d{1,2})?$/.test(str)) {
      throw new Error('Base price must be a non-negative decimal with up to 2 decimal places.');
    }
    return str;
  });

const baseProductPayloadSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  subcategoryId: z.coerce.number().int().positive().nullable().optional().default(null),
  sku: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(skuRegex, 'SKU may only include letters, numbers, dots, underscores, and hyphens.'),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .regex(slugRegex, 'Slug must use lowercase letters, numbers, and hyphens only.')
    .optional(),
  productType: z
    .enum([
      'standard_print',
      'custom_print',
      'packaging',
      'publication',
      'large_format',
      'merchandise',
      'document',
    ])
    .optional()
    .default('standard_print'),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
  pricingMode: z.enum(['calculated', 'manual_quote', 'hybrid']).optional().default('calculated'),
  basePrice: optionalDecimalPrice,
  taxRateId: z.coerce.number().int().positive().nullable().optional().default(null),
  isDiscountEligible: z.boolean().optional().default(true),
  minimumQuantity: z.coerce.number().int().min(1).max(10000000).optional().default(1),
  maximumQuantity: z.coerce.number().int().min(1).max(100000000).nullable().optional().default(null),
  quantityIncrement: z.coerce.number().int().min(1).max(100000).optional().default(1),
  unitId: z.coerce.number().int().positive().nullable().optional().default(null),
  allowCustomQuantity: z.boolean().optional().default(true),
  supportsSingleSide: z.boolean().optional().default(true),
  supportsDoubleSide: z.boolean().optional().default(true),
  requiresArtwork: z.boolean().optional().default(true),
  designServiceAvailable: z.boolean().optional().default(true),
  isUrgentEligible: z.boolean().optional().default(false),
  estimatedProductionHours: z.coerce.number().int().min(1).max(10000).nullable().optional().default(null),
  estimatedDeliveryTextEn: z.string().trim().max(180).nullable().optional().default(null),
  estimatedDeliveryTextBn: z.string().trim().max(180).nullable().optional().default(null),
  defaultMachineId: z.coerce.number().int().positive().nullable().optional().default(null),
  productionWorkflowCode: z.string().trim().max(64).nullable().optional().default(null),
  materialSpecNotes: z.string().trim().max(500).nullable().optional().default(null),
  artworkSpecNotes: z.string().trim().max(500).nullable().optional().default(null),
  productionNotes: z.string().trim().max(4000).nullable().optional().default(null),
  internalAdminNotes: z.string().trim().max(4000).nullable().optional().default(null),
  isFeatured: z.boolean().optional().default(false),
  displayOrder: z.coerce.number().int().min(-10000).max(100000).optional().default(0),
  status: z.enum(['draft', 'inactive']).optional().default('draft'),
  seoTitle: z.string().trim().max(180).nullable().optional().default(null),
  seoDescription: z.string().trim().max(320).nullable().optional().default(null),
  seoKeywords: z.string().trim().max(255).nullable().optional().default(null),
  canonicalUrl: z.string().trim().max(300).nullable().optional().default(null),
  socialImagePath: z.string().trim().max(500).nullable().optional().default(null),
  isSearchVisible: z.boolean().optional().default(true),
  nameEn: z.string().trim().min(2).max(180),
  shortDescriptionEn: z.string().trim().max(500).optional().default(''),
  descriptionEn: z.string().trim().max(20000).optional().default(''),
  printingGuidelinesEn: z.string().trim().max(10000).optional().default(''),
  nameBn: z.string().trim().min(2).max(180),
  shortDescriptionBn: z.string().trim().max(500).optional().default(''),
  descriptionBn: z.string().trim().max(20000).optional().default(''),
  printingGuidelinesBn: z.string().trim().max(10000).optional().default(''),
  quantityPresets: z
    .array(
      z.object({
        quantityValue: z.coerce.number().int().min(1).max(10000000),
        labelEn: z.string().trim().max(100).nullable().optional().default(null),
        labelBn: z.string().trim().max(100).nullable().optional().default(null),
        isDefault: z.boolean().optional().default(false),
        sortOrder: z.coerce.number().int().optional().default(0),
        isActive: z.boolean().optional().default(true),
      }),
    )
    .max(25)
    .optional(),
  materialLinks: z
    .array(
      z.object({
        paperTypeId: z.coerce.number().int().positive().nullable().optional().default(null),
        finishingOptionId: z.coerce.number().int().positive().nullable().optional().default(null),
        machineId: z.coerce.number().int().positive().nullable().optional().default(null),
        supportedGsm: z.array(z.coerce.number().int().min(40).max(2000)).max(20).nullable().optional().default(null),
        isDefault: z.boolean().optional().default(false),
        notes: z.string().trim().max(255).nullable().optional().default(null),
      }),
    )
    .max(50)
    .optional(),
});

export const createProductSchema = baseProductPayloadSchema;

export const updateProductSchema = baseProductPayloadSchema.partial().extend({
  expectedVersion: z.coerce.number().int().positive().optional(),
  status: z.enum(['draft', 'active', 'inactive']).optional(),
});

export const bulkProductActionSchema = z.object({
  productIds: z.array(z.coerce.number().int().positive()).min(1).max(100),
  action: z.enum([
    'activate',
    'deactivate',
    'archive',
    'restore',
    'change_category',
    'set_featured',
    'unset_featured',
  ]),
  categoryId: z.coerce.number().int().positive().optional(),
  subcategoryId: z.coerce.number().int().positive().nullable().optional(),
});

export const updateProductImageSchema = z.object({
  altTextEn: z.string().trim().max(200).nullable().optional(),
  altTextBn: z.string().trim().max(200).nullable().optional(),
  isPrimary: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

export const reorderProductImagesSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.coerce.number().int().positive(),
        sortOrder: z.coerce.number().int().min(0).max(1000),
        isPrimary: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(50),
});

export const putSpecificationsSchema = z.object({
  specifications: z
    .array(
      z.object({
        specGroup: z
          .enum([
            'dimensions',
            'paper_material',
            'printing',
            'finishing',
            'artwork',
            'packaging',
            'general',
          ])
          .default('general'),
        specKey: z.string().trim().min(2).max(64).regex(codeRegex, 'Spec key must use lowercase letters, numbers, and underscores.'),
        specLabelEn: z.string().trim().min(1).max(120),
        specLabelBn: z.string().trim().min(1).max(120),
        specValueEn: z.string().trim().min(1).max(255),
        specValueBn: z.string().trim().min(1).max(255),
        unitId: z.coerce.number().int().positive().nullable().optional().default(null),
        isCustomerVisible: z.boolean().optional().default(true),
        sortOrder: z.coerce.number().int().optional().default(0),
      }),
    )
    .max(60),
});

export const putOptionsAndRulesSchema = z.object({
  options: z
    .array(
      z.object({
        optionCode: z.string().trim().min(2).max(64).regex(codeRegex, 'Option code must use lowercase letters, numbers, and underscores.'),
        nameEn: z.string().trim().min(1).max(120),
        nameBn: z.string().trim().min(1).max(120),
        inputType: z.enum([
          'select',
          'radio',
          'checkbox',
          'dimension',
          'number',
          'text',
          'quantity',
          'color',
        ]),
        isRequired: z.boolean().default(true),
        isActive: z.boolean().default(true),
        isCustomerVisible: z.boolean().default(true),
        isInternalOnly: z.boolean().default(false),
        defaultValue: z.string().trim().max(120).nullable().optional().default(null),
        minValue: z.coerce.number().nullable().optional().default(null),
        maxValue: z.coerce.number().nullable().optional().default(null),
        helpTextEn: z.string().trim().max(300).nullable().optional().default(null),
        helpTextBn: z.string().trim().max(300).nullable().optional().default(null),
        validationRules: z.record(z.string(), z.unknown()).nullable().optional().default(null),
        sortOrder: z.coerce.number().int().optional().default(0),
        values: z
          .array(
            z.object({
              valueCode: z.string().trim().min(1).max(64).regex(codeRegex, 'Value code must use lowercase letters, numbers, and underscores.'),
              labelEn: z.string().trim().min(1).max(120),
              labelBn: z.string().trim().min(1).max(120),
              isDefault: z.boolean().default(false),
              isActive: z.boolean().default(true),
              sortOrder: z.coerce.number().int().optional().default(0),
              pricingFactorCode: z.string().trim().max(64).nullable().optional().default(null),
              paperTypeId: z.coerce.number().int().positive().nullable().optional().default(null),
              finishingOptionId: z.coerce.number().int().positive().nullable().optional().default(null),
              metadata: z.record(z.string(), z.unknown()).nullable().optional().default(null),
            }),
          )
          .max(50)
          .default([]),
      }),
    )
    .max(40),
  optionRules: z
    .array(
      z.object({
        sourceOptionCode: z.string().trim().min(2).max(64).regex(codeRegex),
        operator: z.enum(['equals', 'not_equals', 'in']),
        triggerValues: z.array(z.string().trim().min(1).max(64)).min(1).max(20),
        targetOptionCode: z.string().trim().min(2).max(64).regex(codeRegex),
        ruleAction: z.enum(['show', 'hide', 'require', 'restrict_values', 'exclude_values']),
        allowedValues: z.array(z.string().trim().min(1).max(64)).max(50).nullable().optional().default(null),
        errorMessageEn: z.string().trim().max(255).nullable().optional().default(null),
        errorMessageBn: z.string().trim().max(255).nullable().optional().default(null),
        isActive: z.boolean().default(true),
        sortOrder: z.coerce.number().int().optional().default(0),
      }),
    )
    .max(80)
    .default([]),
});

export const createVariantSchema = z.object({
  variantSku: z.string().trim().min(2).max(80).regex(skuRegex),
  titleEn: z.string().trim().min(1).max(180),
  titleBn: z.string().trim().min(1).max(180),
  attributes: z.record(z.string(), z.string().trim().min(1).max(120)),
  imageId: z.coerce.number().int().positive().nullable().optional().default(null),
  minimumQuantity: z.coerce.number().int().min(1).max(10000000).nullable().optional().default(null),
  config: z.record(z.string(), z.unknown()).nullable().optional().default(null),
  pricingReferenceCode: z.string().trim().max(64).nullable().optional().default(null),
  inventoryItemId: z.coerce.number().int().positive().nullable().optional().default(null),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

export const updateVariantSchema = createVariantSchema.partial().extend({
  status: z.enum(['active', 'inactive', 'archived']).optional(),
});

export const generateVariantsSchema = z.object({
  combinations: z
    .array(
      z.object({
        variantSku: z.string().trim().min(2).max(80).regex(skuRegex),
        titleEn: z.string().trim().min(1).max(180),
        titleBn: z.string().trim().min(1).max(180),
        attributes: z.record(z.string(), z.string().trim().min(1).max(120)),
        minimumQuantity: z.coerce.number().int().min(1).max(10000000).nullable().optional().default(null),
        pricingReferenceCode: z.string().trim().max(64).nullable().optional().default(null),
      }),
    )
    .min(1)
    .max(60),
});

export const validateConfigurationBodySchema = z.object({
  quantity: z.coerce.number().int().min(1).max(100000000),
  selections: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()])).default({}),
});

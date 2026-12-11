import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export const categoryIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listCategoriesQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  status: z.enum(['all', 'active', 'inactive', 'archived']).optional().default('all'),
  parentId: z.coerce.number().int().positive().optional(),
});

export const createCategorySchema = z.object({
  parentId: z.number().int().positive().nullable().optional().default(null),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(slugRegex, 'Slug must use lowercase letters, numbers, and hyphens only.')
    .optional(),
  nameEn: z.string().trim().min(2).max(150),
  nameBn: z.string().trim().min(2).max(150),
  descriptionEn: z.string().trim().max(2000).nullable().optional().default(null),
  descriptionBn: z.string().trim().max(2000).nullable().optional().default(null),
  iconName: z
    .string()
    .trim()
    .max(64)
    .regex(/^[a-zA-Z0-9_-]*$/)
    .nullable()
    .optional()
    .default(null),
  sortOrder: z.coerce.number().int().min(-1000).max(100000).optional().default(0),
  isFeatured: z.boolean().optional().default(false),
  showInNav: z.boolean().optional().default(true),
  showInHome: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
  seoTitle: z.string().trim().max(180).nullable().optional().default(null),
  seoDescription: z.string().trim().max(320).nullable().optional().default(null),
});

export const updateCategorySchema = z.object({
  parentId: z.number().int().positive().nullable().optional(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(slugRegex, 'Slug must use lowercase letters, numbers, and hyphens only.')
    .optional(),
  nameEn: z.string().trim().min(2).max(150).optional(),
  nameBn: z.string().trim().min(2).max(150).optional(),
  descriptionEn: z.string().trim().max(2000).nullable().optional(),
  descriptionBn: z.string().trim().max(2000).nullable().optional(),
  iconName: z
    .string()
    .trim()
    .max(64)
    .regex(/^[a-zA-Z0-9_-]*$/)
    .nullable()
    .optional(),
  sortOrder: z.coerce.number().int().min(-1000).max(100000).optional(),
  isFeatured: z.boolean().optional(),
  showInNav: z.boolean().optional(),
  showInHome: z.boolean().optional(),
  isActive: z.boolean().optional(),
  seoTitle: z.string().trim().max(180).nullable().optional(),
  seoDescription: z.string().trim().max(320).nullable().optional(),
});

export const updateCategoryStatusSchema = z.object({
  isActive: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  showInNav: z.boolean().optional(),
  showInHome: z.boolean().optional(),
});

export const reorderCategoriesSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.number().int().positive(),
        sortOrder: z.number().int().min(-1000).max(100000),
        parentId: z.number().int().positive().nullable().optional(),
      }),
    )
    .min(1)
    .max(200),
});

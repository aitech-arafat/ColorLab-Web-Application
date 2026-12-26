import { z } from 'zod';

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const listSuppliersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  classificationId: z.coerce.number().int().positive().optional(),
  status: z.enum(['all', 'active', 'inactive', 'blocked']).default('all'),
  includeArchived: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2).max(180),
  companyName: z.string().trim().max(180).nullable().optional(),
  classificationId: z.coerce.number().int().positive().nullable().optional(),
  contactPerson: z.string().trim().max(150).nullable().optional(),
  phone: z.string().trim().min(5).max(30),
  altPhone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email().max(191).nullable().optional(),
  website: z.string().trim().max(255).nullable().optional(),
  taxRegNo: z.string().trim().max(80).nullable().optional(),
  bizRegNo: z.string().trim().max(80).nullable().optional(),
  paymentTerms: z.string().trim().max(120).nullable().optional(),
  creditLimit: z.coerce.number().min(0).nullable().optional(),
  leadTimeDays: z.coerce.number().int().min(0).max(365).nullable().optional(),
  preferredCurrency: z.string().trim().min(3).max(12).default('BDT'),
  suppliedCategories: z.array(z.string().trim().max(64)).optional(),
  openingBalance: z.coerce.number().default(0),
  status: z.enum(['active', 'inactive', 'blocked']).default('active'),
  notes: z.string().trim().max(2000).nullable().optional(),
  primaryAddress: z
    .object({
      addressLine1: z.string().trim().min(2).max(255),
      addressLine2: z.string().trim().max(255).nullable().optional(),
      cityDistrict: z.string().trim().min(2).max(100),
      postalCode: z.string().trim().max(20).nullable().optional(),
      country: z.string().trim().max(80).default('Bangladesh'),
    })
    .optional(),
});

export const updateSupplierSchema = createSupplierSchema.partial();

export const addContactSchema = z.object({
  contactName: z.string().trim().min(2).max(150),
  designation: z.string().trim().max(120).nullable().optional(),
  phone: z.string().trim().min(5).max(30),
  email: z.string().trim().email().max(191).nullable().optional(),
  whatsapp: z.string().trim().max(30).nullable().optional(),
  isPrimary: z.boolean().default(false),
  notes: z.string().trim().max(255).nullable().optional(),
});

export const addAddressSchema = z.object({
  addressLine1: z.string().trim().min(2).max(255),
  addressLine2: z.string().trim().max(255).nullable().optional(),
  cityDistrict: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().max(20).nullable().optional(),
  country: z.string().trim().max(80).default('Bangladesh'),
  isPrimary: z.boolean().default(false),
});

export const addSupplierItemSchema = z.object({
  inventoryItemId: z.coerce.number().int().positive(),
  supplierSku: z.string().trim().max(80).nullable().optional(),
  supplierItemName: z.string().trim().max(180).nullable().optional(),
  purchaseUnitId: z.coerce.number().int().positive().nullable().optional(),
  lastUnitPrice: z.coerce.number().min(0).nullable().optional(),
  minOrderQty: z.coerce.number().min(0).nullable().optional(),
  leadTimeDays: z.coerce.number().int().min(0).max(365).nullable().optional(),
  isPreferred: z.boolean().default(false),
  notes: z.string().trim().max(255).nullable().optional(),
});

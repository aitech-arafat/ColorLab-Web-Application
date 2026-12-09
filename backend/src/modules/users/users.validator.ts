import { z } from 'zod';
import { SYSTEM_ROLES } from '../../config/constants.js';

const roleKeyEnum = z.enum(SYSTEM_ROLES);

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  role: z.union([roleKeyEnum, z.literal('')]).optional().default(''),
  status: z
    .enum(['', 'pending_verification', 'active', 'suspended', 'locked'])
    .optional()
    .default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const userIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Invalid user ID.'),
});

export const createStaffUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(191),
    phone: z.string().trim().min(6).max(30).optional().nullable(),
    preferredLanguage: z.enum(['en', 'bn']).default('en'),
    roles: z.array(roleKeyEnum).min(1, 'At least one role must be assigned.'),
    employeeCode: z.string().trim().min(2).max(40).optional(),
    department: z.string().trim().max(100).optional().nullable(),
    designation: z.string().trim().max(100).optional().nullable(),
    joiningDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Joining date must be YYYY-MM-DD.')
      .optional()
      .nullable(),
    initialPassword: z.string().min(8).max(128).optional(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    phone: z.string().trim().min(6).max(30).optional().nullable(),
    preferredLanguage: z.enum(['en', 'bn']).optional(),
    department: z.string().trim().max(100).optional().nullable(),
    designation: z.string().trim().max(100).optional().nullable(),
    emergencyContact: z.string().trim().max(100).optional().nullable(),
    address: z.string().trim().max(255).optional().nullable(),
  })
  .strict();

export const updateUserStatusSchema = z
  .object({
    status: z.enum(['active', 'suspended', 'locked']),
    reason: z.string().trim().min(3, 'Please provide a brief reason for status change.').max(250),
  })
  .strict();

export const assignUserRolesSchema = z
  .object({
    roles: z.array(roleKeyEnum).min(1, 'At least one role is required.'),
  })
  .strict();

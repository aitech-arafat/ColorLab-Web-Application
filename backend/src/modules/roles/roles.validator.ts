import { z } from 'zod';

export const roleIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Invalid role ID.'),
});

export const updateRolePermissionsSchema = z
  .object({
    permissionKeys: z.array(z.string().trim().min(2).max(120)).min(0),
  })
  .strict();

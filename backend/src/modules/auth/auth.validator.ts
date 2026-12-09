import { z } from 'zod';

const emailSchema = z.string().trim().email('Please enter a valid email address.').max(191);
const phoneSchema = z
  .string()
  .trim()
  .min(6, 'Phone number is too short.')
  .max(30, 'Phone number is too long.');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(150),
    email: emailSchema,
    phone: phoneSchema,
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    preferredLanguage: z.enum(['en', 'bn']).default('en'),
    customerType: z.enum(['individual', 'business']).default('individual'),
    companyName: z.string().trim().max(191).optional().nullable(),
    acceptTerms: z.literal(true, {
      error: 'You must accept the Terms & Conditions and Privacy Policy.',
    }),
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(32, 'Invalid verification token.').max(256),
    mode: z.enum(['verify', 'email-change']).optional().default('verify'),
  })
  .strict();

export const resendVerificationSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Password is required.').max(128),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(32, 'Invalid reset token.').max(256),
    newPassword: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    mode: z.enum(['reset', 'invite']).optional().default('reset'),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
  })
  .strict();

export const reauthSchema = z
  .object({
    password: z.string().min(1, 'Password is required.').max(128),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(150).optional(),
    phone: phoneSchema.optional(),
    preferredLanguage: z.enum(['en', 'bn']).optional(),
    newEmail: emailSchema.optional(),
  })
  .strict();

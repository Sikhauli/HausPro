import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');
export const passwordSchema = z.string().min(8).regex(/[A-Z]/, 'Password needs an uppercase letter').regex(/[0-9]/, 'Password needs a number');
export const phoneSchema = z.string().regex(/^\+[1-9]\d{7,14}$/, 'Use E.164 format, e.g. +27821234567');

export const registerSchema = z.object({
  email: emailSchema,
  username: z.string().trim().min(3).max(20).regex(/^[a-zA-Z0-9_.-]+$/),
  phone: phoneSchema.optional(),
  password: passwordSchema,
  role: z.enum(['CLIENT', 'PRO']),
});

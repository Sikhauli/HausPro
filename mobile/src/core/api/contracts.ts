import { z } from 'zod';

export const RoleSchema = z.enum(['CLIENT', 'PRO', 'ADMIN']);
export const UserSchema = z.object({
  id: z.string(), email: z.string().email(), phone: z.string().nullable().optional(), username: z.string().nullable().optional(), role: RoleSchema,
  profile: z.object({ userId:z.string(), fullName:z.string().nullable().optional(), avatarUrl:z.string().nullable().optional(), verificationStatus:z.string(), skills:z.array(z.string()) }).nullable().optional(),
});
export const JobSchema = z.object({
  id:z.string(), clientId:z.string(), title:z.string(), description:z.string(), location:z.string().nullable().optional(), amountCents:z.number().nullable().optional(), currency:z.string(), status:z.string(), createdAt:z.string(), updatedAt:z.string(),
});
export const QuoteSchema = z.object({ id:z.string(), jobId:z.string(), proId:z.string(), amountCents:z.number().int().nonnegative(), currency:z.string(), message:z.string().nullable().optional(), status:z.string(), createdAt:z.string(), updatedAt:z.string() });
export const NotificationSchema = z.object({ id:z.string(), title:z.string(), body:z.string(), readAt:z.string().nullable().optional(), createdAt:z.string() });
export const VerificationSchema = z.object({ id:z.string(), userId:z.string(), status:z.string(), phoneVerified:z.boolean(), idAssetUrl:z.string().nullable().optional(), selfieAssetUrl:z.string().nullable().optional() });
export const PaginatedJobsSchema = z.object({ items:z.array(JobSchema), page:z.number(), pageSize:z.number(), total:z.number(), hasNextPage:z.boolean() });

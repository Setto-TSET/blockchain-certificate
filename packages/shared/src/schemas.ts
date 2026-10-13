import { z } from 'zod';
import { ERROR_CODES } from './errors.ts';

// Request bodies of MVP Edge Functions. `.strict()` rejects unknown keys so a
// client can never smuggle fields like `status` or `role` into a write.
const text = (max: number) => z.string().trim().min(1).max(max);

export const issueCertificateInput = z
  .object({
    institutionId: z.uuid(),
    recipientEmail: z.email(),
    activityName: text(200),
    description: z.string().trim().max(1000).optional(),
    expiresAt: z.iso.datetime().optional(),
    idempotencyKey: z.uuid(),
  })
  .strict();

export const revokeCertificateInput = z
  .object({ certificateId: z.uuid(), reason: text(500) })
  .strict();

export const verifyCertificateInput = z.union([
  z.object({ docHash: z.string().regex(/^[0-9a-f]{64}$/), turnstileToken: z.string().min(1) }).strict(),
  z.object({ certificateId: z.uuid(), turnstileToken: z.string().min(1) }).strict(),
]);

export const registerInstitutionInput = z
  .object({
    name: text(200),
    address: text(500),
    contactEmail: z.email(),
    website: z.url({ protocol: /^https?$/ }).optional(),
  })
  .strict();

export const approveInstitutionInput = z
  .object({
    institutionId: z.uuid(),
    decision: z.enum(['approve', 'reject']),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const retryChainTxInput = z.object({ chainTxId: z.uuid() }).strict();

export const errorResponse = z.object({ error: z.enum(ERROR_CODES) });

export type IssueCertificateInput = z.infer<typeof issueCertificateInput>;
export type RevokeCertificateInput = z.infer<typeof revokeCertificateInput>;
export type VerifyCertificateInput = z.infer<typeof verifyCertificateInput>;
export type RegisterInstitutionInput = z.infer<typeof registerInstitutionInput>;
export type ApproveInstitutionInput = z.infer<typeof approveInstitutionInput>;
export type RetryChainTxInput = z.infer<typeof retryChainTxInput>;
export type ErrorResponse = z.infer<typeof errorResponse>;

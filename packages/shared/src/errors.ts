// Every error code an Edge Function may return as `{ error: code }`.
// Adding a code here forces a matching Thai message in messages.ts (type-checked).
export const ERROR_CODES = [
  'unauthorized',
  'forbidden',
  'invalid_input',
  'not_found',
  'rate_limited',
  'captcha_failed',
  'reauth_required',
  'otp_invalid',
  'file_too_large',
  'file_type_not_allowed',
  'magic_bytes_mismatch',
  'issuer_not_approved',
  'institution_already_registered',
  'recipient_not_found',
  'duplicate_document',
  'already_revoked',
  'chain_tx_failed',
  'network_error',
  'internal_error',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

import { describe, expect, it } from 'vitest';
import {
  approveInstitutionInput,
  errorResponse,
  issueCertificateInput,
  registerInstitutionInput,
  revokeCertificateInput,
  verifyCertificateInput,
} from './schemas.ts';

const uuid = '3f1c2a4e-8b7d-4c1a-9e2f-5a6b7c8d9e0f';
const hash = 'a'.repeat(64);

describe('issueCertificateInput', () => {
  const ok = { institutionId: uuid, recipientEmail: 'a@b.co', activityName: 'อบรม', idempotencyKey: uuid };
  it('accepts a valid payload', () => expect(issueCertificateInput.safeParse(ok).success).toBe(true));
  it('rejects a bad email', () =>
    expect(issueCertificateInput.safeParse({ ...ok, recipientEmail: 'nope' }).success).toBe(false));
  it('rejects an empty activity name after trim', () =>
    expect(issueCertificateInput.safeParse({ ...ok, activityName: '   ' }).success).toBe(false));
  it('rejects unknown keys', () =>
    expect(issueCertificateInput.safeParse({ ...ok, status: 'verified' }).success).toBe(false));
});

describe('revokeCertificateInput', () => {
  it('requires a reason', () =>
    expect(revokeCertificateInput.safeParse({ certificateId: uuid, reason: '' }).success).toBe(false));
});

describe('verifyCertificateInput', () => {
  it('accepts a lowercase sha256 hash', () =>
    expect(verifyCertificateInput.safeParse({ docHash: hash, turnstileToken: 't' }).success).toBe(true));
  it('accepts a certificate id', () =>
    expect(verifyCertificateInput.safeParse({ certificateId: uuid, turnstileToken: 't' }).success).toBe(true));
  it('rejects a short hash', () =>
    expect(verifyCertificateInput.safeParse({ docHash: 'abc', turnstileToken: 't' }).success).toBe(false));
  it('requires a turnstile token', () =>
    expect(verifyCertificateInput.safeParse({ docHash: hash }).success).toBe(false));
});

describe('registerInstitutionInput', () => {
  const ok = { name: 'มทร.ล้านนา ตาก', address: 'ตาก', contactEmail: 'x@y.ac.th' };
  it('accepts without website', () => expect(registerInstitutionInput.safeParse(ok).success).toBe(true));
  it('accepts an https website', () =>
    expect(registerInstitutionInput.safeParse({ ...ok, website: 'https://rmutl.ac.th' }).success).toBe(true));
  it('rejects a javascript: website (XSS)', () =>
    expect(registerInstitutionInput.safeParse({ ...ok, website: 'javascript:alert(1)' }).success).toBe(false));
});

describe('approveInstitutionInput', () => {
  it('only allows approve or reject', () =>
    expect(approveInstitutionInput.safeParse({ institutionId: uuid, decision: 'maybe' }).success).toBe(false));
});

describe('errorResponse', () => {
  it('only allows known codes', () => {
    expect(errorResponse.safeParse({ error: 'forbidden' }).success).toBe(true);
    expect(errorResponse.safeParse({ error: 'stack trace here' }).success).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from './errors.ts';
import { MESSAGES, msgOf } from './messages.ts';

describe('MESSAGES', () => {
  it('has a Thai title and detail for every error code', () => {
    for (const code of ERROR_CODES) {
      expect(MESSAGES[code].title.length, code).toBeGreaterThan(0);
      expect(MESSAGES[code].detail.length, code).toBeGreaterThan(0);
    }
  });

  it('uses GLOSSARY terms only (no "เกียรติบัตร")', () => {
    const all = JSON.stringify(MESSAGES);
    expect(all).not.toContain('เกียรติบัตร');
  });

  it('never leaks technical words to users', () => {
    const all = JSON.stringify(MESSAGES).toLowerCase();
    for (const word of ['exception', 'stack', 'sql', 'jwt', 'rpc', 'null']) {
      expect(all, word).not.toContain(word);
    }
  });
});

describe('msgOf', () => {
  it('returns the catalog message for a known code', () => {
    expect(msgOf('rate_limited').title).toBe('ทำรายการถี่เกินไป');
  });

  it('falls back to a generic message that shows the code', () => {
    const m = msgOf('weird_code');
    expect(m.title).toBe('เกิดข้อผิดพลาด');
    expect(m.detail).toContain('weird_code');
  });

  it('does not resolve prototype keys', () => {
    expect(msgOf('constructor').title).toBe('เกิดข้อผิดพลาด');
  });

  it('handles undefined', () => {
    expect(msgOf(undefined).detail).toContain('unknown');
  });
});

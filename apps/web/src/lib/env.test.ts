import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const fakeJwt = (role: string) =>
  `x.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.y`;

describe('parseEnv', () => {
  it('accepts a URL and a publishable key', () => {
    expect(parseEnv({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc' }))
      .toEqual({ supabaseUrl: 'http://127.0.0.1:54321', supabaseAnonKey: 'sb_publishable_abc' });
  });

  it('accepts a legacy anon JWT', () => {
    expect(() => parseEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: fakeJwt('anon') })).not.toThrow();
  });

  it('throws when the URL is missing', () => {
    expect(() => parseEnv({ VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc' })).toThrow();
  });

  it('refuses a secret key (sb_secret_)', () => {
    expect(() => parseEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'sb_secret_abc' }))
      .toThrow(/secret/i);
  });

  it('refuses a service_role JWT', () => {
    expect(() => parseEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: fakeJwt('service_role') }))
      .toThrow(/secret/i);
  });
});

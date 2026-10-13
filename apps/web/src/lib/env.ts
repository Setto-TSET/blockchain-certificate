import { z } from 'zod';

const schema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_ANON_KEY: z.string().min(1),
});

// A key that can bypass RLS must never ship in the browser bundle.
function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown };
    return json.role === 'service_role';
  } catch {
    return false;
  }
}

export function parseEnv(raw: Record<string, unknown>) {
  const e = schema.parse(raw);
  if (isSecretKey(e.VITE_SUPABASE_ANON_KEY)) {
    throw new Error('VITE_SUPABASE_ANON_KEY is a secret key — use the anon/publishable key');
  }
  return { supabaseUrl: e.VITE_SUPABASE_URL, supabaseAnonKey: e.VITE_SUPABASE_ANON_KEY };
}

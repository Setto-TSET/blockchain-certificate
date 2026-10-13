import { createClient } from '@supabase/supabase-js';
import { parseEnv } from './env';

const env = parseEnv(import.meta.env);

// Only `services/` may import this (CLAUDE.md: components never call supabase directly).
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey);

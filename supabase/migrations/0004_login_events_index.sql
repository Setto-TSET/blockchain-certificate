-- 0004 login rate limit (D-024)
-- POST /api/login counts failed attempts per (email, ip) in the last 15 minutes before calling Supabase Auth.
create index login_events_failures_idx on public.login_events (email, ip, created_at desc) where success = false;

-- /me/settings (PROJECT_PLAN §8 settings, §10.1). Turning 2FA off must not be possible from a session that only has the
-- password step: the column was client-writable since 0002, so a stolen password could switch the second step off
-- straight through PostgREST. From now on two_factor_enabled is written only by apps/api `account-settings` (reauth +
-- forced-role check, service role). notify_email stays client-writable: it is a preference, and security alerts ignore it.
revoke update (two_factor_enabled) on public.profiles from authenticated;

-- Future objects in public start with no client privileges; each migration grants deliberately.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
-- PUBLIC's implicit EXECUTE is a global default, so it cannot be revoked per-schema.
alter default privileges for role postgres revoke execute on functions from public;

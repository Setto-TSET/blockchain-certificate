import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';

// The only way to create a super_admin (PROJECT_PLAN §10.2). Needs the service-role key,
// so it runs on a developer machine only — never in the web app or CI.
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.argv[2];

if (!url || !key || !email) {
  console.error('usage: pnpm seed:super-admin <email>   (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env)');
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false } });
const password = randomBytes(18).toString('base64url');

const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (error || !data.user) {
  console.error(`create user failed: ${error?.message}`);
  process.exit(1);
}

const { data: updated, error: roleError } = await admin
  .from('profiles')
  .update({ role: 'super_admin' })
  .eq('id', data.user.id)
  .select('id');
if (roleError || !updated?.length) {
  const reason = roleError?.message ?? 'no profile row matched';
  const { error: delError } = await admin.auth.admin.deleteUser(data.user.id);
  console.error(
    delError
      ? `set role failed (${reason}); user ${email} could NOT be removed (${delError.message}) � delete it manually`
      : `set role failed (${reason}); user removed`,
  );
  process.exit(1);
}

console.log(`super_admin created: ${email}`);
console.log(`password (shown once — store it in a password manager now): ${password}`);

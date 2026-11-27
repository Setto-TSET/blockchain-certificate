// Demo accounts on stage (D-036, way A): move a seed account (@certchain.test) to a real inbox so its 6-digit
// sign-in code can be read live, with TEST_OTP_BYPASS off. Keeps the account id, role, institution membership
// and certificates; changes the Auth email (confirmed) and profiles.email together.
//   pnpm -C apps/api demo:set-email <current-email> <new-email> --allow-remote
// Several demo accounts can share one Gmail inbox with + aliases (name+issuer@gmail.com, name+learner@gmail.com).
import { admin } from "../src/lib/auth";
import { need } from "../src/lib/env";

const [from, to] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

if (!from || !to || !EMAIL.test(from) || !EMAIL.test(to)) {
  console.error("usage: set-demo-email.ts <current-email> <new-email> --allow-remote");
  process.exit(1);
}
if (!/localhost|127\.0\.0\.1/.test(need("SUPABASE_URL")) && !process.argv.includes("--allow-remote")) {
  console.error("refusing to change a remote Supabase without --allow-remote");
  process.exit(1);
}

async function findUser(email: string) {
  const db = admin();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error("list users failed");
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
}

async function main() {
  const db = admin();
  const user = await findUser(from!);
  const already = await findUser(to!);
  // Rerun after a half-done change: Auth already has the new address, only the profile is left to sync.
  const target = user ?? already;
  if (!target) throw new Error(`no account with email ${from}`);
  if (user && already) throw new Error(`${to} already has an account; pick another address (a + alias works)`);

  if (user) {
    const auth = await db.auth.admin.updateUserById(user.id, { email: to!.toLowerCase(), email_confirm: true });
    if (auth.error) throw new Error("auth email update failed");
  }
  const profile = await db.from("profiles").update({ email: to!.toLowerCase() }).eq("id", target.id);
  if (profile.error) throw new Error("profile email update failed; run the same command again to retry");
  console.log(`updated ${target.id}: ${from} -> ${to}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : "failed");
  process.exitCode = 1;
});

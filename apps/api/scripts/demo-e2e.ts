// W2 checkpoint: approve → issue → verify ✅ → revoke → verify ❌ on Sepolia, in one run.
//   pnpm -C apps/api demo:e2e [--allow-remote]
// Calls the route handlers in-process with real Supabase / Pinata / Sepolia. Prints only public values.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin } from "../src/lib/auth";
import { scrub } from "../src/lib/chain";
import { need } from "../src/lib/env";

// Cloudflare's documented always-pass test secret: a script cannot solve a real challenge. Affects this process only.
process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";

if (!/localhost|127\.0\.0\.1/.test(need("SUPABASE_URL")) && !process.argv.includes("--allow-remote")) {
  console.error("refusing to run against a remote Supabase without --allow-remote");
  process.exit(1);
}

type Route = { POST: (r: Request) => Promise<Response> };
const routes: Record<string, () => Promise<Route>> = {
  "approve-institution": () => import("../src/routes/approve-institution"),
  "issue-certificate": () => import("../src/routes/issue-certificate"),
  "verify-certificate": () => import("../src/routes/verify-certificate"),
  "revoke-certificate": () => import("../src/routes/revoke-certificate"),
};

const db = admin();
const anon = createClient(need("SUPABASE_URL"), need("SUPABASE_ANON_KEY"), { auth: { persistSession: false } });

function must(error: unknown, what: string): void {
  if (error) throw new Error(`${what} failed`);
}

async function ensureUser(email: string): Promise<string> {
  const found = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (found.data) return found.data.id as string;
  const { data, error } = await db.auth.admin.createUser({
    email, email_confirm: true, user_metadata: { role: "educator", first_name: "ผู้ออก", last_name: "ทดสอบ", position: "ครู" },
  });
  if (error) throw new Error("create demo user failed");
  return data.user.id;
}

/** Fresh emailed-link session (amr magiclink, timestamp now) — satisfies otp + reauth. Dev/demo only. */
async function session(email: string): Promise<string> {
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) throw new Error("generateLink failed");
  const v = await anon.auth.verifyOtp({ type: "magiclink", token_hash: data.properties.hashed_token });
  if (v.error || !v.data.session) throw new Error("verifyOtp failed");
  return v.data.session.access_token;
}

async function call(path: string, token: string | null, body: unknown, extra: Record<string, string> = {}) {
  const load = routes[path];
  if (!load) throw new Error("unknown route");
  const mod = await load();
  const res = await mod.POST(new Request(`http://local/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra },
    body: JSON.stringify(body),
  }));
  const json = (await res.json()) as Record<string, unknown>;
  console.log(`${path.padEnd(22)} ${res.status} ${JSON.stringify(json)}`);
  return { status: res.status, json };
}

function check(ok: boolean, what: string) {
  if (!ok) throw new Error(`FAILED: ${what}`);
  console.log(`  ✔ ${what}`);
}

async function main() {
  const issuerEmail = "demo-issuer@certchain.test";
  const issuerId = await ensureUser(issuerEmail);
  const role = await db.from("profiles").update({ role: "institution_admin" }).eq("id", issuerId);
  must(role.error, "set demo issuer role");

  const inst = await db.from("institutions")
    .insert({ owner_id: issuerId, name: `สถาบันทดสอบ e2e ${new Date().toISOString().slice(0, 16)}`, address: "-", status: "pending" })
    .select("id").single();
  must(inst.error, "create institution");
  const instId = inst.data!.id as string;
  const member = await db.from("institution_members").insert({ institution_id: instId, user_id: issuerId, member_role: "owner", status: "active", joined_at: new Date().toISOString() });
  must(member.error, "add institution member");
  const vr = await db.from("verification_requests").insert({ institution_id: instId });
  must(vr.error, "create verification request");

  const staff = await session(need("SUPER_ADMIN_EMAIL"));
  const a = await call("approve-institution", staff, { institution_id: instId, approve: true });
  check(a.status === 200 && a.json.status === "approved", "institution approved on-chain");

  const issuer = await session(issuerEmail);
  const i = await call("issue-certificate", issuer, {
    institution_id: instId, recipient_name: "สมหญิง ใจดี", activity_name: "ค่ายทดสอบระบบ",
    student_email: `recipient-${Date.now()}@certchain.test`, idempotency_key: randomUUID(),
  });
  check(i.status === 201 && i.json.status === "unclaimed", "certificate issued (recipient has no account → unclaimed)");
  const certId = String(i.json.id);

  const v1 = await call("verify-certificate", null, { id: certId, turnstile: "XXXX.DUMMY.TOKEN.XXXX" });
  check(v1.json.status === "verified", "verify → verified ✅");

  const r = await call("revoke-certificate", issuer, { certificate_id: certId, reason: "ทดสอบการเพิกถอน" });
  check(r.status === 200 && r.json.status === "revoked", "certificate revoked on-chain");

  const v2 = await call("verify-certificate", null, { id: certId, turnstile: "XXXX.DUMMY.TOKEN.XXXX" });
  check(v2.json.status === "revoked", "verify → revoked ❌");

  const txs = await db.from("chain_txs").select("kind,tx_hash,gas_used,status").in("ref_id", [instId, certId]).order("created_at");
  must(txs.error, "read chain_txs");
  console.table(txs.data);
  console.log(`Etherscan: ${process.env.VITE_CHAIN_EXPLORER ?? "https://sepolia.etherscan.io"}/tx/<tx_hash>`);
}

main().catch((e: unknown) => {
  console.error(scrub(e instanceof Error ? e.message : String(e)));
  process.exit(1);
});

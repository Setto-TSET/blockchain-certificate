// Seed — idempotent; safe to run again.
//   pnpm -C apps/api seed          super_admin only (SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD)
//   pnpm -C apps/api seed --dev    + sample data (SEED_DEV_PASSWORD); local only unless --allow-remote
//   dev accounts use @certchain.test; with TEST_OTP_BYPASS they skip the emailed code (apps/api/src/lib/testOtp.ts)
import { createClient } from "@supabase/supabase-js";

const args = new Set(process.argv.slice(2));

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`missing env ${name}`);
  return value;
}

const url = need("SUPABASE_URL");
const admin = createClient(url, need("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Meta = {
  role: "learner" | "educator";
  first_name: string;
  last_name: string;
  education_level?: "secondary" | "higher";
  university?: string;
  position?: string;
};
type IdRow = { id: string };

async function ensureUser(email: string, password: string, meta: Meta): Promise<string> {
  const found = await admin.from("profiles").select("id").eq("email", email).maybeSingle<IdRow>();
  if (found.error) throw found.error;
  if (found.data) return found.data.id;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
  if (created.error) throw created.error;
  return created.data.user.id;
}

async function promote(id: string, role: "institution_admin" | "platform_admin" | "super_admin"): Promise<void> {
  const { error } = await admin.from("profiles").update({ role, two_factor_enabled: true }).eq("id", id);
  if (error) throw error;
}

async function ensureInstitution(name: string, ownerId: string, status: "approved" | "pending"): Promise<string> {
  const found = await admin.from("institutions").select("id").eq("name", name).maybeSingle<IdRow>();
  if (found.error) throw found.error;
  if (found.data) return found.data.id;
  const inserted = await admin
    .from("institutions")
    .insert({
      name,
      owner_id: ownerId,
      address: "กรุงเทพมหานคร",
      contact_email: "contact@certchain.test",
      status,
      approved_at: status === "approved" ? new Date().toISOString() : null,
    })
    .select("id")
    .single<IdRow>();
  if (inserted.error) throw inserted.error;
  if (status === "pending") {
    const request = await admin.from("verification_requests").insert({ institution_id: inserted.data.id });
    if (request.error) throw request.error;
  }
  return inserted.data.id;
}

async function addMember(institutionId: string, userId: string, memberRole: "owner" | "admin" | "issuer" | "member"): Promise<void> {
  const { error } = await admin.from("institution_members").upsert(
    { institution_id: institutionId, user_id: userId, member_role: memberRole, status: "active", joined_at: new Date().toISOString() },
    { onConflict: "institution_id,user_id" },
  );
  if (error) throw error;
}

async function seedDev(): Promise<void> {
  const host = new URL(url).hostname;
  if (!["127.0.0.1", "localhost"].includes(host) && !args.has("--allow-remote")) {
    throw new Error("--dev against a remote project needs --allow-remote");
  }
  const pw = need("SEED_DEV_PASSWORD");
  const mail = (user: string): string => `${user}@certchain.test`;
  const learnerSeed: [string, string, string, "secondary" | "higher"][] = [
    ["learner1", "ธนกร", "ศรีวัฒน์", "higher"],
    ["learner2", "พิมพ์ชนก", "วงศ์ใหญ่", "higher"],
    ["learner3", "ณัฐวุฒิ", "แก้วมณี", "higher"],
    ["learner4", "กมลชนก", "บุญมา", "secondary"],
    ["learner5", "ภูริภัทร", "ทองดี", "secondary"],
  ];
  const learners: string[] = [];
  for (const [user, first, last, level] of learnerSeed) {
    learners.push(await ensureUser(mail(user), pw, { role: "learner", first_name: first, last_name: last, education_level: level }));
  }
  const educatorSeed: [string, string, string, string][] = [
    ["educator1", "สมชาย", "ใจดี", "ผู้ช่วยศาสตราจารย์"],
    ["educator2", "วิไลวรรณ", "สุขสวัสดิ์", "อาจารย์"],
    ["educator3", "ประเสริฐ", "มั่นคง", "ครู"],
    ["educator4", "อรุณี", "ศรีสุข", "อาจารย์"],
  ];
  const educators: string[] = [];
  for (const [user, first, last, position] of educatorSeed) {
    educators.push(await ensureUser(mail(user), pw, { role: "educator", first_name: first, last_name: last, position }));
  }
  const [owner1, issuer1, owner2, admin1] = educators as [string, string, string, string];
  await promote(owner1, "institution_admin");
  await promote(owner2, "institution_admin");
  await promote(admin1, "institution_admin");
  const platformAdmin = await ensureUser(mail("platform1"), pw, { role: "learner", first_name: "ผู้ดูแล", last_name: "แพลตฟอร์ม" });
  await promote(platformAdmin, "platform_admin");
  const inst1 = await ensureInstitution("มหาวิทยาลัยตัวอย่าง", owner1, "approved");
  const inst2 = await ensureInstitution("วิทยาลัยเทคนิคตัวอย่าง", owner2, "pending");
  await addMember(inst1, owner1, "owner");
  await addMember(inst1, issuer1, "issuer");
  await addMember(inst1, admin1, "admin");
  for (const id of learners.slice(0, 3)) await addMember(inst1, id, "member");
  await addMember(inst2, owner2, "owner");
  console.log(`dev data ready: ${learners.length} learners, ${educators.length} educators, 1 platform admin, 2 institutions`);
}

async function main(): Promise<void> {
  const superId = await ensureUser(need("SUPER_ADMIN_EMAIL"), need("SUPER_ADMIN_PASSWORD"), {
    role: "learner",
    first_name: "ผู้ดูแลระบบ",
    last_name: "สูงสุด",
  });
  await promote(superId, "super_admin");
  console.log("super_admin ready");
  if (args.has("--dev")) await seedDev();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

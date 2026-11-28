import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./auth";
import { scrub } from "./chain";
import { certIssuedEmail, certRevokedEmail, institutionEmail, type EmailContent, type InstDecision } from "./emails";
import { sendMail, type SendMail } from "./mailer";

type NotifType = "cert_issued" | "cert_revoked" | "institution_approved" | "institution_rejected" | "institution_suspended" | "join_request" | "join_approved" | "join_rejected";
export type NewNotification = { user_id: string; type: NotifType; title: string; body: string | null; link: string };
export type NotifyCert = { id: string; student_id: string | null; student_email: string | null; activity_name: string; revoke_reason: string | null; institution: string };
export type NotifyInst = { id: string; name: string; status: "pending" | "approved" | "suspended"; approved_at: string | null };
export type Recipient = { email: string | null; notify_email: boolean };

export type NotifyStore = {
  cert(id: string): Promise<NotifyCert | null>;
  institution(id: string): Promise<NotifyInst | null>;
  /** Active owners and admins of the institution (GLOSSARY: เจ้าของบัญชีสถาบัน / ผู้ดูแลสถาบัน). */
  instAdmins(instId: string): Promise<string[]>;
  /** null for deleted or deactivated accounts: they get nothing. */
  recipient(userId: string): Promise<Recipient | null>;
  insert(n: NewNotification): Promise<string>;
  markEmailed(id: string): Promise<void>;
};

/** Called after a state change has been written. Never throws: a failed notification must not fail the request. */
export type Notifier = {
  certIssued(certId: string): Promise<void>;
  certRevoked(certId: string): Promise<void>;
  /** Reads the institution's current status: approved, rejected (suspended, never approved — D-030) or suspended. */
  institutionDecision(instId: string, reason?: string): Promise<void>;
  /** D-051: tells the institution's owners/admins that someone asked to join (in-app only). */
  joinRequested(instId: string): Promise<void>;
  /** D-051: tells the person whether the institution accepted their request (in-app only). */
  joinDecided(instId: string, userId: string, approved: boolean): Promise<void>;
};

export const silentNotifier: Notifier = {
  certIssued: async () => {}, certRevoked: async () => {}, institutionDecision: async () => {}, joinRequested: async () => {}, joinDecided: async () => {},
};

const decisionOf = (i: NotifyInst): InstDecision | null =>
  i.status === "approved" ? "approved" : i.status === "suspended" ? (i.approved_at ? "suspended" : "rejected") : null;
const INST_TYPE: Record<InstDecision, NotifType> = { approved: "institution_approved", rejected: "institution_rejected", suspended: "institution_suspended" };

export function notifier(s: NotifyStore = supabaseNotifyStore(), mail: SendMail = sendMail, appUrl = process.env.APP_URL ?? ""): Notifier {
  /** PROJECT_PLAN §11.3: in-app row, then email if the account allows it (profiles.notify_email). */
  async function toUser(n: NewNotification, email: EmailContent | null): Promise<void> {
    const r = await s.recipient(n.user_id);
    if (!r) return;
    const id = await s.insert(n);
    if (email && appUrl && r.notify_email && r.email && (await mail({ to: r.email, ...email }))) await s.markEmailed(id);
  }
  // No account yet (§12.4): email only, there is no user to attach an in-app row to.
  const toAddress = async (to: string | null, email: EmailContent) => {
    if (to && appUrl) await mail({ to, ...email });
  };
  const safe = (what: string, fn: () => Promise<void>) => fn().catch((e: unknown) => {
    console.error(`notify ${what} failed: ${scrub(e instanceof Error ? e.message : String(e))}`);
  });

  return {
    certIssued: (certId) => safe("cert_issued", async () => {
      const c = await s.cert(certId);
      if (!c) return;
      const data = { certId: c.id, activity: c.activity_name, institution: c.institution, hasAccount: !!c.student_id };
      if (!c.student_id) return toAddress(c.student_email, certIssuedEmail(appUrl, data));
      await toUser(
        { user_id: c.student_id, type: "cert_issued", title: "ได้รับเกียรติบัตรใหม่", body: `${c.institution}: ${c.activity_name}`, link: "/me/documents" },
        certIssuedEmail(appUrl, data),
      );
    }),
    certRevoked: (certId) => safe("cert_revoked", async () => {
      const c = await s.cert(certId);
      if (!c) return;
      const email = certRevokedEmail(appUrl, { certId: c.id, activity: c.activity_name, institution: c.institution, hasAccount: !!c.student_id, reason: c.revoke_reason });
      if (!c.student_id) return toAddress(c.student_email, email);
      await toUser({ user_id: c.student_id, type: "cert_revoked", title: "เกียรติบัตรถูกเพิกถอน", body: `${c.institution}: ${c.activity_name}`, link: "/me/documents" }, email);
    }),
    institutionDecision: (instId, reason) => safe("institution", async () => {
      const i = await s.institution(instId);
      const decision = i && decisionOf(i);
      if (!i || !decision) return;
      const title = { approved: "สถาบันได้รับอนุมัติแล้ว", rejected: "คำขอลงทะเบียนสถาบันไม่ได้รับอนุมัติ", suspended: "สถาบันถูกระงับ" }[decision];
      const email = institutionEmail(appUrl, { instId: i.id, name: i.name, decision, reason: reason ?? null });
      for (const userId of await s.instAdmins(i.id)) {
        await toUser({ user_id: userId, type: INST_TYPE[decision], title, body: i.name, link: `/institution/${i.id}/dashboard` }, email);
      }
    }),
    joinRequested: (instId) => safe("join_request", async () => {
      const i = await s.institution(instId);
      if (!i) return;
      for (const userId of await s.instAdmins(i.id)) {
        await toUser({ user_id: userId, type: "join_request", title: "มีคำขอเข้าร่วมสถาบันใหม่", body: i.name, link: `/institution/${i.id}/requests` }, null);
      }
    }),
    joinDecided: (instId, userId, approved) => safe("join_decision", async () => {
      const i = await s.institution(instId);
      if (!i) return;
      await toUser({
        user_id: userId, type: approved ? "join_approved" : "join_rejected",
        title: approved ? "สถาบันยืนยันคำขอเข้าร่วมแล้ว" : "คำขอเข้าร่วมสถาบันไม่ได้รับการยืนยัน",
        body: i.name, link: "/me/institutions",
      }, null);
    }),
  };
}

// Never include the PostgREST message: it can echo row data.
function fail(what: string): never {
  throw new Error(`${what} failed`);
}

type CertJoin = Omit<NotifyCert, "institution"> & { institutions: { name: string } | null };

export function supabaseNotifyStore(db: SupabaseClient = admin()): NotifyStore {
  return {
    async cert(id) {
      const { data, error } = await db.from("certificates")
        .select("id,student_id,student_email,activity_name,revoke_reason,institutions(name)").eq("id", id).maybeSingle();
      if (error) fail("certificates read");
      if (!data) return null;
      const { institutions, ...c } = data as unknown as CertJoin;
      return { ...c, institution: institutions?.name ?? "" };
    },
    async institution(id) {
      const { data, error } = await db.from("institutions").select("id,name,status,approved_at").eq("id", id).maybeSingle();
      if (error) fail("institutions read");
      return (data ?? null) as NotifyInst | null;
    },
    async instAdmins(instId) {
      const { data, error } = await db.from("institution_members").select("user_id")
        .eq("institution_id", instId).in("member_role", ["owner", "admin"]).eq("status", "active");
      if (error) fail("institution_members read");
      return ((data ?? []) as { user_id: string }[]).map((r) => r.user_id);
    },
    async recipient(userId) {
      const { data, error } = await db.from("profiles").select("email,notify_email,is_active,deleted_at").eq("id", userId).maybeSingle();
      if (error) fail("profiles read");
      const p = data as (Recipient & { is_active: boolean; deleted_at: string | null }) | null;
      return p && p.is_active && !p.deleted_at ? { email: p.email, notify_email: p.notify_email } : null;
    },
    async insert(n) {
      const { data, error } = await db.from("notifications").insert(n).select("id").single();
      if (error || !data) fail("notifications insert");
      return (data as { id: string }).id;
    },
    async markEmailed(id) {
      const { error } = await db.from("notifications").update({ email_sent: true }).eq("id", id);
      if (error) fail("notifications update");
    },
  };
}

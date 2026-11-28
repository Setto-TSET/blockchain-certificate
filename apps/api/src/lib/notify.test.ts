import { describe, expect, it, vi } from "vitest";
import type { Mail } from "./mailer";
import { notifier, supabaseNotifyStore, type NotifyCert, type NotifyInst, type NotifyStore, type Recipient } from "./notify";

const APP = "https://app.test";
const cert = (p: Partial<NotifyCert> = {}): NotifyCert => ({
  id: "c1", student_id: "u1", student_email: "s@x.test", activity_name: "ค่าย", revoke_reason: "ข้อมูลผิด", institution: "สถาบันก", ...p,
});

function setup(o: { cert?: NotifyCert | null; inst?: NotifyInst | null; admins?: string[]; who?: Record<string, Recipient | null>; mailOk?: boolean } = {}) {
  const log: unknown[][] = [];
  const mails: Mail[] = [];
  const s: NotifyStore = {
    cert: async () => (o.cert === undefined ? cert() : o.cert),
    institution: async () => o.inst ?? null,
    instAdmins: async () => o.admins ?? [],
    recipient: async (id) => (o.who && id in o.who ? o.who[id] : { email: `${id}@x.test`, notify_email: true }),
    insert: async (n) => { log.push(["insert", n]); return `n-${n.user_id}`; },
    markEmailed: async (id) => { log.push(["emailed", id]); },
  };
  const mail = vi.fn(async (m: Mail) => { mails.push(m); return o.mailOk ?? true; });
  return { n: notifier(s, mail, APP), log, mails, mail };
}

describe("notifier.certIssued", () => {
  it("account holder: in-app row, email to the account address, email_sent marked", async () => {
    const { n, log, mails } = setup();
    await n.certIssued("c1");
    expect(log[0]).toEqual(["insert", expect.objectContaining({ user_id: "u1", type: "cert_issued", link: "/me/documents" })]);
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe("u1@x.test");
    expect(mails[0].text).toContain(`${APP}/verify/c1`);
    expect(log).toContainEqual(["emailed", "n-u1"]);
  });
  it("no account yet: email to student_email with a sign-up link, no in-app row", async () => {
    const { n, log, mails } = setup({ cert: cert({ student_id: null }) });
    await n.certIssued("c1");
    expect(log).toEqual([]);
    expect(mails[0].to).toBe("s@x.test");
    expect(mails[0].text).toContain(`${APP}/register`);
  });
  it("notify_email off: in-app only", async () => {
    const { n, log, mail } = setup({ who: { u1: { email: "u1@x.test", notify_email: false } } });
    await n.certIssued("c1");
    expect(log).toHaveLength(1);
    expect(mail).not.toHaveBeenCalled();
  });
  it("deleted or deactivated account: nothing", async () => {
    const { n, log, mail } = setup({ who: { u1: null } });
    await n.certIssued("c1");
    expect(log).toEqual([]);
    expect(mail).not.toHaveBeenCalled();
  });
  it("failed send leaves email_sent false", async () => {
    const { n, log } = setup({ mailOk: false });
    await n.certIssued("c1");
    expect(log.some((l) => l[0] === "emailed")).toBe(false);
  });
  it("never throws: store errors are logged without the message detail", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const s = { cert: async () => { throw new Error("db down"); } } as unknown as NotifyStore;
    await expect(notifier(s, vi.fn(), APP).certIssued("c1")).resolves.toBeUndefined();
    expect(err).toHaveBeenCalledWith(expect.stringContaining("notify cert_issued failed"));
    err.mockRestore();
  });
  it("no APP_URL: in-app only (links would be broken)", async () => {
    const s = setup();
    const n = notifier({ ...({} as NotifyStore), cert: async () => cert(), recipient: async () => ({ email: "u1@x.test", notify_email: true }), insert: async () => "n1", markEmailed: async () => {} }, s.mail, "");
    await n.certIssued("c1");
    expect(s.mail).not.toHaveBeenCalled();
  });
});

describe("notifier.certRevoked", () => {
  it("includes the reason for the recipient", async () => {
    const { n, log, mails } = setup();
    await n.certRevoked("c1");
    expect(log[0]).toEqual(["insert", expect.objectContaining({ type: "cert_revoked" })]);
    expect(mails[0].text).toContain("เหตุผล: ข้อมูลผิด");
  });
  it("unknown certificate: nothing", async () => {
    const { n, log, mail } = setup({ cert: null });
    await n.certRevoked("c1");
    expect(log).toEqual([]);
    expect(mail).not.toHaveBeenCalled();
  });
});

describe("notifier.institutionDecision", () => {
  const inst = (p: Partial<NotifyInst>): NotifyInst => ({ id: "i1", name: "สถาบันก", status: "approved", approved_at: "2026-10-20T00:00:00Z", ...p });
  it("approved: every active owner/admin", async () => {
    const { n, log, mails } = setup({ inst: inst({}), admins: ["a1", "a2"] });
    await n.institutionDecision("i1");
    expect(log.filter((l) => l[0] === "insert").map((l) => (l[1] as { user_id: string; type: string }).type)).toEqual(["institution_approved", "institution_approved"]);
    expect(mails.map((m) => m.to)).toEqual(["a1@x.test", "a2@x.test"]);
  });
  it("suspended without approved_at is a rejection; with approved_at a suspension", async () => {
    const rej = setup({ inst: inst({ status: "suspended", approved_at: null }), admins: ["a1"] });
    await rej.n.institutionDecision("i1", "เอกสารไม่ครบ");
    expect(rej.log[0]).toEqual(["insert", expect.objectContaining({ type: "institution_rejected" })]);
    expect(rej.mails[0].text).toContain("เหตุผล: เอกสารไม่ครบ");
    const sus = setup({ inst: inst({ status: "suspended" }), admins: ["a1"] });
    await sus.n.institutionDecision("i1");
    expect(sus.log[0]).toEqual(["insert", expect.objectContaining({ type: "institution_suspended" })]);
  });
  it("pending: nothing", async () => {
    const { n, log } = setup({ inst: inst({ status: "pending" }), admins: ["a1"] });
    await n.institutionDecision("i1");
    expect(log).toEqual([]);
  });
});

describe("supabaseNotifyStore", () => {
  function db(result: { data: unknown; error: unknown }, seen: unknown[][] = []) {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "insert", "update", "eq", "in"]) q[m] = (...a: unknown[]) => { seen.push([m, ...a]); return q; };
    q.maybeSingle = async () => result;
    q.single = async () => result;
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok);
    return { from: (t: string) => { seen.push(["from", t]); return q; } };
  }
  it("recipient hides deleted and deactivated accounts", async () => {
    const r = (p: object) => supabaseNotifyStore(db({ data: { email: "a@x", notify_email: true, is_active: true, deleted_at: null, ...p }, error: null }) as never).recipient("u1");
    expect(await r({})).toEqual({ email: "a@x", notify_email: true });
    expect(await r({ is_active: false })).toBeNull();
    expect(await r({ deleted_at: "2026-10-01" })).toBeNull();
  });
  it("instAdmins asks for active owners and admins only", async () => {
    const seen: unknown[][] = [];
    expect(await supabaseNotifyStore(db({ data: [{ user_id: "a1" }], error: null }, seen) as never).instAdmins("i1")).toEqual(["a1"]);
    expect(seen).toContainEqual(["in", "member_role", ["owner", "admin"]]);
    expect(seen).toContainEqual(["eq", "status", "active"]);
  });
  it("cert flattens the institution name; errors never leak the message", async () => {
    const ok = supabaseNotifyStore(db({ data: { ...cert(), institution: undefined, institutions: { name: "สถาบันก" } }, error: null }) as never);
    expect(await ok.cert("c1")).toMatchObject({ id: "c1", institution: "สถาบันก" });
    const bad = supabaseNotifyStore(db({ data: null, error: { message: "secret detail" } }) as never);
    await expect(bad.cert("c1")).rejects.toThrow("certificates read failed");
  });
});

describe("notifier join requests (D-051)", () => {
  const inst: NotifyInst = { id: "i1", name: "สถาบันก", status: "approved", approved_at: "2026-10-20T00:00:00Z" };
  it("a new request reaches every owner/admin in-app, no email", async () => {
    const { n, log, mails } = setup({ inst, admins: ["a1", "a2"] });
    await n.joinRequested("i1");
    expect(log.map((l) => (l[1] as { type: string; link: string }))).toEqual([
      expect.objectContaining({ type: "join_request", link: "/institution/i1/requests" }),
      expect.objectContaining({ type: "join_request", link: "/institution/i1/requests" }),
    ]);
    expect(mails).toEqual([]);
  });
  it("the decision goes to the person who asked", async () => {
    const { n, log } = setup({ inst });
    await n.joinDecided("i1", "u1", true);
    await n.joinDecided("i1", "u1", false);
    expect(log.map((l) => (l[1] as { type: string; user_id: string }).type)).toEqual(["join_approved", "join_rejected"]);
  });
});

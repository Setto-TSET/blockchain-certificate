import { describe, expect, it } from "vitest";
import { supabaseStore } from "./store";
import { fakeStore } from "./testing";

describe("fakeStore", () => {
  it("is awaitable without triggering an unexpected-call error", async () => {
    await expect(Promise.resolve(fakeStore({}))).resolves.toBeDefined();
  });
  it("throws on calls the test did not expect", async () => {
    const s = fakeStore({ certById: async () => null });
    expect(await s.certById("x")).toBeNull();
    await expect(s.hasPendingTx("x")).rejects.toThrow("unexpected store call: hasPendingTx");
  });
});

// Minimal chainable fake of supabase-js for the methods with branches.
function db(result: { data: unknown; error: unknown }, seen: unknown[][] = []) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "eq", "ilike", "in", "is", "lt", "or", "order", "limit"]) {
    q[m] = (...a: unknown[]) => { seen.push([m, ...a]); return q; };
  }
  q.maybeSingle = async () => result;
  q.single = async () => result;
  q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result).then(ok, bad);
  return { from: (t: string) => { seen.push(["from", t]); return q; } };
}

describe("supabaseStore", () => {
  it("stalePendingCerts measures from issued_at (retry claim) when set, else created_at", async () => {
    const seen: unknown[][] = [];
    await supabaseStore(db({ data: [], error: null }, seen) as never).stalePendingCerts(900, 25);
    expect(seen).toContainEqual(["eq", "status", "pending"]);
    const or = seen.find((c) => c[0] === "or")?.[1] as string;
    expect(or).toMatch(/^issued_at\.lt\.(\S+?),and\(issued_at\.is\.null,created_at\.lt\.\1\)$/);
  });
  it("insertCert maps unique violation 23505 to duplicate", async () => {
    expect(await supabaseStore(db({ data: null, error: { code: "23505" } }) as never).insertCert({} as never)).toBe("duplicate");
  });
  it("insertCert throws on other errors without leaking the message", async () => {
    const s = supabaseStore(db({ data: null, error: { code: "42501", message: "secret detail" } }) as never);
    await expect(s.insertCert({} as never)).rejects.toThrow(/^certificates insert failed$/);
  });
  it("updateCert with from[] filters by status and reports whether a row changed", async () => {
    const seen: unknown[][] = [];
    const s = supabaseStore(db({ data: [{ id: "c1" }], error: null }, seen) as never);
    expect(await s.updateCert("c1", { status: "pending" }, ["failed"])).toBe(true);
    expect(seen).toContainEqual(["in", "status", ["failed"]]);
  });
  it("updateCert reports false when no row matched", async () => {
    expect(await supabaseStore(db({ data: [], error: null }) as never).updateCert("c1", { status: "pending" }, ["failed"])).toBe(false);
  });
  it("updateInstitution with from[] filters by status and reports whether a row changed", async () => {
    const seen: unknown[][] = [];
    const s = supabaseStore(db({ data: [{ id: "i1" }], error: null }, seen) as never);
    expect(await s.updateInstitution("i1", { status: "approved" }, ["pending"])).toBe(true);
    expect(seen).toContainEqual(["in", "status", ["pending"]]);
  });
  it("updateInstitution reports false when no row matched", async () => {
    expect(await supabaseStore(db({ data: [], error: null }) as never).updateInstitution("i1", { status: "approved" }, ["pending"])).toBe(false);
  });
  it("studentIdByEmail asks confirmed_profile_id (confirmed accounts only) and returns its id", async () => {
    const seen: unknown[][] = [];
    const rpc = async (...a: unknown[]) => { seen.push(a); return { data: "u1", error: null }; };
    expect(await supabaseStore({ rpc } as never).studentIdByEmail("a*b%c@x.th")).toBe("u1");
    expect(seen).toEqual([["confirmed_profile_id", { p_email: "a*b%c@x.th" }]]);
  });
  it("studentIdByEmail returns null when there is no confirmed match and throws without the message on error", async () => {
    expect(await supabaseStore({ rpc: async () => ({ data: null, error: null }) } as never).studentIdByEmail("a@x.th")).toBeNull();
    const bad = supabaseStore({ rpc: async () => ({ data: null, error: { message: "secret detail" } }) } as never);
    await expect(bad.studentIdByEmail("a@x.th")).rejects.toThrow("confirmed_profile_id failed");
  });
  it("claimInstWallet only sets a null wallet and returns the re-read address", async () => {
    const seen: unknown[][] = [];
    const s = supabaseStore(db({ data: { wallet_address: "0xabc" }, error: null }, seen) as never);
    expect(await s.claimInstWallet("i1", "0xdef")).toBe("0xabc");
    expect(seen).toContainEqual(["is", "wallet_address", null]);
  });
  it("releaseInstWallet clears only an approved institution, never the platform, and nothing while a transaction waits or went through since then", async () => {
    const seen: unknown[][] = [];
    await supabaseStore(db({ data: [], error: null }, seen) as never).releaseInstWallet("i1", "2026-12-28T00:00:00Z");
    // One confirmed before belongs to an earlier address or contract, so it does not count.
    expect(seen).toContainEqual(["or", "status.eq.pending,and(status.eq.confirmed,created_at.gte.2026-12-28T00:00:00Z)"]);
    expect(seen).toContainEqual(["update", { wallet_address: null }]);
    expect(seen).toContainEqual(["eq", "status", "approved"]);
    expect(seen).toContainEqual(["eq", "is_platform", false]);
    const kept: unknown[][] = [];
    await supabaseStore(db({ data: [{ id: "t1" }], error: null }, kept) as never).releaseInstWallet("i1", "2026-12-28T00:00:00Z");
    expect(kept.some(([m]) => m === "update")).toBe(false);
  });
  it("confirmedTxHash selects the latest confirmed tx for the ref and kind", async () => {
    const seen: unknown[][] = [];
    const s = supabaseStore(db({ data: [{ tx_hash: "0xprev" }], error: null }, seen) as never);
    expect(await s.confirmedTxHash("c1", "issue")).toBe("0xprev");
    expect(seen).toContainEqual(["eq", "status", "confirmed"]);
    expect(seen).toContainEqual(["eq", "kind", "issue"]);
    expect(seen).toContainEqual(["limit", 1]);
    expect(await supabaseStore(db({ data: [], error: null }) as never).confirmedTxHash("c1", "issue")).toBeNull();
    await expect(supabaseStore(db({ data: null, error: { message: "x" } }) as never).confirmedTxHash("c1", "issue")).rejects.toThrow(/^chain_txs read failed$/);
  });
  it("markTx only updates pending rows", async () => {
    const seen: unknown[][] = [];
    await supabaseStore(db({ data: null, error: null }, seen) as never).markTx("t1", { status: "confirmed" });
    expect(seen).toContainEqual(["eq", "status", "pending"]);
  });
  it("download returns null only for not-found, throws otherwise", async () => {
    const st = (error: unknown, data: unknown = null) => ({ storage: { from: () => ({ download: async () => ({ data, error }) }) } });
    expect(await supabaseStore(st({ statusCode: "404", message: "x" }) as never).download("p")).toBeNull();
    expect(await supabaseStore(st({ message: "Object not found" }) as never).download("p")).toBeNull();
    await expect(supabaseStore(st({ statusCode: "500", message: "boom" }) as never).download("p")).rejects.toThrow(/^storage download failed$/);
    const blob = { arrayBuffer: async () => new Uint8Array([1, 2]).buffer };
    expect(await supabaseStore(st(null, blob) as never).download("p")).toEqual(new Uint8Array([1, 2]));
  });
  it("publicCert hides recipient_name when visibility is false and exposes no ids/emails", async () => {
    const row = {
      id: "c1", cert_uid: "0x1", doc_hash: "ab", activity_name: "A", visibility: false, metadata: { recipient_name: "สมหญิง" },
      issued_at: null, expires_at: null, file_url: "i1/c1.pdf", file_deleted_at: null, tx_hash_issue: null, tx_hash_revoke: null,
      institutions: { name: "I", logo_url: null }, issuer: { first_name: "ครู", last_name: "ก" },
    };
    const seen: unknown[][] = [];
    const v = await supabaseStore(db({ data: row, error: null }, seen) as never).publicCert({ cert_uid: "0x1" });
    const sel = String(seen.find((c) => c[0] === "select")?.[1]);
    expect(sel).not.toMatch(/student|email|owner/);
    expect(v?.recipient_name).toBeNull();
    expect(v?.issued_by_name).toBe("ครู ก");
    expect(v?.file_url).toBe("i1/c1.pdf");
    const trashed = supabaseStore(db({ data: { ...row, file_deleted_at: "2026-11-01T00:00:00Z" }, error: null }) as never);
    expect((await trashed.publicCert({ cert_uid: "0x1" }))?.file_url).toBeNull(); // D-039
    expect(JSON.stringify(v)).not.toMatch(/student|email|owner|issued_by"/);
  });
});

import { describe, expect, it } from "vitest";
import { supabaseStore } from "./store";
import { fakeStore } from "./testing";

describe("fakeStore", () => {
  it("throws on calls the test did not expect", async () => {
    const s = fakeStore({ certById: async () => null });
    expect(await s.certById("x")).toBeNull();
    await expect(s.hasPendingTx("x")).rejects.toThrow("unexpected store call: hasPendingTx");
  });
});

// Minimal chainable fake of supabase-js for the methods with branches.
function db(result: { data: unknown; error: unknown }, seen: unknown[][] = []) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "eq", "ilike", "in", "is", "lt", "order", "limit"]) {
    q[m] = (...a: unknown[]) => { seen.push([m, ...a]); return q; };
  }
  q.maybeSingle = async () => result;
  q.single = async () => result;
  q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result).then(ok, bad);
  return { from: (t: string) => { seen.push(["from", t]); return q; } };
}

describe("supabaseStore", () => {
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
  it("studentIdByEmail escapes LIKE wildcards", async () => {
    const seen: unknown[][] = [];
    const s = supabaseStore(db({ data: { id: "u1" }, error: null }, seen) as never);
    expect(await s.studentIdByEmail("a_b%c@x.th")).toBe("u1");
    expect(seen).toContainEqual(["ilike", "email", "a\\_b\\%c@x.th"]);
  });
  it("publicCert hides recipient_name when visibility is false and exposes no ids/emails", async () => {
    const row = {
      id: "c1", cert_uid: "0x1", doc_hash: "ab", activity_name: "A", visibility: false, metadata: { recipient_name: "สมหญิง" },
      issued_at: null, expires_at: null, ipfs_cid: null, tx_hash_issue: null, tx_hash_revoke: null,
      institutions: { name: "I", logo_url: null }, issuer: { first_name: "ครู", last_name: "ก" },
    };
    const v = await supabaseStore(db({ data: row, error: null }) as never).publicCert({ cert_uid: "0x1" });
    expect(v?.recipient_name).toBeNull();
    expect(v?.issued_by_name).toBe("ครู ก");
    expect(JSON.stringify(v)).not.toMatch(/student|email|owner|issued_by"/);
  });
});

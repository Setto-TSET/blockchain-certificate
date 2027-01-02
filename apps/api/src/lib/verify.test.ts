import { beforeAll, describe, expect, it, vi } from "vitest";
import { sha256Hex } from "./crypto";
import { certUidOf, docHashOf, type Registry, type Verdict } from "./registry";
import type { PublicCert } from "./store";
import { openOriginal } from "./original";
import { fakeStore } from "./testing";
import { MAX_VERIFY_FILE, MAX_VERIFY_BATCH, verifyBatch, verifyCertificate, verifySchema } from "./verify";

const ID = "22222222-2222-4222-8222-222222222222";
const HASH = "ab".repeat(32);
const pub: PublicCert = {
  id: ID, cert_uid: certUidOf(ID), doc_hash: HASH, activity_name: "ค่าย", recipient_name: "สมหญิง",
  institution: { name: "โรงเรียน", logo_url: null }, issued_by_name: "ครู ก", issued_at: "2026-10-19T03:00:00Z",
  expires_at: null, file_url: `inst/${ID}.pdf`, tx_hash_issue: "0xtx", tx_hash_revoke: null,
};
beforeAll(() => { vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "k".repeat(40)); });
const onChain = (status: 0 | 1 | 2, docHash = docHashOf(HASH)): Verdict => ({
  status, cert: { docHash, studentIdHash: "0x" + "9".repeat(64), issuer: "0x" + "1".repeat(40), issuedAt: 1_760_000_000n, revoked: status === 2, revokedAt: 0n },
});
function deps(v: Verdict, cert: PublicCert | null = pub, seen: string[] = []) {
  const reg = {
    verify: async (u: string) => { seen.push(`uid:${u}`); return v; },
    verifyByHash: async (h: string) => { seen.push(`hash:${h}`); return v; },
  } as unknown as Registry;
  return { store: fakeStore({ publicCert: async () => cert }), reg, now: () => new Date("2026-10-20T00:00:00Z") };
}

describe("verifyCertificate", () => {
  it("by id: hashes the uuid to certUid and reads the chain", async () => {
    const seen: string[] = [];
    const r = await verifyCertificate({ id: ID }, deps(onChain(1), pub, seen));
    expect(seen).toEqual([`uid:${certUidOf(ID)}`]);
    expect(r.status).toBe("verified");
    expect(r.chain).toEqual({ issued_at: new Date(1_760_000_000_000).toISOString(), revoked: false, doc_hash: HASH });
    expect(r.certificate?.activity_name).toBe("ค่าย");
  });
  it("not on chain → unverified and no DB data even if a row exists", async () => {
    expect(await verifyCertificate({ id: ID }, deps(onChain(0)))).toEqual({ status: "unverified", chain: null, certificate: null });
  });
  it("chain revoked wins over DB", async () => {
    expect((await verifyCertificate({ id: ID }, deps(onChain(2)))).status).toBe("revoked");
  });
  it("expired when chain verified but expires_at has passed", async () => {
    expect((await verifyCertificate({ id: ID }, deps(onChain(1), { ...pub, expires_at: "2026-10-19T00:00:00Z" }))).status).toBe("expired");
  });
  it("hides DB data whose hash does not match the chain", async () => {
    const r = await verifyCertificate({ id: ID }, deps(onChain(1, docHashOf("cd".repeat(32)))));
    expect(r.status).toBe("verified");
    expect(r.certificate).toBeNull();
  });
  it("by file: sha256 of the bytes → verifyByHash", async () => {
    const file = new TextEncoder().encode("%PDF-1.7 x");
    const seen: string[] = [];
    await verifyCertificate({ file }, deps(onChain(1, docHashOf(sha256Hex(file))), { ...pub, doc_hash: sha256Hex(file) }, seen));
    expect(seen).toEqual([`hash:${docHashOf(sha256Hex(file))}`]);
  });
  it("rejects non-PDF and oversize files", async () => {
    await expect(verifyCertificate({ file: new TextEncoder().encode("PK zip") }, deps(onChain(1)))).rejects.toMatchObject({ code: "file_invalid" });
    const big = new Uint8Array(MAX_VERIFY_FILE + 1);
    big.set(new TextEncoder().encode("%PDF-"));
    await expect(verifyCertificate({ file: big }, deps(onChain(1)))).rejects.toMatchObject({ code: "file_invalid" });
  });
  it("never returns personal identifiers (no studentIdHash, ids or emails)", async () => {
    expect(JSON.stringify(await verifyCertificate({ id: ID }, deps(onChain(1))))).not.toMatch(/student|email|issued_by"|owner|9999/);
  });
  it("by doc_hash (hashed in the browser): verifyByHash without the file", async () => {
    const seen: string[] = [];
    const r = await verifyCertificate({ doc_hash: HASH.toUpperCase() }, deps(onChain(1), pub, seen));
    expect(seen).toEqual([`hash:${docHashOf(HASH)}`]);
    expect(r.status).toBe("verified");
  });
});

describe("codes stay with the owner's share link (D-081)", () => {
  const queries = [{ id: ID }, { cert_uid: certUidOf(ID) }, { doc_hash: HASH }];
  it("no answer carries the certificate id, certUid, tx hash, wallet or contract", async () => {
    const batch = await verifyBatch({ doc_hashes: [HASH], ids: [ID] }, deps(onChain(2), { ...pub, tx_hash_revoke: "0xrev" }));
    const single = await Promise.all(queries.map((q) => verifyCertificate(q, deps(onChain(1)))));
    const all = JSON.stringify([batch, single]);
    for (const code of [ID, certUidOf(ID), "0xtx", "0xrev", "0x" + "1".repeat(40), "contract", "inst/", "bafy"]) expect(all).not.toContain(code);
  });
  it("gives a ticket that opens the original for the blurred preview, but not when the owner hides the name or the file is in the trash", async () => {
    for (const q of queries) {
      const d = deps(onChain(1));
      const ticket = (await verifyCertificate(q, d)).certificate?.original_ticket;
      const store = fakeStore({ publicCert: async () => pub, download: async () => new Uint8Array([1]) });
      await expect(openOriginal({ doc_hash: HASH, ticket: ticket! }, { store, now: d.now })).resolves.toEqual(new Uint8Array([1]));
      expect((await verifyCertificate(q, deps(onChain(1), { ...pub, recipient_name: null }))).certificate?.original_ticket).toBeNull();
      expect((await verifyCertificate(q, deps(onChain(1), { ...pub, file_url: null }))).certificate?.original_ticket).toBeNull();
    }
  });
});

describe("verifyBatch", () => {
  it("answers every hash and id in the order given", async () => {
    const other = "cd".repeat(32);
    const reg = {
      verifyByHash: async (h: string) => (h === docHashOf(HASH) ? onChain(2) : onChain(0)),
      verify: async (u: string) => (u === certUidOf(ID) ? onChain(1) : onChain(0)),
    } as unknown as Registry;
    const d = { ...deps(onChain(1)), reg };
    const r = await verifyBatch({ doc_hashes: [other, HASH], ids: [ID] }, d);
    expect(r.hashes.map((x) => x.status)).toEqual(["unverified", "revoked"]);
    expect(r.ids.map((x) => x.status)).toEqual(["verified"]);
  });
});

describe("check log (D-083)", () => {
  const logged = (v: Verdict) => {
    const events: unknown[] = [];
    return { events, d: { ...deps(v), log: async (e: unknown[]) => { events.push(...e); } } };
  };
  it("records the certificate, how it was asked and the answer, nothing about who asked", async () => {
    const a = logged(onChain(2));
    await verifyCertificate({ id: ID }, a.d);
    expect(a.events).toEqual([{ certificate_id: ID, method: "code", status: "revoked" }]);
    const b = logged(onChain(0));
    await verifyCertificate({ doc_hash: HASH }, b.d);
    expect(b.events).toEqual([{ certificate_id: null, method: "file", status: "unverified" }]);
  });
  it("a modified copy (unknown hash + id from its QR code) counts once", async () => {
    const { events, d } = logged(onChain(1));
    const reg = { verifyByHash: async () => onChain(0), verify: async () => onChain(1) } as unknown as Registry;
    await verifyBatch({ doc_hashes: ["cd".repeat(32), "ef".repeat(32)], ids: [ID] }, { ...d, reg });
    expect(events).toEqual([{ certificate_id: null, method: "file", status: "unverified" }, { certificate_id: ID, method: "copy", status: "verified" }]);
  });
  it("still answers when the log cannot be written", async () => {
    const d = { ...deps(onChain(1)), log: async () => { throw new Error("db down"); } };
    expect((await verifyCertificate({ id: ID }, d)).status).toBe("verified");
  });
});

describe("verifySchema", () => {
  const t = { turnstile: "x" };
  it("accepts 1..MAX_VERIFY_BATCH hashes and ids in total", () => {
    expect(verifySchema.safeParse({ doc_hashes: [HASH], ids: [], ...t }).success).toBe(true);
    expect(verifySchema.safeParse({ doc_hashes: [], ids: [ID], ...t }).success).toBe(true);
    expect(verifySchema.safeParse({ doc_hashes: Array(MAX_VERIFY_BATCH - 1).fill(HASH), ids: [ID], ...t }).success).toBe(true);
  });
  it("rejects empty, too many, malformed, and extra fields", () => {
    for (const bad of [
      { doc_hashes: [], ids: [], ...t },
      { doc_hashes: Array(MAX_VERIFY_BATCH).fill(HASH), ids: [ID], ...t },
      { doc_hashes: ["xyz"], ids: [], ...t },
      { doc_hashes: [], ids: ["not-a-uuid"], ...t },
      { doc_hashes: [HASH], ids: [], status: "verified", ...t },
      { doc_hashes: [HASH], ids: [] },
    ]) expect(verifySchema.safeParse(bad).success).toBe(false);
  });
});

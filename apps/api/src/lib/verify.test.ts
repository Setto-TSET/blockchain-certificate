import { describe, expect, it } from "vitest";
import { sha256Hex } from "./crypto";
import { certUidOf, docHashOf, type Registry, type Verdict } from "./registry";
import type { PublicCert } from "./store";
import { fakeStore } from "./testing";
import { MAX_VERIFY_FILE, verifyCertificate } from "./verify";

const ID = "22222222-2222-4222-8222-222222222222";
const HASH = "ab".repeat(32);
const pub: PublicCert = {
  id: ID, cert_uid: certUidOf(ID), doc_hash: HASH, activity_name: "ค่าย", recipient_name: "สมหญิง",
  institution: { name: "โรงเรียน", logo_url: null }, issued_by_name: "ครู ก", issued_at: "2026-10-19T03:00:00Z",
  expires_at: null, ipfs_cid: "bafy", tx_hash_issue: "0xtx", tx_hash_revoke: null,
};
const onChain = (status: 0 | 1 | 2, docHash = docHashOf(HASH)): Verdict => ({
  status, cert: { docHash, studentIdHash: "0x" + "9".repeat(64), issuer: "0x" + "1".repeat(40), issuedAt: 1_760_000_000n, revoked: status === 2, revokedAt: 0n, ipfsCid: "bafy" },
});
function deps(v: Verdict, cert: PublicCert | null = pub, seen: string[] = []) {
  const reg = {
    verify: async (u: string) => { seen.push(`uid:${u}`); return v; },
    verifyByHash: async (h: string) => { seen.push(`hash:${h}`); return v; },
  } as unknown as Registry;
  return { store: fakeStore({ publicCert: async () => cert }), reg, now: () => new Date("2026-10-20T00:00:00Z"), contract: "0xC" };
}

describe("verifyCertificate", () => {
  it("by id: hashes the uuid to certUid and reads the chain", async () => {
    const seen: string[] = [];
    const r = await verifyCertificate({ id: ID }, deps(onChain(1), pub, seen));
    expect(seen).toEqual([`uid:${certUidOf(ID)}`]);
    expect(r.status).toBe("verified");
    expect(r.chain).toEqual({ issuer: "0x" + "1".repeat(40), issued_at: new Date(1_760_000_000_000).toISOString(), revoked: false, ipfs_cid: "bafy", contract_address: "0xC" });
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
});

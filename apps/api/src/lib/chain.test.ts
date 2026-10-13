import { afterEach, describe, expect, it, vi } from "vitest";
import { reserveNonce, scrub, sendTx, type TxDb } from "./chain";
import type { RpcDb } from "./guards";

afterEach(() => vi.unstubAllEnvs());

type Row = Record<string, unknown>;
function fakeDb() {
  const rows: Row[] = [];
  const db = {
    rows,
    rpc: async () => ({ data: 7, error: null }),
    from: () => ({
      insert: (r: Row) => ({
        select: () => ({ single: async () => { const row = { id: "tx1", ...r }; rows.push(row); return { data: row, error: null }; } }),
      }),
      update: (patch: Row) => ({ eq: async () => { Object.assign(rows[0]!, patch); return { error: null }; } }),
    }),
  };
  return db as unknown as TxDb & { rows: Row[] };
}

describe("reserveNonce", () => {
  it("returns the reserved nonce", async () => {
    expect(await reserveNonce({ rpc: async () => ({ data: 3, error: null }) } as unknown as RpcDb)).toBe(3);
  });
  it("throws when system_wallet_state is not initialised (null)", async () => {
    await expect(reserveNonce({ rpc: async () => ({ data: null, error: null }) } as unknown as RpcDb))
      .rejects.toThrow("system_wallet_state not initialised");
  });
});

describe("sendTx", () => {
  it("records pending → confirmed with hash and gas", async () => {
    const db = fakeDb();
    const r = await sendTx("issue", "cert-1", async (nonce) => {
      expect(nonce).toBe(7);
      return { hash: "0xabc", wait: async () => ({ status: 1, gasUsed: 21000n }) };
    }, db);
    expect(r).toEqual({ txHash: "0xabc", gasUsed: 21000n });
    expect(db.rows[0]).toMatchObject({ kind: "issue", ref_id: "cert-1", nonce: 7, status: "confirmed", tx_hash: "0xabc", gas_used: 21000 });
  });
  it("marks failed when the receipt status is 0", async () => {
    const db = fakeDb();
    await expect(sendTx("issue", "cert-1", async () => ({ hash: "0xdef", wait: async () => ({ status: 0, gasUsed: 1n }) }), db))
      .rejects.toThrow("transaction reverted");
    expect(db.rows[0]).toMatchObject({ status: "failed" });
  });
  it("marks failed and scrubs secrets when sending throws", async () => {
    vi.stubEnv("SEPOLIA_RPC_URL", "https://eth-sepolia.g.alchemy.com/v2/SECRETKEY");
    const db = fakeDb();
    await expect(sendTx("revoke", "cert-2", async () => {
      throw new Error("could not reach https://eth-sepolia.g.alchemy.com/v2/SECRETKEY");
    }, db)).rejects.toThrow();
    expect(db.rows[0]!.status).toBe("failed");
    expect(String(db.rows[0]!.error)).not.toContain("SECRETKEY");
  });
});

describe("scrub", () => {
  it("removes the RPC URL and JWT-looking strings", () => {
    vi.stubEnv("SEPOLIA_RPC_URL", "https://rpc.example/KEY123");
    expect(scrub("fail at https://rpc.example/KEY123 with eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc"))
      .toBe("fail at [rpc] with [jwt]");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { reserveNonce, scrub, sendTx, type TxDb, type TxLike, type TxOverrides, type TxPlan } from "./chain";
import { ApiError } from "./handler";
import type { RpcDb } from "./guards";

afterEach(() => vi.unstubAllEnvs());

type Row = Record<string, unknown>;
function fakeDb() {
  const rows: Row[] = [];
  const rpc = vi.fn(async () => ({ data: 7, error: null }));
  const db = {
    rows,
    rpc,
    from: () => ({
      insert: (r: Row) => ({
        select: () => ({ single: async () => { const row = { id: "tx1", ...r }; rows.push(row); return { data: row, error: null }; } }),
      }),
      update: (patch: Row) => ({ eq: async () => { Object.assign(rows[0]!, patch); return { error: null }; } }),
    }),
  };
  return db as unknown as TxDb & { rows: Row[]; rpc: typeof rpc };
}
const okTx = (status = 1): TxLike => ({ hash: "0xabc", wait: async () => ({ status, gasUsed: 21000n }) });
const plan = (send: TxPlan["send"], preflight: TxPlan["preflight"] = async () => 100000n): TxPlan => ({ preflight, send });

describe("reserveNonce", () => {
  it("catches up to the chain's pending nonce when given one (0022)", async () => {
    const calls: unknown[][] = [];
    const db = { rpc: async (...a: unknown[]) => { calls.push(a); return { data: 9, error: null }; } } as unknown as RpcDb;
    expect(await reserveNonce(db, 9)).toBe(9);
    expect(calls[0]).toEqual(["reserve_nonce_at_least", { p_min: 9 }]);
    await reserveNonce(db, null);
    expect(calls[1]).toEqual(["reserve_nonce"]);
  });
  it("returns the reserved nonce", async () => {
    expect(await reserveNonce({ rpc: async () => ({ data: 3, error: null }) } as unknown as RpcDb)).toBe(3);
  });
  it("throws when system_wallet_state is not initialised (null)", async () => {
    await expect(reserveNonce({ rpc: async () => ({ data: null, error: null }) } as unknown as RpcDb))
      .rejects.toThrow("system_wallet_state not initialised");
  });
});

describe("sendTx", () => {
  it("happy path: passes nonce and 1.2x gas to send, records confirmed", async () => {
    const db = fakeDb();
    let seen: TxOverrides | undefined;
    const r = await sendTx("issue", "cert-1", plan(async (o) => { seen = o; return okTx(); }), db);
    expect(seen).toEqual({ nonce: 7, gasLimit: 120000n });
    expect(r).toEqual({ txHash: "0xabc", gasUsed: 21000n });
    expect(db.rows[0]).toMatchObject({ kind: "issue", ref_id: "cert-1", nonce: 7, status: "confirmed", tx_hash: "0xabc", gas_used: 21000 });
  });
  it("preflight failure burns no nonce and marks the row failed", async () => {
    const db = fakeDb();
    const send = vi.fn();
    await expect(sendTx("issue", "c", plan(send, async () => { throw new Error("revert: duplicate"); }), db)).rejects.toThrow("duplicate");
    expect(db.rpc).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(db.rows[0]).toMatchObject({ status: "failed", nonce: null });
  });
  it("send failure fills the nonce gap and scrubs the error", async () => {
    vi.stubEnv("SEPOLIA_RPC_URL", "https://eth-sepolia.g.alchemy.com/v2/SECRETKEY");
    const db = fakeDb();
    const fillGap = vi.fn(async () => {});
    await expect(sendTx("revoke", "c", plan(async () => { throw new Error("could not reach https://eth-sepolia.g.alchemy.com/v2/SECRETKEY"); }), db, { fillGap }))
      .rejects.toThrow();
    expect(fillGap).toHaveBeenCalledWith(7);
    expect(db.rows[0]!.status).toBe("failed");
    expect(String(db.rows[0]!.error)).toContain("gap filled");
    expect(String(db.rows[0]!.error)).not.toContain("SECRETKEY");
  });
  it("keeps the row pending when the gap fill also fails (original may be in flight)", async () => {
    const db = fakeDb();
    const p = sendTx("issue", "c", plan(async () => { throw new Error("already known"); }), db, { fillGap: async () => { throw new Error("no"); } });
    await expect(p).rejects.toMatchObject({ status: 503, code: "chain_pending" });
    expect(db.rows[0]).toMatchObject({ status: "pending", nonce: 7, attempts: 1 });
    expect(String(db.rows[0]!.error)).toContain("reconcile by nonce");
  });
  it("marks failed when reserveNonce throws", async () => {
    const db = fakeDb();
    db.rpc.mockRejectedValueOnce(new Error("db down"));
    await expect(sendTx("issue", "c", plan(vi.fn()), db)).rejects.toThrow("db down");
    expect(db.rows[0]).toMatchObject({ status: "failed" });
  });
  it("fills the nonce and does not send when the nonce write fails", async () => {
    const db = fakeDb();
    const from = db.from.bind(db);
    let n = 0;
    db.from = (() => {
      const q = (from as unknown as (t: string) => { update: (p: Row) => unknown })("chain_txs");
      const upd = q.update;
      q.update = (patch: Row) => (++n === 1 ? { eq: async () => ({ error: { message: "x" } }) } : upd(patch));
      return q;
    }) as unknown as typeof db.from;
    const send = vi.fn();
    const fillGap = vi.fn(async () => {});
    await expect(sendTx("issue", "c", plan(send), db, { fillGap })).rejects.toThrow("nonce write failed");
    expect(send).not.toHaveBeenCalled();
    expect(fillGap).toHaveBeenCalledWith(7);
  });
  it("throws chain_pending when the tx_hash write fails after broadcast", async () => {
    const db = fakeDb();
    const from = db.from.bind(db);
    let n = 0;
    db.from = (() => {
      const q = (from as unknown as (t: string) => { update: (p: Row) => unknown })("chain_txs");
      const upd = q.update;
      q.update = (patch: Row) => (++n === 2 ? { eq: async () => ({ error: { message: "x" } }) } : upd(patch));
      return q;
    }) as unknown as typeof db.from;
    await expect(sendTx("issue", "c", plan(async () => okTx()), db)).rejects.toMatchObject({ status: 503, code: "chain_pending" });
  });
  it("keeps the row pending on a null receipt", async () => {
    const db = fakeDb();
    await expect(sendTx("issue", "c", plan(async () => ({ hash: "0xabc", wait: async () => null })), db))
      .rejects.toMatchObject({ status: 503, code: "chain_pending" });
    expect(db.rows[0]).toMatchObject({ status: "pending", attempts: 1 });
  });
  it("marks failed when the receipt status is 0", async () => {
    const db = fakeDb();
    await expect(sendTx("issue", "c", plan(async () => okTx(0)), db)).rejects.toThrow("transaction reverted");
    expect(db.rows[0]).toMatchObject({ status: "failed" });
  });
  it("marks failed on CALL_EXCEPTION with a receipt", async () => {
    const db = fakeDb();
    const err = Object.assign(new Error("execution reverted"), { code: "CALL_EXCEPTION", receipt: { status: 0 } });
    await expect(sendTx("issue", "c", plan(async () => ({ hash: "0xabc", wait: async () => { throw err; } })), db)).rejects.toBe(err);
    expect(db.rows[0]).toMatchObject({ status: "failed" });
  });
  it("keeps the row pending and throws chain_pending on a wait timeout", async () => {
    const db = fakeDb();
    const p = sendTx("issue", "c", plan(async () => ({ hash: "0xabc", wait: async () => { throw new Error("timeout"); } })), db);
    await expect(p).rejects.toBeInstanceOf(ApiError);
    await expect(p).rejects.toMatchObject({ status: 503, code: "chain_pending" });
    expect(db.rows[0]).toMatchObject({ status: "pending", attempts: 1, tx_hash: "0xabc" });
  });
});

describe("scrub", () => {
  it.each([
    ["SEPOLIA_RPC_URL", "rpcsecretvalue"],
    ["SYSTEM_WALLET_PRIVATE_KEY", "0x" + "ab".repeat(32)],
    ["PINATA_JWT", "pinatasecret"],
    ["SUPABASE_SERVICE_ROLE_KEY", "servicerolesecret"],
    ["WALLET_ENC_KEY", "cd".repeat(32)],
  ])("removes %s", (name, value) => {
    vi.stubEnv(name, ` ${value} `);
    expect(scrub(`fail ${value} end`)).not.toContain(value);
  });
  it("removes the private key without its 0x prefix", () => {
    const k = "0x" + "ab".repeat(32);
    vi.stubEnv("SYSTEM_WALLET_PRIVATE_KEY", k);
    expect(scrub(`bad key ${k.slice(2)}`)).not.toContain("ab".repeat(32));
  });
  it("removes URLs", () => expect(scrub("at https://rpc.example/x?y=1 now")).toBe("at [url] now"));
  it("removes provider path keys", () => expect(scrub("path /v2/abcdefghijklmnop1234")).toBe("path /[key]"));
  it("removes JWTs", () => expect(scrub("t eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc")).toBe("t [jwt]"));
  it("removes sb_secret keys", () => expect(scrub("k sb_secret_abc-123")).toBe("k [secret]"));
  it("keeps tx hashes", () => {
    const h = "0x" + "12".repeat(32);
    expect(scrub(`tx ${h}`)).toBe(`tx ${h}`);
  });
});

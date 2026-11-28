import { describe, expect, it } from "vitest";
import { walletHistory, type ExplorerTx, type WalletHistoryDeps } from "./walletHistory";

const ME = "0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13";
const tx = (p: Partial<ExplorerTx>): ExplorerTx => ({ hash: "0xa", timeStamp: "1795792428", from: "0xfaucet", to: ME.toLowerCase(), value: "0", gasUsed: "21000", gasPrice: "15", isError: "0", ...p });
const deps = (normal: ExplorerTx[], internal: ExplorerTx[] = [], over: Partial<WalletHistoryDeps> = {}): WalletHistoryDeps => ({
  address: () => ME, balanceWei: async () => 87_435_293_965_542_132n,
  transactions: async () => ({ normal, internal }), kindsByHash: async () => new Map([["0xb", "issue"]]), ...over,
});

describe("walletHistory", () => {
  it("splits deposits and payments, charges gas only on our sends, names each send from chain_txs", async () => {
    const r = await walletHistory(deps([
      tx({ hash: "0xA", value: "50000000000000000" }),
      tx({ hash: "0xB", from: ME.toLowerCase(), to: "0xcontract", value: "0", gasUsed: "141942", gasPrice: "1000000000", timeStamp: "1795700000" }),
    ]));
    expect(r.balance_eth).toBe("0.087435293965542132");
    expect(r.in_eth).toBe("0.05");
    expect(r.fees_eth).toBe("0.000141942");
    expect(r.out_eth).toBe("0.000141942");
    expect(r.entries.map((e) => [e.direction, e.purpose])).toEqual([["in", "deposit"], ["out", "issue"]]);
    expect(r.entries[0]).toMatchObject({ counterparty: "0xfaucet", fee_eth: "0.0" });
  });
  it("counts internal deposits (faucets that pay through a contract) and drops failed values but keeps their gas", async () => {
    const r = await walletHistory(deps(
      [tx({ hash: "0xC", from: ME.toLowerCase(), to: "0xx", value: "5", isError: "1", gasUsed: "10", gasPrice: "2" })],
      [tx({ hash: "0xD", value: "1000" })],
    ));
    expect(r.in_eth).toBe("0.000000000000001");
    expect(r.out_eth).toBe("0.00000000000000002");
    expect(r.entries.find((e) => e.hash === "0xC")).toMatchObject({ ok: false, value_eth: "0.0" });
  });
  it("falls back to the contract method, contract creation or a plain transfer when chain_txs has no row", async () => {
    const out = (p: Partial<ExplorerTx>) => tx({ from: ME.toLowerCase(), to: "0xc", ...p });
    const r = await walletHistory(deps([
      out({ hash: "0x1", methodId: "0xc6cbc52a" }), out({ hash: "0x2", to: "" }), out({ hash: "0x3", methodId: "0x", value: "9" }), out({ hash: "0x4", methodId: "0xdeadbeef" }),
    ]));
    expect(Object.fromEntries(r.entries.map((e) => [e.hash, e.purpose]))).toEqual({ "0x1": "revoke", "0x2": "deploy", "0x3": "transfer", "0x4": null });
  });
  it("filters by time and reports the explorer being down instead of failing", async () => {
    const recent = await walletHistory(deps([tx({ timeStamp: "100" }), tx({ hash: "0xE", timeStamp: "1795792428", value: "7" })]), { since: new Date(1_000_000) });
    expect(recent.entries.map((e) => e.hash)).toEqual(["0xE"]);
    const down = await walletHistory(deps([], [], { transactions: async () => { throw new Error("503"); } }));
    expect(down).toMatchObject({ source_ok: false, entries: [], balance_eth: "0.087435293965542132" });
  });
});

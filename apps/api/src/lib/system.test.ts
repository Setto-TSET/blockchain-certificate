import { describe, expect, it } from "vitest";
import { exportSchema, recordExport, systemStatus, type SystemProbe } from "./system";

const probe = (o: Partial<SystemProbe> = {}): SystemProbe => ({
  contractAddress: () => "0xC",
  walletAddress: () => "0xW",
  blockNumber: async () => 123,
  balanceWei: async () => 10n ** 17n, // 0.1 ETH
  gasPriceWei: async () => 10n ** 9n, // 1 gwei
  ipfsReachable: async () => true,
  ...o,
});

describe("systemStatus", () => {
  it("reports balance, block and how many issues the balance covers", async () => {
    const s = await systemStatus(probe(), new Date("2026-11-27T00:00:00Z"));
    expect(s).toMatchObject({ contract_address: "0xC", wallet_address: "0xW", balance_eth: "0.1", block: 123, issues_left: 212, chain: { ok: true }, ipfs: { ok: true } });
  });
  it("marks a failing dependency without throwing", async () => {
    const s = await systemStatus(probe({ blockNumber: async () => { throw new Error("rpc down"); }, ipfsReachable: async () => false }));
    expect(s.chain.ok).toBe(false);
    expect(s.ipfs.ok).toBe(false);
    expect(s.block).toBeNull();
  });
});

describe("recordExport", () => {
  it("writes an export_report audit row", async () => {
    const rows: unknown[] = [];
    await recordExport({ id: "u", email: undefined, role: "platform_admin", otp: true, token: "t", authAt: 0 }, exportSchema.parse({ category: "logins", rows: 12, range: "7d" }), async (e) => { rows.push(e); });
    expect(rows[0]).toMatchObject({ action: "export_report", target_type: "report", target_id: "logins", meta: { rows: 12 } });
  });
  it("caps exports at 100,000 rows", () => {
    expect(exportSchema.safeParse({ category: "audit", rows: 100_001, range: "all" }).success).toBe(false);
  });
});

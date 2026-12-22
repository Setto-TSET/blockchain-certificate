import { formatEther, JsonRpcProvider, Wallet } from "ethers";
import { z } from "zod";
import type { Caller } from "./auth";
import { need } from "./env";
import type { AuditEntry } from "./store";

// /admin/system (super_admin, PROJECT_PLAN §8): contract address, system wallet balance, chain and IPFS connectivity.
export type Check = { ok: boolean; ms: number };
export type SystemStatus = {
  network: "sepolia";
  contract_address: string;
  wallet_address: string;
  balance_eth: string | null;
  /** Rough count of issues the balance still covers at the current gas price (470,362 gas per issue, D-033). */
  issues_left: number | null;
  block: number | null;
  chain: Check;
  ipfs: Check;
  checked_at: string;
};
export type SystemProbe = {
  contractAddress(): string;
  walletAddress(): string;
  blockNumber(): Promise<number>;
  balanceWei(addr: string): Promise<bigint>;
  gasPriceWei(): Promise<bigint>;
  ipfsReachable(): Promise<boolean>;
};
export const ISSUE_GAS = 470_362n;

async function timed<T>(fn: () => Promise<T>): Promise<{ value: T | null; check: Check }> {
  const t = Date.now();
  try {
    const value = await fn();
    return { value, check: { ok: true, ms: Date.now() - t } };
  } catch {
    return { value: null, check: { ok: false, ms: Date.now() - t } };
  }
}

export async function systemStatus(p: SystemProbe, now = new Date()): Promise<SystemStatus> {
  const wallet = p.walletAddress();
  const [block, balance, gas, ipfs] = await Promise.all([
    timed(() => p.blockNumber()),
    timed(() => p.balanceWei(wallet)),
    timed(() => p.gasPriceWei()),
    timed(async () => { if (!(await p.ipfsReachable())) throw new Error("ipfs"); return true; }),
  ]);
  const perIssue = gas.value !== null ? gas.value * ISSUE_GAS : null;
  return {
    network: "sepolia",
    contract_address: p.contractAddress(),
    wallet_address: wallet,
    balance_eth: balance.value !== null ? formatEther(balance.value) : null,
    issues_left: balance.value !== null && perIssue ? Number(balance.value / perIssue) : null,
    block: block.value,
    chain: { ok: block.check.ok && balance.check.ok, ms: block.check.ms },
    ipfs: ipfs.check,
    checked_at: now.toISOString(),
  };
}

export function liveProbe(fetchFn: typeof fetch = fetch): SystemProbe {
  const provider = new JsonRpcProvider(need("SEPOLIA_RPC_URL"), "sepolia", { staticNetwork: true });
  const gateway = (process.env.VITE_IPFS_GATEWAY ?? "https://gateway.pinata.cloud/ipfs").replace(/\/$/, "");
  return {
    contractAddress: () => need("CONTRACT_ADDRESS"),
    // Address only; the key never leaves this process (derived, not returned).
    walletAddress: () => new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY")).address,
    blockNumber: () => provider.getBlockNumber(),
    balanceWei: (a) => provider.getBalance(a),
    gasPriceWei: async () => (await provider.getFeeData()).gasPrice ?? 0n,
    ipfsReachable: async () => {
      // Reachability only: any non-5xx answer from the gateway host (it may answer 401/301 without a CID) counts as up.
      const r = await fetchFn(new URL(gateway).origin, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(8000) });
      return r.status < 500;
    },
  };
}

// §12.14: every export is recorded, because exported files carry personal data.
export const exportSchema = z.object({
  category: z.enum(["audit", "logins", "chain", "certificates", "summary", "institution_audit", "wallet", "all", "notification", "share", "upload", "request", "job", "verify", "deletion"]),
  rows: z.number().int().min(0).max(100_000),
  range: z.enum(["today", "7d", "30d", "all"]),
  institution_id: z.uuid().optional(),
}).strict();

export async function recordExport(c: Caller, input: z.infer<typeof exportSchema>, audit: (e: AuditEntry) => Promise<void>) {
  await audit({
    actor_id: c.id, action: "export_report",
    target_type: input.institution_id ? "institution" : "report", target_id: input.institution_id ?? input.category,
    meta: { category: input.category, rows: input.rows, range: input.range },
  });
  return { ok: true };
}

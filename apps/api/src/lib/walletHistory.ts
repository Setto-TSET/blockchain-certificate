import type { SupabaseClient } from "@supabase/supabase-js";
import { formatEther, Interface, JsonRpcProvider, Wallet } from "ethers";
import { need } from "./env";
import { registryAbi } from "./registryAbi";

/**
 * GET-like POST /api/wallet-history (D-043): every transfer in and out of the system wallet, read from the chain
 * (Blockscout's public explorer API — the RPC has no "list by address"), joined with chain_txs to name what each payment was for.
 */
export type WalletEntry = {
  hash: string; at: string; direction: "in" | "out"; counterparty: string;
  value_eth: string; fee_eth: string; ok: boolean;
  /** chain_txs.kind (or the contract method) for our sends: issue, revoke, approve_issuer, revoke_issuer, admin, deploy, transfer; "deposit" for money in; null if unknown. */
  purpose: string | null;
};
export type WalletHistory = { address: string; balance_eth: string | null; in_eth: string; out_eth: string; fees_eth: string; entries: WalletEntry[]; source_ok: boolean };

export type ExplorerTx = { hash: string; timeStamp: string; from: string; to: string; value: string; gasUsed?: string; gasPrice?: string; isError?: string; methodId?: string };

/** When chain_txs has no row (e.g. sends from before a DB reset, or another environment), name the send by its contract method. */
const METHOD_PURPOSE: Record<string, string> = {
  issueCertificate: "issue", issueBatch: "issue", revokeCertificate: "revoke", approveIssuer: "approve_issuer", revokeIssuer: "revoke_issuer",
  transferOwnership: "admin", acceptOwnership: "admin",
};
const SELECTORS = (() => {
  const m = new Map<string, string>();
  new Interface(registryAbi as never).forEachFunction((f) => { const p = METHOD_PURPOSE[f.name]; if (p) m.set(f.selector, p); });
  return m;
})();
function purposeOf(t: ExplorerTx, fromDb: string | undefined): string | null {
  if (fromDb) return fromDb;
  if (!t.to) return "deploy"; // contract creation
  if (t.methodId && t.methodId !== "0x") return SELECTORS.get(t.methodId.toLowerCase()) ?? null;
  return t.value !== "0" ? "transfer" : null;
}
export type WalletHistoryDeps = {
  address(): string;
  balanceWei(addr: string): Promise<bigint>;
  /** Normal and internal transactions touching `addr`, newest first; throws when the explorer is down. */
  transactions(addr: string): Promise<{ normal: ExplorerTx[]; internal: ExplorerTx[] }>;
  kindsByHash(hashes: string[]): Promise<Map<string, string>>;
};

const big = (s: string | undefined) => { try { return BigInt(s ?? "0"); } catch { return 0n; } };

export async function walletHistory(d: WalletHistoryDeps, opts: { since?: Date } = {}): Promise<WalletHistory> {
  const address = d.address();
  const me = address.toLowerCase();
  const balance = await d.balanceWei(address).then((b) => formatEther(b), () => null);
  let txs: { normal: ExplorerTx[]; internal: ExplorerTx[] };
  try {
    txs = await d.transactions(address);
  } catch {
    return { address, balance_eth: balance, in_eth: "0.0", out_eth: "0.0", fees_eth: "0.0", entries: [], source_ok: false };
  }
  const seen = new Set<string>();
  const rows = [...txs.normal.map((t) => ({ t, internal: false })), ...txs.internal.map((t) => ({ t, internal: true }))]
    .filter(({ t }) => opts.since === undefined || Number(t.timeStamp) * 1000 >= opts.since.getTime())
    .filter(({ t, internal }) => { const k = `${t.hash}:${internal}:${t.from}:${t.to}:${t.value}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const kinds = await d.kindsByHash(rows.filter(({ t }) => t.from.toLowerCase() === me).map(({ t }) => t.hash.toLowerCase()));

  let inWei = 0n, outWei = 0n, feeWei = 0n;
  const entries: WalletEntry[] = [];
  for (const { t, internal } of rows) {
    const out = t.from.toLowerCase() === me;
    if (!out && t.to.toLowerCase() !== me) continue;
    const ok = t.isError !== "1";
    const value = ok ? big(t.value) : 0n; // a failed send moves no value, but its gas is still paid
    const fee = out && !internal ? big(t.gasUsed) * big(t.gasPrice) : 0n;
    if (out) { outWei += value + fee; feeWei += fee; } else inWei += value;
    entries.push({
      hash: t.hash, at: new Date(Number(t.timeStamp) * 1000).toISOString(), direction: out ? "out" : "in",
      counterparty: out ? t.to : t.from, value_eth: formatEther(value), fee_eth: formatEther(fee), ok,
      purpose: out ? purposeOf(t, kinds.get(t.hash.toLowerCase())) : "deposit",
    });
  }
  entries.sort((a, b) => b.at.localeCompare(a.at));
  return { address, balance_eth: balance, in_eth: formatEther(inWei), out_eth: formatEther(outWei), fees_eth: formatEther(feeWei), entries, source_ok: true };
}

/** Blockscout (eth-sepolia) speaks the Etherscan-style API without a key. Override with WALLET_EXPLORER_API. */
export function liveWalletDeps(db: SupabaseClient, fetchFn: typeof fetch = fetch): WalletHistoryDeps {
  const api = (process.env.WALLET_EXPLORER_API ?? "https://eth-sepolia.blockscout.com/api").replace(/\/$/, "");
  const list = async (action: string, addr: string): Promise<ExplorerTx[]> => {
    const r = await fetchFn(`${api}?module=account&action=${action}&address=${addr}&sort=desc&page=1&offset=500`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`explorer ${r.status}`);
    const body = (await r.json()) as { status?: string; message?: string; result?: unknown };
    if (Array.isArray(body.result)) return body.result as ExplorerTx[];
    if (/^No (internal )?transactions found/i.test(body.message ?? "")) return [];
    throw new Error("explorer error");
  };
  const provider = new JsonRpcProvider(need("SEPOLIA_RPC_URL"), "sepolia", { staticNetwork: true });
  return {
    // Address only; the key never leaves this process.
    address: () => new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY")).address,
    balanceWei: (a) => provider.getBalance(a),
    transactions: async (a) => {
      const [normal, internal] = await Promise.all([list("txlist", a), list("txlistinternal", a)]);
      return { normal, internal };
    },
    kindsByHash: async (hashes) => {
      const m = new Map<string, string>();
      for (let i = 0; i < hashes.length; i += 200) {
        const { data, error } = await db.from("chain_txs").select("tx_hash, kind").in("tx_hash", hashes.slice(i, i + 200));
        if (error) throw new Error("chain_txs read failed", { cause: error.code });
        for (const r of data as { tx_hash: string; kind: string }[]) m.set(r.tx_hash.toLowerCase(), r.kind);
      }
      return m;
    },
  };
}

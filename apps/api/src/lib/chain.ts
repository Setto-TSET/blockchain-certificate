import type { SupabaseClient } from "@supabase/supabase-js";
import { Contract, JsonRpcProvider, Wallet } from "ethers";
import { admin } from "./auth";
import { need } from "./env";
import type { RpcDb } from "./guards";
import { registryAbi } from "./registryAbi";

export type TxDb = Pick<SupabaseClient, "rpc" | "from">;
export type TxLike = { hash: string; wait(): Promise<{ status: number | null; gasUsed: bigint } | null> };
export type TxKind = "issue" | "revoke" | "approve_issuer" | "revoke_issuer";

let _registry: Contract | undefined;
/** Contract bound to the system wallet (owner, custodial model). */
export function registry(): Contract {
  if (!_registry) {
    const provider = new JsonRpcProvider(need("SEPOLIA_RPC_URL"));
    const signer = new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY"), provider);
    _registry = new Contract(need("CONTRACT_ADDRESS"), registryAbi, signer);
  }
  return _registry;
}

/** Atomic nonce from Postgres (reserve_nonce, service role only — D-010). */
export async function reserveNonce(db: RpcDb = admin()): Promise<number> {
  const { data, error } = await db.rpc("reserve_nonce");
  if (error) throw new Error("reserve_nonce failed");
  if (data === null || data === undefined) throw new Error("system_wallet_state not initialised");
  return Number(data);
}

/** Remove things that must never reach the database or logs. */
export function scrub(message: string): string {
  let out = message;
  const rpc = process.env.SEPOLIA_RPC_URL;
  if (rpc) out = out.split(rpc).join("[rpc]");
  return out.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[jwt]").slice(0, 500);
}

/** Send one transaction and track it in chain_txs: pending → confirmed | failed. */
export async function sendTx(
  kind: TxKind,
  refId: string,
  send: (nonce: number) => Promise<TxLike>,
  db: TxDb = admin(),
): Promise<{ txHash: string; gasUsed: bigint }> {
  const nonce = await reserveNonce(db);
  const { data: row, error } = await db
    .from("chain_txs")
    .insert({ kind, ref_id: refId, nonce, status: "pending" })
    .select("id")
    .single();
  if (error || !row) throw new Error("chain_txs insert failed");
  const mark = (patch: Record<string, unknown>) => db.from("chain_txs").update(patch).eq("id", row.id);

  try {
    const tx = await send(nonce);
    await mark({ tx_hash: tx.hash });
    const rc = await tx.wait();
    if (!rc || rc.status !== 1) throw new Error("transaction reverted");
    await mark({ status: "confirmed", gas_used: Number(rc.gasUsed), confirmed_at: new Date().toISOString() });
    return { txHash: tx.hash, gasUsed: rc.gasUsed };
  } catch (e) {
    await mark({ status: "failed", error: scrub(e instanceof Error ? e.message : String(e)) });
    throw e;
  }
}

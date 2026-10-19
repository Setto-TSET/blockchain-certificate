import type { SupabaseClient } from "@supabase/supabase-js";
import { Contract, isError, JsonRpcProvider, Wallet } from "ethers";
import { admin } from "./auth";
import { need } from "./env";
import type { RpcDb } from "./guards";
import { ApiError } from "./handler";
import { registryAbi } from "./registryAbi";

export type TxDb = Pick<SupabaseClient, "rpc" | "from">;
export type TxLike = {
  hash: string;
  wait(confirms?: number, timeoutMs?: number): Promise<{ status: number | null; gasUsed: bigint } | null>;
};
export type TxKind = "issue" | "revoke" | "approve_issuer" | "revoke_issuer";
export type TxOverrides = { nonce: number; gasLimit: bigint };
export type TxPlan = {
  /** staticCall + estimateGas BEFORE a nonce is reserved; throw here = predictable revert, no nonce burned. Returns gas estimate. */
  preflight: () => Promise<bigint>;
  /** MUST pass overrides into the contract call: registry().fn(...args, overrides). */
  send: (o: TxOverrides) => Promise<TxLike>;
};

let _signer: Wallet | undefined;
function signer(): Wallet {
  if (!_signer) {
    const provider = new JsonRpcProvider(need("SEPOLIA_RPC_URL"), "sepolia", { staticNetwork: true });
    _signer = new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY"), provider);
  }
  return _signer;
}

let _registry: Contract | undefined;
/** Contract bound to the system wallet (owner, custodial model). */
export function registry(): Contract {
  _registry ??= new Contract(need("CONTRACT_ADDRESS"), registryAbi, signer());
  return _registry;
}

/** Atomic nonce from Postgres (reserve_nonce, service role only, D-010). */
export async function reserveNonce(db: RpcDb = admin()): Promise<number> {
  const { data, error } = await db.rpc("reserve_nonce");
  if (error) throw new Error("reserve_nonce failed");
  if (data === null || data === undefined) throw new Error("system_wallet_state not initialised");
  return Number(data);
}

const SECRET_ENVS = ["SEPOLIA_RPC_URL", "SYSTEM_WALLET_PRIVATE_KEY", "PINATA_JWT", "SUPABASE_SERVICE_ROLE_KEY", "WALLET_ENC_KEY"];

/** Remove things that must never reach the database or logs. Tx hashes (0x+64 hex) are public and kept. */
export function scrub(message: string): string {
  let out = message;
  for (const name of SECRET_ENVS) {
    const v = process.env[name]?.trim();
    if (!v) continue;
    out = out.split(v).join("[secret]");
    if (/^0x/i.test(v)) out = out.split(v.slice(2)).join("[secret]");
  }
  return out
    .replace(/https?:\/\/[^\s"']+/g, "[url]")
    .replace(/\/v[23]\/[A-Za-z0-9_-]{16,}/g, "/[key]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[jwt]")
    .replace(/sb_secret_[\w-]+/g, "[secret]")
    .slice(0, 500);
}

const errMsg = (e: unknown) => scrub(e instanceof Error ? e.message : String(e));

/** Burn a reserved nonce with a 0-value self-transfer so later nonces are not stuck behind a gap. */
async function defaultFillGap(nonce: number): Promise<void> {
  const w = signer();
  const tx = await w.sendTransaction({ to: w.address, value: 0n, nonce, gasLimit: 21000n });
  await tx.wait(1, 20_000);
}

/**
 * Send one transaction and track it in chain_txs: pending, then confirmed or failed.
 * A broadcast tx with an unknown outcome stays pending (reconcile resolves it) and throws 503 chain_pending.
 */
export async function sendTx(
  kind: TxKind,
  refId: string,
  plan: TxPlan,
  db: TxDb = admin(),
  deps: { fillGap?: (nonce: number) => Promise<void>; waitMs?: number } = {},
): Promise<{ txHash: string; gasUsed: bigint }> {
  const { data: row, error } = await db
    .from("chain_txs")
    .insert({ kind, ref_id: refId, status: "pending", nonce: null })
    .select("id")
    .single();
  if (error || !row) throw new Error("chain_txs insert failed");
  const mark = async (patch: Record<string, unknown>): Promise<boolean> => {
    const { error: e } = await db.from("chain_txs").update(patch).eq("id", row.id);
    if (e) console.error(`chain_txs update failed (${row.id}): ${scrub(e.message ?? "")}`);
    return !e;
  };

  let gas: bigint;
  try {
    gas = await plan.preflight();
  } catch (e) {
    await mark({ status: "failed", error: errMsg(e) });
    throw e;
  }

  let nonce: number;
  try {
    nonce = await reserveNonce(db);
  } catch (e) {
    await mark({ status: "failed", error: errMsg(e) });
    throw e;
  }
  if (!(await mark({ nonce }))) {
    // Row has no nonce: reconcile could not find this tx, so never broadcast. Burn the reserved nonce instead.
    try {
      await (deps.fillGap ?? defaultFillGap)(nonce);
    } catch (e) {
      console.error(`nonce ${nonce} gap fill failed: ${errMsg(e)}`);
    }
    throw new Error("chain_txs nonce write failed");
  }

  let tx: TxLike;
  try {
    tx = await plan.send({ nonce, gasLimit: (gas * 12n) / 10n });
  } catch (e) {
    try {
      await (deps.fillGap ?? defaultFillGap)(nonce);
    } catch {
      // Gap fill failed: the original may still have been broadcast, so its outcome is unknown.
      await mark({
        error: `${errMsg(e)} [nonce ${nonce} gap fill failed \u2014 original may be in flight; reconcile by nonce]`,
        attempts: 1,
      });
      throw new ApiError(503, "chain_pending");
    }
    await mark({ status: "failed", error: `${errMsg(e)} [nonce ${nonce} gap filled]` });
    throw e;
  }

  if (!(await mark({ tx_hash: tx.hash }))) {
    console.error(`chain_txs tx_hash write failed (${row.id}); reconcile by nonce ${nonce}`);
    throw new ApiError(503, "chain_pending");
  }

  let rc: Awaited<ReturnType<TxLike["wait"]>>;
  try {
    rc = await tx.wait(1, deps.waitMs ?? 20_000);
  } catch (e) {
    if (isError(e, "CALL_EXCEPTION") && e.receipt) {
      await mark({ status: "failed", error: errMsg(e) });
      throw e;
    }
    await mark({ error: errMsg(e), attempts: 1 });
    throw new ApiError(503, "chain_pending");
  }
  if (!rc) {
    await mark({ error: "no receipt", attempts: 1 });
    throw new ApiError(503, "chain_pending");
  }
  if (rc.status !== 1) {
    await mark({ status: "failed", error: "transaction reverted" });
    throw new Error("transaction reverted");
  }
  await mark({ status: "confirmed", gas_used: Number(rc.gasUsed), confirmed_at: new Date().toISOString() });
  return { txHash: tx.hash, gasUsed: rc.gasUsed };
}

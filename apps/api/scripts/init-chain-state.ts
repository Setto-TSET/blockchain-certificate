import { createClient } from "@supabase/supabase-js";
import { JsonRpcProvider, Wallet } from "ethers";

// Sets system_wallet_state (id = 1) from the chain so reserve_nonce() starts at the right nonce.
// Never lowers a nonce that the database already moved past.
const need = (n: string) => {
  const v = process.env[n];
  if (!v) throw new Error(`missing env ${n}`);
  return v;
};

async function main() {
  const provider = new JsonRpcProvider(need("SEPOLIA_RPC_URL"));
  const address = new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY")).address;
  const chainNonce = await provider.getTransactionCount(address, "pending");
  const db = createClient(need("SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

  const { data: cur, error: readErr } = await db.from("system_wallet_state").select("next_nonce").eq("id", 1).maybeSingle();
  if (readErr) throw new Error("read system_wallet_state failed");
  const next = Math.max(chainNonce, Number(cur?.next_nonce ?? 0));
  const { error } = await db.from("system_wallet_state").upsert({ id: 1, address, next_nonce: next });
  if (error) throw new Error("upsert system_wallet_state failed");
  console.log(`system wallet ${address}: next_nonce = ${next} (chain ${chainNonce})`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : "init-chain-state failed");
  process.exitCode = 1;
});

import { JsonRpcProvider, Wallet } from "ethers";
import { need } from "../src/lib/env";
import { scrub } from "../src/lib/scrub";

// Unsticks a stalled system wallet: sends a 0-value self-transfer at the first unmined nonce with a 1.5x fee bump.
// Without --fill it only prints latest vs pending nonce (read-only). Prints the tx hash only.
async function main() {
  const provider = new JsonRpcProvider(need("SEPOLIA_RPC_URL"), "sepolia", { staticNetwork: true });
  const wallet = new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY"), provider);
  const [latest, pending] = await Promise.all([provider.getTransactionCount(wallet.address, "latest"), provider.getTransactionCount(wallet.address, "pending")]);
  console.log(`nonce latest=${latest} pending=${pending}${pending > latest ? " (gap or stuck txs)" : " (no gap)"}`);
  if (!process.argv.includes("--fill")) return;
  const fee = await provider.getFeeData();
  const bump = (v: bigint | null) => (v === null ? undefined : (v * 3n) / 2n);
  const tx = await wallet.sendTransaction({ to: wallet.address, value: 0n, nonce: latest, maxFeePerGas: bump(fee.maxFeePerGas), maxPriorityFeePerGas: bump(fee.maxPriorityFeePerGas) });
  await tx.wait(1);
  console.log(tx.hash);
}

main().catch((e: unknown) => {
  console.error(scrub(e instanceof Error ? e.message : "fill-nonce-gap failed"));
  process.exit(1);
});

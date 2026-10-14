import { Wallet } from "ethers";
import { z } from "zod";
import type { Caller } from "./auth";
import type { sendTx } from "./chain";
import { ApiError } from "./handler";
import type { Registry } from "./registry";
import type { Store } from "./store";

export const approvalSchema = z.object({ institution_id: z.uuid(), approve: z.boolean(), reason: z.string().trim().max(500).optional() }).strict();
type Deps = { store: Store; reg: Registry; send: typeof sendTx; newAddress?: () => string };
// D-022: the institution address only identifies the issuer on-chain (custodial). The key is never stored.
const randomAddress = () => Wallet.createRandom().address;

export async function setInstitutionApproval(c: Caller, input: z.infer<typeof approvalSchema>, d: Deps) {
  const inst = await d.store.institution(input.institution_id);
  if (!inst) throw new ApiError(404, "not_found");
  let txHash: string | null = null;

  if (input.approve) {
    const addr = inst.wallet_address ?? (await d.store.claimInstWallet(inst.id, (d.newAddress ?? randomAddress)()));
    await d.store.updateInstitution(inst.id, { approved_by: c.id });
    if (!(await d.reg.isApprovedIssuer(addr))) ({ txHash } = await d.send("approve_issuer", inst.id, d.reg.issuerPlan(addr, true)));
    await d.store.updateInstitution(inst.id, { status: "approved", approved_at: new Date().toISOString() });
    await d.store.closeRequests(inst.id, "approved", c.id, undefined);
    await d.store.audit({ actor_id: c.id, action: "institution.approve", target_type: "institution", target_id: inst.id, meta: { tx_hash: txHash } });
    return { id: inst.id, status: "approved" as const, wallet_address: addr, tx_hash: txHash };
  }

  if (inst.wallet_address && (await d.reg.isApprovedIssuer(inst.wallet_address))) {
    ({ txHash } = await d.send("revoke_issuer", inst.id, d.reg.issuerPlan(inst.wallet_address, false)));
  }
  await d.store.updateInstitution(inst.id, { status: "suspended" });
  await d.store.closeRequests(inst.id, "suspended", c.id, input.reason);
  await d.store.audit({ actor_id: c.id, action: "institution.suspend", target_type: "institution", target_id: inst.id, meta: { tx_hash: txHash } });
  return { id: inst.id, status: "suspended" as const, wallet_address: inst.wallet_address, tx_hash: txHash };
}
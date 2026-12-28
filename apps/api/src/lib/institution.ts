import { Wallet } from "ethers";
import { z } from "zod";
import type { Caller } from "./auth";
import type { sendTx } from "./chain";
import { ApiError } from "./handler";
import type { Notifier } from "./notify";
import type { Registry } from "./registry";
import type { Store } from "./store";

export const approvalSchema = z.object({ institution_id: z.uuid(), approve: z.boolean(), reason: z.string().trim().max(500).optional() }).strict();
type Deps = { store: Store; reg: Registry; send: typeof sendTx; newAddress?: () => string; notify: Notifier };
// D-022: the institution address only identifies the issuer on-chain (custodial). The key is never stored.
const randomAddress = () => Wallet.createRandom().address;

export async function setInstitutionApproval(c: Caller, input: z.infer<typeof approvalSchema>, d: Deps) {
  const since = new Date(Date.now() - 60_000).toISOString(); // before the read below, with a minute for clocks that differ
  const inst = await d.store.institution(input.institution_id);
  if (!inst) throw new ApiError(404, "not_found");
  // Every document approved by staff is issued under it: suspending it would show all of them as revoked.
  if (inst.is_platform && !input.approve) throw new ApiError(403, "forbidden");
  if (await d.store.hasPendingTx(inst.id)) throw new ApiError(409, "chain_pending");
  let txHash: string | null = null;
  // A conditional write that matches nothing means status moved under us (e.g. reconcile): report chain_pending, caller retries.
  const guard = (ok: boolean) => { if (!ok) throw new ApiError(409, "chain_pending"); };

  if (input.approve) {
    const addr = inst.wallet_address ?? (await d.store.claimInstWallet(inst.id, (d.newAddress ?? randomAddress)()));
    // Staff read "approved with an address" as "may issue", so an address claimed here goes back when the chain step fails.
    const orRelease = <T>(step: Promise<T>) => step.catch(async (e) => {
      if (inst.status === "approved" && !inst.wallet_address) {
        await d.store.releaseInstWallet(inst.id, since).catch(() => console.error(`address of institution ${inst.id} not released`));
      }
      throw e;
    });
    const onChain = await orRelease(d.reg.isApprovedIssuer(addr));
    if (inst.status === "approved" && onChain) {
      // Already done: still close pending requests (idempotent) and backfill approved_by if it was never set.
      await d.store.closeRequests(inst.id, "approved", c.id, undefined);
      if (!inst.approved_by) await d.store.updateInstitution(inst.id, { approved_by: c.id }, ["approved"]);
      await d.store.vouchOwner(inst.id, c.id, new Date().toISOString());
      return { id: inst.id, status: "approved" as const, wallet_address: addr, tx_hash: null };
    }
    if (!onChain) {
      await d.store.audit({ actor_id: c.id, action: "institution.approve.requested", target_type: "institution", target_id: inst.id });
      ({ txHash } = await orRelease(d.send("approve_issuer", inst.id, d.reg.issuerPlan(addr, true))));
    }
    guard(await d.store.updateInstitution(inst.id, { status: "approved", approved_at: new Date().toISOString(), approved_by: c.id }, ["pending", "suspended", "approved"]));
    await d.store.closeRequests(inst.id, "approved", c.id, undefined);
    await d.store.vouchOwner(inst.id, c.id, new Date().toISOString());
    await d.store.audit({ actor_id: c.id, action: "institution.approve", target_type: "institution", target_id: inst.id, meta: { tx_hash: txHash } });
    if (inst.status !== "approved") await d.notify.institutionDecision(inst.id);
    return { id: inst.id, status: "approved" as const, wallet_address: addr, tx_hash: txHash };
  }

  if (inst.wallet_address && (await d.reg.isApprovedIssuer(inst.wallet_address))) {
    await d.store.audit({ actor_id: c.id, action: "institution.suspend.requested", target_type: "institution", target_id: inst.id });
    ({ txHash } = await d.send("revoke_issuer", inst.id, d.reg.issuerPlan(inst.wallet_address, false)));
  }
  guard(await d.store.updateInstitution(inst.id, { status: "suspended" }, ["pending", "approved", "suspended"]));
  await d.store.closeRequests(inst.id, "suspended", c.id, input.reason);
  await d.store.audit({ actor_id: c.id, action: "institution.suspend", target_type: "institution", target_id: inst.id, meta: { tx_hash: txHash } });
  if (inst.status !== "suspended") await d.notify.institutionDecision(inst.id, input.reason);
  return { id: inst.id, status: "suspended" as const, wallet_address: inst.wallet_address, tx_hash: txHash };
}

const optionalUrl = z.union([z.url({ protocol: /^https?$/ }).max(300), z.literal("")]).optional();
export const registerSchema = z.object({
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(500),
  contact_email: z.email().max(254),
  website: optionalUrl,
}).strict();
type RegisterRpc = { rpc(fn: "register_institution", args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }> };

/** PROJECT_PLAN §7: institution (pending) + owner membership + verification request + role, in one SQL transaction (0005). */
export async function registerInstitution(c: Caller, input: z.infer<typeof registerSchema>, db: RegisterRpc): Promise<{ id: string; status: "pending" }> {
  const { data, error } = await db.rpc("register_institution", {
    p_user: c.id, p_name: input.name, p_address: input.address, p_contact_email: input.contact_email, p_website: input.website || null,
  });
  if (error) {
    if (error.code === "P0001" && error.message === "already_registered") throw new ApiError(409, "already_registered");
    throw new Error("register institution failed", { cause: error.code });
  }
  if (typeof data !== "string") throw new Error("register institution returned no id");
  return { id: data, status: "pending" };
}

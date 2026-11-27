import { admin, requireRole, requireUser } from "../lib/auth";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { Wallet } from "ethers";
import { anchorItem, supabaseAnchorDb } from "../lib/anchor";
import { sendTx } from "../lib/chain";
import { need } from "../lib/env";
import { pinFile } from "../lib/pinata";
import { contractRegistry } from "../lib/registry";
import { renderCertificate } from "../lib/render";
import { notifier } from "../lib/notify";
import { reviewFiles, reviewSchema, supabaseReviewDb } from "../lib/review";
import { supabaseStore } from "../lib/store";

// D-046: platform staff review uploaded files (list the queue, verify or reject with a note).
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  requireRole(c, "platform_admin", "super_admin");
  await rateLimit(`review:${c.id}`, 120, 60);
  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const db = admin();
  // D-047: a verified file is anchored with the certificate pipeline (IPFS pin + SHA-256 on chain, gas from the system wallet).
  const anchor = (caller: typeof c, itemId: string) => anchorItem(caller, itemId, {
    db: supabaseAnchorDb(db), systemAddress: new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY")).address,
    issue: { store: supabaseStore(), reg: contractRegistry(), send: sendTx, pin: pinFile, render: renderCertificate, notify: notifier() },
  });
  return json(await reviewFiles(c, parsed.data, { db: supabaseReviewDb(db), anchor }));
});

export { handle as POST, handle as OPTIONS };

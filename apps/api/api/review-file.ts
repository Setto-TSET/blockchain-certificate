import { admin, requireRole, requireUser } from "../src/lib/auth";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { Wallet } from "ethers";
import { anchorItem, supabaseAnchorDb } from "../src/lib/anchor";
import { sendTx } from "../src/lib/chain";
import { need } from "../src/lib/env";
import { pinFile } from "../src/lib/pinata";
import { contractRegistry } from "../src/lib/registry";
import { renderCertificate } from "../src/lib/render";
import { reviewFiles, reviewSchema, supabaseReviewDb } from "../src/lib/review";
import { supabaseStore } from "../src/lib/store";

// D-043: platform staff review uploaded files (list the queue, verify or reject with a note).
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  requireRole(c, "platform_admin", "super_admin");
  await rateLimit(`review:${c.id}`, 120, 60);
  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const db = admin();
  // D-044: a verified file is anchored with the certificate pipeline (IPFS pin + SHA-256 on chain, gas from the system wallet).
  const anchor = (caller: typeof c, itemId: string) => anchorItem(caller, itemId, {
    db: supabaseAnchorDb(db), systemAddress: new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY")).address,
    issue: { store: supabaseStore(), reg: contractRegistry(), send: sendTx, pin: pinFile, render: renderCertificate },
  });
  return json(await reviewFiles(c, parsed.data, { db: supabaseReviewDb(db), anchor }));
});

export { handle as POST, handle as OPTIONS };

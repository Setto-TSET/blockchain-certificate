import { authzFor, requireUser } from "../lib/auth";
import { rateLimit } from "../lib/guards";
import { ApiError, withHandler } from "../lib/handler";
import { previewCertificate, previewSchema } from "../lib/preview";
import { renderCertificate } from "../lib/render";
import { supabaseStore } from "../lib/store";

/** POST → application/pdf: a watermarked template sample for the issue form (D-050). */
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`preview:${c.id}`, 30, 60);
  const parsed = previewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const pdf = await previewCertificate(authzFor(c.token), parsed.data, { store: supabaseStore(), render: renderCertificate });
  return new Response(Buffer.from(pdf), { status: 200, headers: { "content-type": "application/pdf", "cache-control": "no-store" } });
});

export { handle as POST, handle as OPTIONS };

import { admin, requireUser, userClient } from "../lib/auth";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { certificateFileSchema, certificateLink } from "../lib/original";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`certfile:${c.id}`, 120, 60); // a page of documents asks once per picture
  const parsed = certificateFileSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json({ url: await certificateLink(parsed.data.id, userClient(c.token), admin()) });
});

export { handle as POST, handle as OPTIONS };

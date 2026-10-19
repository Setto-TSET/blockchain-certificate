import { admin, requireUser } from "../src/lib/auth";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { registerInstitution, registerSchema } from "../src/lib/institution";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`register-institution:${c.id}`, 3, 86_400);
  const parsed = registerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await registerInstitution(c, parsed.data, admin()), 201);
});

export { handle as POST, handle as OPTIONS };

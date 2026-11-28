import { json, withHandler } from "../lib/handler";

const handle = withHandler(async () => json({ ok: true }));

export { handle as GET, handle as OPTIONS };

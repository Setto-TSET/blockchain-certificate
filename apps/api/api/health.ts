import { json, withHandler } from "../src/lib/handler";

const handle = withHandler(async () => json({ ok: true }));

export { handle as GET, handle as OPTIONS };

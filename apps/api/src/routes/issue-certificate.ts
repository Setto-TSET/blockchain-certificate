import { authzFor, requireUser } from "../lib/auth";
import { sendTx } from "../lib/chain";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { createCertificate, issueSchema, type IssueUpload } from "../lib/issue";
import { notifier } from "../lib/notify";
import { pinFile } from "../lib/pinata";
import { contractRegistry } from "../lib/registry";
import { renderCertificate } from "../lib/render";
import { MAX_UPLOAD, scanFile } from "../lib/scan";
import { supabaseStore } from "../lib/store";

/** JSON = the system renders the PDF; multipart (file + meta JSON) = the institution's own file (book fig 19, D-042). */
async function readInput(req: Request): Promise<{ body: unknown; upload?: IssueUpload }> {
  if (!(req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) return { body: await req.json().catch(() => null) };
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD + 64 * 1024) throw new ApiError(413, "file_too_large");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const meta = form?.get("meta");
  if (!(file instanceof File) || typeof meta !== "string") throw new ApiError(400, "invalid_input");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const scan = scanFile(bytes, file.name, file.type);
  if (!scan.ok) throw new ApiError(422, `file_${scan.reason}`);
  let body: unknown = null;
  try { body = JSON.parse(meta); } catch { throw new ApiError(400, "invalid_input"); }
  return { body, upload: { bytes, ext: scan.ext, mime: scan.mime } };
}

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  await rateLimit(`issue:${c.id}`, 20, 60);
  const { body, upload } = await readInput(req);
  const parsed = issueSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const r = await createCertificate(c, authzFor(c.token), parsed.data, {
    store: supabaseStore(), reg: contractRegistry(), send: sendTx, pin: pinFile, render: renderCertificate, notify: notifier(),
  }, upload);
  return json(r, 201);
});

export { handle as POST, handle as OPTIONS };

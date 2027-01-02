import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { need } from "./env";
import { ApiError } from "./handler";
import { CERT_BUCKET, type Store } from "./store";

// Certificate files come from our own copy in Storage: the public IPFS gateways refuse PDFs (D-098).
// The public check page gets a ticket instead of a signed Storage link, because the path in that link is the certificate id (D-081).

/** A result can stay open for a while before its row is opened and the preview is drawn. */
export const TICKET_SEC = 1800;
const LINK_SEC = 3600; // the web app shows images from this link for up to 50 minutes (Picture.tsx)

export const originalSchema = z.object({ doc_hash: z.string().regex(/^[0-9a-f]{64}$/), ticket: z.string().max(100) }).strict();
export const certificateFileSchema = z.object({ id: z.uuid() }).strict();

// Signed with a key every deployment already has; the prefix keeps the result useless for anything else.
const macOf = (docHash: string, exp: number) =>
  createHmac("sha256", need("SUPABASE_SERVICE_ROLE_KEY")).update(`certificate-original:${docHash}:${exp}`).digest("base64url");

/** Lets whoever just checked a certificate (CAPTCHA and rate limit passed) read that one file. */
export function ticketFor(docHash: string, now: Date): string {
  const exp = Math.floor(now.getTime() / 1000) + TICKET_SEC;
  return `${exp}.${macOf(docHash, exp)}`;
}

export async function openOriginal(q: z.infer<typeof originalSchema>, d: { store: Store; now?: () => Date }): Promise<Uint8Array> {
  const [, exp = "", mac = ""] = /^(\d{1,12})\.([\w-]{43})$/.exec(q.ticket) ?? [];
  const now = (d.now ?? (() => new Date()))().getTime() / 1000;
  if (!mac || Number(exp) < now || !timingSafeEqual(Buffer.from(mac), Buffer.from(macOf(q.doc_hash, Number(exp))))) throw new ApiError(403, "ticket_invalid");
  const path = (await d.store.publicCert({ doc_hash: q.doc_hash }))?.file_url; // null once the file is in the trash
  const bytes = path ? await d.store.download(path) : null;
  if (!bytes) throw new ApiError(404, "not_found");
  return bytes;
}

/** Link for a signed-in person. `asCaller` reads with their own session, so row level security decides who may have the file. */
export async function certificateLink(id: string, asCaller: Pick<SupabaseClient, "from">, files: Pick<SupabaseClient, "storage">): Promise<string> {
  const { data, error } = await asCaller.from("certificates").select("file_url").eq("id", id).is("file_deleted_at", null).maybeSingle();
  if (error) throw new Error("certificates read failed");
  const path = (data as { file_url: string | null } | null)?.file_url;
  if (!path) throw new ApiError(404, "not_found");
  const signed = await files.storage.from(CERT_BUCKET).createSignedUrl(path, LINK_SEC);
  if (signed.error || !signed.data) throw new ApiError(502, "file_unavailable");
  return signed.data.signedUrl;
}

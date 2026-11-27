import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Caller } from "./auth";
import { ApiError } from "./handler";
import type { AuditEntry } from "./store";

// D-038 share links for single portfolio files: random 22-char token, optional expiry, revocable, works for private portfolios.
const PORTFOLIO_BUCKET = "portfolio";
const URL_TTL_SEC = 600;
export const shareSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), item_id: z.uuid(), expires_in_days: z.union([z.literal(7), z.literal(30), z.null()]) }).strict(),
  z.object({ action: z.literal("revoke"), id: z.uuid() }).strict(),
  z.object({ action: z.literal("list"), item_id: z.uuid() }).strict(),
]);
export const openSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9]{22}$/) }).strict();

export type ShareItem = { id: string; student_id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string | null; file_url: string; deleted_at: string | null };
export type ShareRow = { id: string; token: string; item_id: string; owner_id: string; expires_at: string | null; revoked_at: string | null; view_count: number };
export type SharesDb = {
  item(id: string): Promise<ShareItem | null>;
  insert(row: Omit<ShareRow, "id" | "view_count" | "revoked_at">): Promise<ShareRow>;
  byId(id: string): Promise<ShareRow | null>;
  byToken(token: string): Promise<ShareRow | null>;
  revoke(id: string, at: string): Promise<void>;
  listFor(itemId: string, ownerId: string): Promise<(ShareRow & { created_at: string; last_viewed_at: string | null })[]>;
  countView(id: string, at: string, from: number): Promise<void>;
  ownerName(id: string): Promise<string>;
  signUrl(path: string, ttlSec: number): Promise<string | null>;
  audit(e: AuditEntry): Promise<void>;
};

const BASE62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** 22 base62 chars ≈ 131 bits: not guessable. Rejection sampling keeps every character equally likely. */
export function newToken(rand: (n: number) => Buffer = randomBytes): string {
  let out = "";
  while (out.length < 22) for (const b of rand(32)) if (b < 248 && out.length < 22) out += BASE62[b % 62];
  return out;
}

export async function manageShare(c: Caller, input: z.infer<typeof shareSchema>, d: { db: SharesDb; appUrl: string; now?: Date; token?: () => string }) {
  const now = d.now ?? new Date();
  if (input.action === "create") {
    const item = await d.db.item(input.item_id);
    if (!item || item.deleted_at || item.student_id !== c.id) throw new ApiError(404, "not_found");
    const expires_at = input.expires_in_days ? new Date(now.getTime() + input.expires_in_days * 86_400_000).toISOString() : null;
    const row = await d.db.insert({ token: (d.token ?? newToken)(), item_id: item.id, owner_id: c.id, expires_at });
    await d.db.audit({ actor_id: c.id, action: "share.create", target_type: "portfolio_item", target_id: item.id, meta: { expires_at } });
    return { id: row.id, token: row.token, url: `${d.appUrl.replace(/\/$/, "")}/s/${row.token}`, expires_at };
  }
  if (input.action === "list") {
    const rows = await d.db.listFor(input.item_id, c.id);
    return { links: rows.map((r) => ({ id: r.id, url: `${d.appUrl.replace(/\/$/, "")}/s/${r.token}`, expires_at: r.expires_at, revoked_at: r.revoked_at, view_count: r.view_count, created_at: r.created_at, last_viewed_at: r.last_viewed_at })) };
  }
  const row = await d.db.byId(input.id);
  if (!row || row.owner_id !== c.id) throw new ApiError(404, "not_found");
  if (!row.revoked_at) {
    await d.db.revoke(row.id, now.toISOString());
    await d.db.audit({ actor_id: c.id, action: "share.revoke", target_type: "portfolio_item", target_id: row.item_id });
  }
  return { id: row.id, revoked: true };
}

/** Public: anyone with the token. Expired, revoked and trashed all answer the same 404, so a token reveals nothing. */
export async function openShare(input: z.infer<typeof openSchema>, d: { db: SharesDb; now?: Date }) {
  const now = d.now ?? new Date();
  const row = await d.db.byToken(input.token);
  if (!row || row.revoked_at || (row.expires_at && new Date(row.expires_at) <= now)) throw new ApiError(404, "share_unavailable");
  const item = await d.db.item(row.item_id);
  if (!item || item.deleted_at) throw new ApiError(404, "share_unavailable");
  const url = await d.db.signUrl(item.file_url, URL_TTL_SEC);
  if (!url) throw new ApiError(404, "share_unavailable");
  await d.db.countView(row.id, now.toISOString(), row.view_count).catch(() => undefined);
  return {
    title: item.title || "ผลงาน", mime_type: item.mime_type, size_bytes: Number(item.size_bytes), created_at: item.created_at,
    owner_name: await d.db.ownerName(item.student_id), url, expires_at: row.expires_at,
  };
}

export function supabaseSharesDb(db: SupabaseClient): SharesDb {
  const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw new Error("shares db error"); return r.data; };
  const ROW = "id,token,item_id,owner_id,expires_at,revoked_at,view_count";
  return {
    async item(id) { return must(await db.from("portfolio_items").select("id,student_id,title,mime_type,size_bytes,created_at,file_url,deleted_at").eq("id", id).maybeSingle()) as ShareItem | null; },
    async insert(row) { return must(await db.from("share_links").insert(row).select(ROW).single()) as ShareRow; },
    async byId(id) { return must(await db.from("share_links").select(ROW).eq("id", id).maybeSingle()) as ShareRow | null; },
    async byToken(token) { return must(await db.from("share_links").select(ROW).eq("token", token).maybeSingle()) as ShareRow | null; },
    async revoke(id, at) { must(await db.from("share_links").update({ revoked_at: at }).eq("id", id)); },
    async listFor(itemId, ownerId) {
      return must(await db.from("share_links").select(`${ROW},created_at,last_viewed_at`).eq("item_id", itemId).eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(50)) as (ShareRow & { created_at: string; last_viewed_at: string | null })[];
    },
    async countView(id, at, from) { must(await db.from("share_links").update({ view_count: from + 1, last_viewed_at: at }).eq("id", id)); },
    async ownerName(id) {
      const p = must(await db.from("profiles").select("first_name,last_name").eq("id", id).maybeSingle()) as { first_name: string | null; last_name: string | null } | null;
      return [p?.first_name, p?.last_name].filter(Boolean).join(" ") || "เจ้าของผลงาน";
    },
    async signUrl(path, ttl) {
      const { data, error } = await db.storage.from(PORTFOLIO_BUCKET).createSignedUrl(path, ttl);
      return error || !data ? null : data.signedUrl;
    },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed");
    },
  };
}

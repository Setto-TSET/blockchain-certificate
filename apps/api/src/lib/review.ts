import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Caller } from "./auth";
import { ApiError } from "./handler";
import { PORTFOLIO_BUCKET } from "./upload";
import { staffVerifier } from "./users";
import type { AuditEntry } from "./store";

/**
 * POST /api/review-file (D-043): platform staff review files users uploaded themselves.
 * list → the pending queue with short-lived preview URLs; decide → verified or rejected (rejection needs a note).
 */
export const reviewSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }).strict(),
  z.object({ action: z.literal("decide"), id: z.uuid(), approve: z.boolean(), note: z.string().trim().max(500).optional() }).strict(),
  // D-044: retry putting a verified file on chain after a failed send.
  z.object({ action: z.literal("anchor"), id: z.uuid() }).strict(),
]);

export type ReviewItem = {
  id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string | null;
  owner_id: string; owner_name: string; owner_avatar: string | null; url: string | null;
};
type Row = { id: string; student_id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string | null; file_url: string; review_status: string; deleted_at: string | null };
export type ReviewDb = {
  pending(limit: number): Promise<(Row & { owner_name: string; owner_avatar: string | null })[]>;
  item(id: string): Promise<Row | null>;
  setReview(id: string, v: { review_status: "verified" | "rejected"; reviewed_at: string; reviewed_by: string; reviewed_by_label: string; review_note: string | null }): Promise<boolean>;
  nameOf(id: string): Promise<string>;
  signUrl(path: string, ttlSec: number): Promise<string | null>;
  audit(e: AuditEntry): Promise<void>;
};

/** Anchoring runs after the decision is saved; the route passes the real chain/IPFS pipeline, tests a fake. */
export type Anchor = (c: Caller, itemId: string) => Promise<{ certificate_id: string; status: string; tx_hash: string | null; cid: string | null; doc_hash: string }>;

export async function reviewFiles(c: Caller, input: z.infer<typeof reviewSchema>, d: { db: ReviewDb; now?: Date; anchor?: Anchor }) {
  if (input.action === "anchor") {
    if (!d.anchor) throw new ApiError(503, "chain_unavailable");
    return { id: input.id, review_status: "verified" as const, anchor: await d.anchor(c, input.id) };
  }
  if (input.action === "list") {
    const rows = await d.db.pending(100);
    const items: ReviewItem[] = await Promise.all(rows.map(async (r) => ({
      id: r.id, title: r.title, mime_type: r.mime_type, size_bytes: Number(r.size_bytes), created_at: r.created_at,
      owner_id: r.student_id, owner_name: r.owner_name, owner_avatar: r.owner_avatar, url: await d.db.signUrl(r.file_url, 600),
    })));
    return { items };
  }
  const row = await d.db.item(input.id);
  if (!row || row.deleted_at) throw new ApiError(404, "not_found");
  if (row.student_id === c.id) throw new ApiError(409, "review_own_file");
  const note = input.note?.trim() || null;
  if (!input.approve && !note) throw new ApiError(400, "reject_reason_required");
  const won = await d.db.setReview(row.id, {
    review_status: input.approve ? "verified" : "rejected", reviewed_at: (d.now ?? new Date()).toISOString(), reviewed_by: c.id,
    reviewed_by_label: staffVerifier(await d.db.nameOf(c.id)), review_note: input.approve ? null : note,
  });
  // Compare-and-set on "pending": two staff deciding at once cannot both win.
  if (!won) throw new ApiError(409, "already_reviewed");
  await d.db.audit({ actor_id: c.id, action: input.approve ? "file.verify" : "file.reject", target_type: "portfolio_item", target_id: row.id, meta: note ? { note } : undefined });
  if (!input.approve || !d.anchor) return { id: row.id, review_status: input.approve ? "verified" : "rejected" };
  // The verification stands even if the chain step fails; the response says so and "anchor" retries it.
  try {
    return { id: row.id, review_status: "verified" as const, anchor: await d.anchor(c, row.id) };
  } catch (e) {
    const code = e instanceof ApiError ? e.code : "anchor_failed";
    return { id: row.id, review_status: "verified" as const, anchor_error: code };
  }
}

export function supabaseReviewDb(db: SupabaseClient): ReviewDb {
  const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw new Error("review db error"); return r.data; };
  const COLS = "id, student_id, title, mime_type, size_bytes, created_at, file_url, review_status, deleted_at";
  return {
    async pending(limit) {
      const rows = must(await db.from("portfolio_items").select(`${COLS}, profiles!portfolio_items_student_id_fkey(first_name, last_name, email, avatar_url)`)
        .eq("review_status", "pending").is("deleted_at", null).order("created_at", { ascending: true }).limit(limit)) as unknown as
        (Row & { profiles: { first_name: string | null; last_name: string | null; email: string; avatar_url: string | null } | null })[];
      return rows.map(({ profiles: p, ...r }) => ({ ...r, owner_name: [p?.first_name, p?.last_name].filter(Boolean).join(" ") || p?.email || "—", owner_avatar: p?.avatar_url ?? null }));
    },
    async item(id) { return must(await db.from("portfolio_items").select(COLS).eq("id", id).maybeSingle()) as Row | null; },
    async setReview(id, v) {
      const rows = must(await db.from("portfolio_items").update(v).eq("id", id).eq("review_status", "pending").select("id")) as unknown[];
      return rows.length === 1;
    },
    async nameOf(id) {
      const p = must(await db.from("profiles").select("first_name, last_name, email").eq("id", id).maybeSingle()) as { first_name: string | null; last_name: string | null; email: string } | null;
      return [p?.first_name, p?.last_name].filter(Boolean).join(" ") || p?.email || "เจ้าหน้าที่ระบบ";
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

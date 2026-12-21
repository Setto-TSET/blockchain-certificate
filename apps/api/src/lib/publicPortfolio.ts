import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ApiError } from "./handler";
import { PORTFOLIO_BUCKET } from "./upload";

export const publicPortfolioSchema = z.object({ slug: z.string().max(20) }).strict();
const SLUG = /^[a-z0-9]{10}$/; // 0006 CHECK share_slug_format
const URL_TTL_SEC = 600;

export type PublicProfileRow = {
  id: string; role: string; first_name: string | null; last_name: string | null; bio: string | null; skills: string[] | null;
  university: string | null; education_level: string | null; position: string | null; avatar_url?: string | null;
  address?: string | null; phone?: string | null; email?: string | null; privacy?: unknown; verified_at?: string | null; verified_by_label?: string | null;
  visibility: "public" | "link_only" | "private"; is_active: boolean; deleted_at: string | null;
};
export type PublicCertRow = { id: string; activity_name: string; institution_name: string; issued_at: string | null; expires_at: string | null };
export type SharedItemRow = { id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string; file_url: string };
export type PublicPortfolioDeps = {
  profileBySlug(slug: string): Promise<PublicProfileRow | null>;
  certificates(studentId: string): Promise<PublicCertRow[]>;
  sharedItems(studentId: string): Promise<SharedItemRow[]>;
  signUrl(path: string, ttlSec: number): Promise<string | null>;
};

/**
 * POST /api/public-portfolio (W4 D1 Q2): the page behind /p/:slug, for anyone with the link.
 * Spec §5: never private items; address/phone/email only when the owner opted in (D-042, D-070). Built field by field (allow-list), so a new
 * DB column cannot leak by accident. private / deleted / suspended look exactly like an unknown slug.
 */
/** Book fig 26 (D-042): per-field privacy. Name and education show unless hidden; address, phone and email (D-070) only when the owner opts in. */
export type Privacy = { name: boolean; address: boolean; phone: boolean; email: boolean; education: boolean };
export function privacyOf(raw: unknown): Privacy {
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const flag = (k: keyof Privacy, dflt: boolean) => (typeof o[k] === "boolean" ? (o[k] as boolean) : dflt);
  return { name: flag("name", true), address: flag("address", false), phone: flag("phone", false), email: flag("email", false), education: flag("education", true) };
}

export async function loadPublicPortfolio(slug: string, d: PublicPortfolioDeps) {
  if (!SLUG.test(slug)) throw new ApiError(404, "not_found");
  const p = await d.profileBySlug(slug);
  if (!p || p.visibility === "private" || p.deleted_at !== null || !p.is_active) throw new ApiError(404, "not_found");

  const [certs, items] = await Promise.all([d.certificates(p.id), d.sharedItems(p.id)]);
  const signed = await Promise.all(items.map(async (i) => ({ i, url: await d.signUrl(i.file_url, URL_TTL_SEC) })));
  const pv = privacyOf(p.privacy);
  return {
    profile: {
      first_name: pv.name ? p.first_name : null, last_name: pv.name ? p.last_name : null, role: p.role, bio: p.bio, skills: p.skills ?? [],
      university: pv.education ? p.university : null, education_level: pv.education ? p.education_level : null, position: p.position,
      avatar_url: p.avatar_url ?? null,
      address: pv.address ? (p.address ?? null) : null, phone: pv.phone ? (p.phone ?? null) : null,
      email: pv.email ? (p.email ?? null) : null,
      verified: Boolean(p.verified_at), verified_by_label: p.verified_at ? (p.verified_by_label ?? null) : null,
    },
    certificates: certs.map((c) => ({ id: c.id, activity_name: c.activity_name, institution_name: c.institution_name, issued_at: c.issued_at, expires_at: c.expires_at })),
    items: signed.flatMap(({ i, url }) =>
      url ? [{ id: i.id, title: i.title, mime_type: i.mime_type, size_bytes: Number(i.size_bytes), created_at: i.created_at, url }] : []),
  };
}

export function supabasePublicPortfolioDeps(db: SupabaseClient): PublicPortfolioDeps {
  return {
    async profileBySlug(slug) {
      const { data, error } = await db.from("profiles")
        .select("id,role,first_name,last_name,bio,skills,university,education_level,position,avatar_url,address,phone,email,privacy,verified_at,verified_by_label,visibility,is_active,deleted_at")
        .eq("share_slug", slug).maybeSingle();
      if (error) throw new Error("profile read failed", { cause: error.code });
      return data as PublicProfileRow | null;
    },
    async certificates(studentId) {
      // Only certificates the chain confirmed and the owner has not hidden.
      const { data, error } = await db.from("certificates")
        .select("id,activity_name,issued_at,expires_at,institutions(name)")
        .eq("student_id", studentId).eq("status", "verified").eq("visibility", true)
        .order("issued_at", { ascending: false }).limit(100);
      if (error) throw new Error("certificates read failed", { cause: error.code });
      return (data as unknown as { id: string; activity_name: string; issued_at: string | null; expires_at: string | null; institutions: { name: string } | null }[])
        .map((c) => ({ id: c.id, activity_name: c.activity_name, institution_name: c.institutions?.name ?? "", issued_at: c.issued_at, expires_at: c.expires_at }));
    },
    async sharedItems(studentId) {
      const { data, error } = await db.from("portfolio_items")
        .select("id,title,mime_type,size_bytes,created_at,file_url")
        .eq("student_id", studentId).eq("is_public", true).is("deleted_at", null)
        .order("created_at", { ascending: false }).limit(100);
      if (error) throw new Error("portfolio read failed", { cause: error.code });
      return data as SharedItemRow[];
    },
    async signUrl(path, ttlSec) {
      const { data, error } = await db.storage.from(PORTFOLIO_BUCKET).createSignedUrl(path, ttlSec);
      return error || !data ? null : data.signedUrl;
    },
  };
}

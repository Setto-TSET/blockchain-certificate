import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Authz, Caller } from "./auth";
import { ApiError } from "./handler";
import { SIGNATURE_BUCKET } from "./signature";
import type { AuditEntry } from "./store";

// Same ids as render.ts TEMPLATES (asserted in the test); not imported so this route does not load pdfkit + fonts.
export const TEMPLATE_IDS = ["classic", "modern", "minimal", "award"] as const;

/** "" and whitespace mean "no default"; stored as null. */
const optText = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v ? v : null));

export const templateDefaultsSchema = z.object({
  institution_id: z.uuid(),
  default_template: z.enum(TEMPLATE_IDS).nullable(),
  default_signer_name: optText(80),
  default_signer_title: optText(80),
}).strict();
export type TemplateDefaultsInput = z.infer<typeof templateDefaultsSchema>;
export type TemplateDefaults = Omit<TemplateDefaultsInput, "institution_id">;

export type TemplateDefaultsDb = {
  /** Saved signer + signature path; null = no such institution. */
  current(instId: string): Promise<{ default_signer_name: string | null; default_signature_path: string | null } | null>;
  /** Returns whether the institution row exists (and was updated). */
  updateDefaults(instId: string, d: TemplateDefaults & { default_signature_path?: null }): Promise<boolean>;
  removeSignature(path: string): Promise<void>;
  audit(e: AuditEntry): Promise<void>;
};

/**
 * แม่แบบเกียรติบัตร page: owner/admin set the institution defaults that pre-fill "ให้ระบบสร้างเกียรติบัตร".
 * A signer title without a signer name is dropped (the renderer never prints a title alone, see templateFields).
 */
export async function setTemplateDefaults(
  c: Caller, authz: Authz, input: TemplateDefaultsInput, db: TemplateDefaultsDb,
): Promise<TemplateDefaults & { signature_removed: boolean }> {
  if (!(await authz.isInstAdmin(input.institution_id))) throw new ApiError(403, "forbidden");
  const defaults: TemplateDefaults = {
    default_template: input.default_template,
    default_signer_name: input.default_signer_name,
    default_signer_title: input.default_signer_name ? input.default_signer_title : null,
  };
  const cur = await db.current(input.institution_id);
  if (!cur) throw new ApiError(404, "not_found");
  // D-071: the signature belongs to the saved signer. A new (or cleared) name drops it, so it is never printed under someone else.
  const oldPath = cur.default_signature_path;
  const dropSignature = !!oldPath && cur.default_signer_name !== defaults.default_signer_name;
  if (!(await db.updateDefaults(input.institution_id, dropSignature ? { ...defaults, default_signature_path: null } : defaults))) throw new ApiError(404, "not_found");
  if (dropSignature && oldPath) await db.removeSignature(oldPath).catch(() => undefined);
  await db.audit({ actor_id: c.id, action: "institution.template_defaults", target_type: "institution", target_id: input.institution_id, meta: { ...defaults, signature_removed: dropSignature } });
  return { ...defaults, signature_removed: dropSignature };
}

export function supabaseTemplateDefaultsDb(db: SupabaseClient): TemplateDefaultsDb {
  return {
    async current(instId) {
      const { data, error } = await db.from("institutions").select("default_signer_name,default_signature_path").eq("id", instId).maybeSingle();
      if (error) throw new Error("institutions read failed");
      return data as { default_signer_name: string | null; default_signature_path: string | null } | null;
    },
    async removeSignature(path) {
      const { error } = await db.storage.from(SIGNATURE_BUCKET).remove([path]);
      if (error) throw new Error("signature remove failed");
    },
    async updateDefaults(instId, d) {
      const { data, error } = await db.from("institutions").update(d).eq("id", instId).select("id");
      if (error) throw new Error("institutions update failed"); // never echo the PostgREST message
      return (data ?? []).length > 0;
    },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed"); // the settings change itself already succeeded
    },
  };
}

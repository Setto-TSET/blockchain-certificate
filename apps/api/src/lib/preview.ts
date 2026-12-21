import { z } from "zod";
import type { Authz } from "./auth";
import { ApiError } from "./handler";
import { backgroundOwned, customSchema, type renderAny } from "./customCert";
import { templateFields } from "./issue";
import { bangkokDate, previewCertId, TEMPLATES } from "./render";
import type { Store } from "./store";

const opt = (max: number) => z.string().trim().max(max).optional();
export const previewSchema = z.object({
  institution_id: z.uuid(),
  template: z.enum(TEMPLATES),
  recipient_name: opt(120),
  activity_name: opt(120),
  signer_name: opt(80),
  signer_title: opt(80),
  custom: customSchema.optional(),
}).strict();

type Deps = { store: Pick<Store, "institution">; render: typeof renderAny; now?: () => Date };

/** Watermarked sample of a template with the real institution name/logo (D-050). Nothing is stored or anchored. */
export async function previewCertificate(authz: Authz, input: z.infer<typeof previewSchema>, d: Deps): Promise<Uint8Array> {
  // Issuers preview from the issue form; owner/admin also from the แม่แบบเกียรติบัตร page, even before approval.
  if (!(await authz.canIssue(input.institution_id)) && !(await authz.isInstAdmin(input.institution_id))) throw new ApiError(403, "forbidden");
  const inst = await d.store.institution(input.institution_id);
  if (!inst) throw new ApiError(404, "not_found");
  if (input.custom && !backgroundOwned(input.custom.background_url, inst.id)) throw new ApiError(400, "invalid_input");
  const meta = {
    recipient_name: input.recipient_name || "ชื่อ-นามสกุลผู้รับ",
    activity_name: input.activity_name || "ชื่อกิจกรรม",
    institution_name: inst.name,
    issue_date: bangkokDate((d.now ?? (() => new Date()))()),
    ...templateFields({ template: input.template, signer_name: input.signer_name || undefined, signer_title: input.signer_title || undefined, custom: input.custom }, inst),
  };
  return d.render(meta, previewCertId(), undefined, { preview: true });
}

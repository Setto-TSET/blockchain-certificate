import { CERT_TEMPLATES, type CertTemplate } from '../../services/certificates'
import type { Institution } from '../../services/institutions'

export type TemplateChoice = { template: CertTemplate; signer_name: string; signer_title: string }

/** GLOSSARY (D-050): the 4 ready-made แม่แบบเกียรติบัตร. Shared by the issue form and the แม่แบบเกียรติบัตร page. */
export const TEMPLATE_LABEL: Record<CertTemplate, { title: string; desc: string }> = {
  classic: { title: 'ทางการ', desc: 'กรอบเส้นคู่ ข้อความกึ่งกลาง' },
  modern: { title: 'ทันสมัย', desc: 'แถบสีด้านซ้าย ชื่อผู้รับตัวใหญ่' },
  minimal: { title: 'มินิมอล', desc: 'เรียบ โล่ง ไม่มีกรอบ' },
  award: { title: 'รางวัล', desc: 'กรอบสีทอง ใช้กับเกียรติบัตรรางวัล' },
}

export const isCertTemplate = (v: unknown): v is CertTemplate => typeof v === 'string' && (CERT_TEMPLATES as readonly string[]).includes(v)

/** Start from the institution's ค่าเริ่มต้น (0024); the issuer may still change them per certificate. */
export function initialChoice(inst: Pick<Institution, 'default_template' | 'default_signer_name' | 'default_signer_title'>): TemplateChoice {
  const signer_name = inst.default_signer_name ?? ''
  return {
    template: isCertTemplate(inst.default_template) ? inst.default_template : 'classic',
    signer_name,
    signer_title: signer_name ? inst.default_signer_title ?? '' : '',
  }
}

/** Server preview errors: known codes (sign-in, permission, rate limit) explain themselves; a server fault becomes preview_failed. */
export const previewError = (code: string) => (code === 'internal_error' ? 'preview_failed' : code)

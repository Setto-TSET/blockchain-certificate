import { useQuery } from '@tanstack/react-query'
import { KeepWords } from '../../components/ui/KeepWords'

/** Picture of the certificate for anyone who checks it, with its code and QR code blurred (D-081). */
export function CertPreview({ cid, docHash, name }: { cid: string; docHash: string; name: string }) {
  const q = useQuery({
    queryKey: ['cert-preview', cid, docHash],
    queryFn: async () => (await import('./verify/preview')).previewOf(cid, docHash),
    retry: false, staleTime: Infinity,
  })
  return (
    <div className="border-t border-rule p-6 md:px-10">
      {q.isPending && (
        <div aria-busy="true" aria-label="กำลังโหลดภาพตัวอย่าง" className="skeleton max-w-3xl">
          <div className="skel-block aspect-[842/595] w-full rounded-md" />
        </div>
      )}
      {q.data && (
        <figure className="flex max-w-3xl flex-col gap-2">
          <img src={q.data} alt={`ภาพตัวอย่างเกียรติบัตร ${name}`} className="w-full rounded-md border border-rule" />
          <figcaption className="text-ink-soft"><KeepWords>ภาพตัวอย่าง ระบบเบลอรหัสและคิวอาร์โค้ดไว้ จะเห็นได้เมื่อเจ้าของแชร์ลิงก์ให้</KeepWords></figcaption>
        </figure>
      )}
      {!q.isPending && !q.data && <p className="text-ink-soft">แสดงภาพตัวอย่างไม่ได้ในขณะนี้ ผลการตรวจสอบด้านบนยังใช้ได้ตามปกติ</p>}
    </div>
  )
}

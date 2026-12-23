import type { CertTemplate } from '../../services/certificates'

/** A small drawing of each layout so the choice is visible before asking the server for a preview. */
export function TemplateThumb({ t }: { t: CertTemplate }) {
  return (
    <span aria-hidden="true" data-theme="light" className="relative block aspect-[842/595] w-full overflow-hidden rounded-sm bg-paper">
      {t === 'classic' && <span className="absolute inset-1.5 border-2 border-double border-ink" />}
      {t === 'modern' && <span className="absolute inset-y-0 left-0 w-1/4 border-r-2 border-ink bg-brand" />}
      {t === 'award' && <span className="absolute inset-1 border-4 border-amber" />}
      <span className={`absolute top-[38%] h-1.5 rounded-full bg-ink ${t === 'modern' ? 'left-[34%] w-2/5' : 'left-1/4 w-1/2'}`} />
      <span className={`absolute top-[54%] h-1 rounded-full bg-ink-soft ${t === 'modern' ? 'left-[34%] w-1/3' : 'left-1/3 w-1/3'}`} />
      {t === 'minimal' && <span className="absolute left-[44%] top-[30%] h-px w-[12%] bg-ink" />}
      <span className="absolute bottom-1.5 right-1.5 size-3 bg-ink" />
    </span>
  )
}

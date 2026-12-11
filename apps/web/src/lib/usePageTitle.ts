import { useEffect } from 'react'

const SITE = 'CertChain'
const HOME = 'CertChain — แฟ้มสะสมผลงานและตรวจสอบเกียรติบัตรบนบล็อกเชน'

/** "<page> · CertChain" in the tab, history and bookmarks; back to the home title when the page closes (review #7). */
export function usePageTitle(title: string | null | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE}` : HOME
    return () => { document.title = HOME }
  }, [title])
}

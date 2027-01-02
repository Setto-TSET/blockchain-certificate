import { useEffect } from 'react'
import { Link, useRouteError } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { isChunkLoadError, reloadForNewBuild } from '../lib/chunkReload'

/** Route-level error page (replaces React Router's developer screen). */
export function RouteError() {
  const error = useRouteError()
  const stale = isChunkLoadError(error)

  useEffect(() => {
    if (stale) reloadForNewBuild()
  }, [stale])

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4 py-12">
      <h1 className="font-display text-3xl">{stale ? 'มีเวอร์ชันใหม่ของเว็บ' : 'เปิดหน้านี้ไม่สำเร็จ'}</h1>
      <p className="leading-relaxed text-ink-soft">
        {stale
          ? 'ระบบเพิ่งอัปเดต กดโหลดหน้าใหม่เพื่อใช้เวอร์ชันล่าสุด ข้อมูลของคุณยังอยู่ครบ'
          : 'ระบบขัดข้องชั่วคราว ลองโหลดหน้าใหม่อีกครั้ง หากยังไม่ได้ให้ติดต่อผู้ดูแลระบบ'}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={() => window.location.reload()}>โหลดหน้าใหม่</Button>
        <Link to="/" reloadDocument className="inline-flex min-h-12 items-center rounded-full border border-field px-6 font-medium">กลับหน้าหลัก</Link>
      </div>
    </main>
  )
}

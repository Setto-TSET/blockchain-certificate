import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { PauseIcon, PlayIcon } from '../../components/ui/Icons'
import { prefersReducedMotion } from '../../lib/motion'
import type { SceneProps } from './CertificateScene'

/** False without WebGL 2, and where it would be drawn by the processor (no graphics card for it). */
function hasGraphics() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return gl !== null
}

/** Asked before the page is laid out: the certificate has half of the top band (VerifyTool, from the same width). */
export const wants3D = () => !prefersReducedMotion() && window.matchMedia('(min-width: 85rem)').matches && hasGraphics()

/** A decoration that breaks disappears; it must not take the page with it. */
class Quiet extends Component<{ children: ReactNode; onFail: () => void }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.broken ? null : this.props.children }
}

/** The 3D certificate of the home page (D-091). Only a decoration: Three.js is asked for after the page has loaded and the
 *  browser is idle, so the heading and the file box never wait for it. Everything it does, the file box does too.
 *  It floats without end, so it has a button that stops it (WCAG 2.2.2), and it rests while it is off the screen. */
export function HeroCertificate({ takesFiles, busy, onFail }: { takesFiles: boolean; busy: boolean; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [scene, setScene] = useState<{ Scene: ComponentType<SceneProps>; look: SceneProps['look'] } | null>(null)
  const [fileNear, setFileNear] = useState(false)
  const [inView, setInView] = useState(true)
  const [stopped, setStopped] = useState(false)

  useEffect(() => {
    let gone = false
    let timer: number | undefined
    const load = async () => {
      if (gone) return
      const [{ CertificateScene }] = await Promise.all([import('./CertificateScene'), document.fonts?.load('600 96px "Noto Sans Thai"', 'เกียรติบัตร')])
      if (gone || !box.current) return
      const css = getComputedStyle(box.current)
      const colour = (name: string) => css.getPropertyValue(`--${name}`).trim()
      setScene({ Scene: CertificateScene, look: { paper: colour('paper'), ink: colour('ink'), rule: colour('rule'), deep: colour('deep'), mint: colour('mint'), brand: colour('brand'), seal: colour('seal') } })
    }
    const whenIdle = () => { timer = window.setTimeout(() => void load().catch(() => { if (!gone) onFail() }), 300) }
    if (document.readyState === 'complete') whenIdle()
    else window.addEventListener('load', whenIdle, { once: true })
    return () => { gone = true; window.clearTimeout(timer); window.removeEventListener('load', whenIdle) }
  }, [onFail])

  useEffect(() => {
    const view = new IntersectionObserver((seen) => setInView(seen.some((e) => e.isIntersecting)))
    view.observe(box.current!)
    return () => view.disconnect()
  }, [])

  // dragover comes again and again while a file is over the page, and stops when it is dropped or leaves.
  useEffect(() => {
    let timer: number | undefined
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      setFileNear(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setFileNear(false), 500)
    }
    window.addEventListener('dragover', onDragOver)
    return () => { window.clearTimeout(timer); window.removeEventListener('dragover', onDragOver) }
  }, [])

  const motionLabel = stopped ? 'เล่นการเคลื่อนไหว' : 'หยุดการเคลื่อนไหว'
  // data-theme: a document keeps its colours in the dark theme (DESIGN_SYSTEM §2). The drawing goes to the edge of the page
  // and up to the heading, so a sheet that floats or turns is not cut off.
  return (
    <div className="absolute inset-x-0 -inset-y-10">
      <Quiet onFail={onFail}>
        <div ref={box} aria-hidden="true" data-theme="light" className="absolute inset-y-0 -left-10 -right-12 select-none xl:-left-16">
          {scene && <div className="animate-veil absolute inset-0"><scene.Scene look={scene.look} mode={busy ? 'checking' : fileNear && takesFiles ? 'ready' : 'rest'} floats={inView && !stopped} /></div>}
        </div>
        {scene && (
          <button type="button" aria-label={motionLabel} title={motionLabel} onClick={() => setStopped(!stopped)}
            className="absolute bottom-6 left-0 grid size-11 place-items-center rounded-full border border-field bg-paper transition-colors duration-150 hover:bg-surface">
            {stopped ? <PlayIcon /> : <PauseIcon />}
          </button>
        )}
      </Quiet>
    </div>
  )
}

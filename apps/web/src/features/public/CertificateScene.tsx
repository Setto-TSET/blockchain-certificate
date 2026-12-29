import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { BackSide, CanvasTexture, MathUtils, PlaneGeometry, SRGBColorSpace, type Group, type Mesh, type MeshBasicMaterial } from 'three'

/** Colours from the tokens in index.css; this file has none of its own. */
type Look = Record<'paper' | 'ink' | 'rule' | 'deep' | 'mint' | 'brand' | 'seal', string>
/** `ready`: a file is dragged over the page. `checking`: the answer is on its way. `floats`: drifts and leans to the mouse. */
export type SceneProps = { look: Look; mode: 'rest' | 'ready' | 'checking'; floats: boolean }

const W = 2.83
const H = 2
const SEAL = { x: 0.86, y: -0.4, r: 0.36 }
const bend = (x: number) => -0.06 * x * x

function draw(paint: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1415
  canvas.height = 1000
  paint(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** The front of the sheet: a sample with no name, no code and no QR (D-080). */
const drawFront = (look: Look) => draw((g) => {
  const bar = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.beginPath(); g.roundRect(x - w / 2, y, w, h, h / 2); g.fill() }
  g.fillStyle = look.paper
  g.fillRect(0, 0, 1415, 1000)
  g.strokeStyle = look.deep
  g.lineWidth = 14
  g.strokeRect(44, 44, 1327, 912)
  g.strokeStyle = look.brand
  g.lineWidth = 5
  g.strokeRect(70, 70, 1275, 860)
  g.fillStyle = look.ink
  g.font = '600 132px "Noto Sans Thai", sans-serif'
  g.textAlign = 'center'
  g.fillText('เกียรติบัตร', 707, 300)
  bar(707, 362, 150, 10, look.brand)
  bar(707, 446, 660, 34, look.deep)
  bar(707, 532, 880, 18, look.rule)
  bar(707, 576, 740, 18, look.rule)
  bar(400, 780, 330, 5, look.ink)
  bar(400, 812, 230, 18, look.rule)
  // Where the seal comes down.
  g.strokeStyle = look.rule
  g.lineWidth = 5
  g.setLineDash([16, 12])
  g.beginPath()
  g.arc(707 + SEAL.x * 500, 500 - SEAL.y * 500, SEAL.r * 470, 0, Math.PI * 2)
  g.stroke()
})

/** The back: the mark of the site (components/BrandMark.tsx). Mirrored, because it is seen from behind. */
const drawBack = (look: Look) => draw((g) => {
  g.fillStyle = look.deep
  g.fillRect(0, 0, 1415, 1000)
  g.strokeStyle = look.mint
  g.lineWidth = 5
  g.strokeRect(60, 60, 1295, 880)
  g.translate(1415, 0)
  g.scale(-1, 1)
  g.translate(707 - 16 * 17, 500 - 16 * 17)
  g.scale(17, 17)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = 3.2
  g.stroke(new Path2D('M22.5 9.5A9.2 9.2 0 1 0 22.5 22.5'))
  g.fillStyle = look.mint
  for (const y of [9.5, 22.5]) { g.beginPath(); g.arc(22.5, y, 2.6, 0, Math.PI * 2); g.fill() }
  g.strokeStyle = look.paper
  g.lineWidth = 2.2
  g.stroke(new Path2D('M12.6 16.2l2.4 2.4 4.4-4.8'))
})

const step = (t: number, from: number, to: number) => MathUtils.clamp((t - from) / (to - from), 0, 1)
const easeOut = (p: number) => 1 - (1 - p) ** 3
// Seconds: the sheet turns in, the seal rises over it, is pressed down, and the sheet gives way once.
const RISE = 0.7
const PRESS = 1.15
const DOWN = 1.4
const END = 2.7
const REST = { x: -0.18, y: -0.3, z: 0.03 }

function Certificate({ look, mode, floats }: SceneProps) {
  const sheet = useRef<Group>(null)
  const seal = useRef<Group>(null)
  const wave = useRef<Mesh>(null)
  const age = useRef(0) // since the sheet came in
  const drift = useRef(0) // the clock of the floating; stands still when the sheet does
  const time = useRef(0) // of the stamping that runs now
  const height = useRef({ now: 1, from: 1 }) // of the seal: 0 on the sheet, 1 raised
  const pointer = useRef({ x: 0, y: 0 })
  const lean = useRef({ x: 0, y: 0 })
  const turn = useRef({ x: 0, y: 0 }) // by hand
  const grip = useRef<{ x: number; y: number } | null>(null)
  const { viewport, invalidate, gl } = useThree()

  const [front, back] = useMemo(() => [drawFront(look), drawBack(look)], [look])
  const paper = useMemo(() => {
    const plane = new PlaneGeometry(W, H, 48, 1)
    const at = plane.attributes.position!
    for (let i = 0; i < at.count; i++) at.setZ(i, bend(at.getX(i)))
    plane.computeVertexNormals()
    return plane
  }, [])
  useEffect(() => () => { front.dispose(); back.dispose(); paper.dispose() }, [front, back, paper])
  useEffect(() => invalidate(), [mode, floats, invalidate])

  // On the window: a hand that turns the sheet may leave it, and the sheet leans towards the mouse from anywhere.
  useEffect(() => {
    const canvas = gl.domElement
    const onMove = (e: PointerEvent) => {
      if (grip.current) {
        turn.current.y += (e.clientX - grip.current.x) * 0.011
        turn.current.x = MathUtils.clamp(turn.current.x + (e.clientY - grip.current.y) * 0.006, -0.5, 0.5)
        grip.current = { x: e.clientX, y: e.clientY }
      } else if (e.pointerType === 'touch' || canvas.getBoundingClientRect().bottom < 0) return
      else pointer.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 }
      invalidate()
    }
    const letGo = () => {
      if (!grip.current) return
      grip.current = null
      canvas.style.cursor = 'grab'
      turn.current.y = MathUtils.euclideanModulo(turn.current.y + Math.PI, Math.PI * 2) - Math.PI // the short way back
      invalidate()
    }
    window.addEventListener('pointermove', onMove)
    const ends = ['pointerup', 'pointercancel', 'blur'] as const
    ends.forEach((end) => window.addEventListener(end, letGo))
    return () => {
      window.removeEventListener('pointermove', onMove)
      ends.forEach((end) => window.removeEventListener(end, letGo))
    }
  }, [gl, invalidate])

  useFrame((state, delta) => {
    if (!sheet.current || !seal.current || !wave.current) return
    const d = Math.min(delta, 0.05) // the first frame after a rest would jump
    age.current += d
    const held = mode !== 'rest' // the answer is not known yet: the seal must not come down
    const t = (time.current = held ? END : Math.min(time.current + d, END))

    const l = lean.current
    const s = turn.current
    const aim = { x: floats ? pointer.current.y * 0.14 : 0, y: floats ? pointer.current.x * 0.24 : 0 }
    l.x = MathUtils.damp(l.x, aim.x, 5, d)
    l.y = MathUtils.damp(l.y, aim.y, 5, d)
    if (!grip.current) {
      s.x = MathUtils.damp(s.x, 0, 3.5, d)
      s.y = MathUtils.damp(s.y, 0, 3.5, d)
    }
    const enter = easeOut(step(age.current, 0, 1))
    const k = Math.max(t - DOWN, 0) * 9
    const give = k * Math.exp(1 - k) * 0.1 // goes down once and comes back, no bounce
    if (floats && !grip.current) drift.current += d * step(age.current, DOWN, END) // starts slowly, after the first stamp
    const f = drift.current
    sheet.current.rotation.set(REST.x + l.x + s.x + give + Math.sin(f * 0.7) * 0.05, REST.y + l.y + s.y + give - (1 - enter) * 1.1 + Math.sin(f * 0.5) * 0.09, REST.z + Math.sin(f * 0.6) * 0.015)
    sheet.current.position.set(0, (enter - 1) * 0.35 + Math.sin(f) * 0.07, -give)

    const h = height.current
    if (held) h.now = MathUtils.damp(h.now, mode === 'checking' && floats ? 0.8 + 0.25 * Math.sin(age.current * 4) : 0.8, 7, d)
    else if (t < DOWN) h.now = MathUtils.lerp(h.from, 1, easeOut(step(t, RISE, PRESS))) * (1 - step(t, PRESS, DOWN) ** 2)
    else h.now = MathUtils.damp(h.now, 0, 7, d)
    seal.current.visible = seal.current.visible || held || t > RISE
    seal.current.scale.setScalar(MathUtils.damp(seal.current.scale.x, seal.current.visible ? 1 : 0.001, 9, d))
    seal.current.position.z = h.now * 0.9
    seal.current.rotation.z = h.now * -0.5

    const out = step(t, DOWN, END)
    wave.current.visible = out > 0 && out < 1
    wave.current.scale.setScalar(1 + easeOut(out) * 0.9)
    ;(wave.current.material as MeshBasicMaterial).opacity = 0.6 * (1 - out)

    const off = Math.abs(l.x - aim.x) + Math.abs(l.y - aim.y) + (grip.current ? 0 : Math.abs(s.x) + Math.abs(s.y)) + (held ? Math.abs(h.now - 0.8) : h.now)
    if (floats || t < END || off > 0.001) state.invalidate()
  })

  const hand = (cursor: string) => () => { if (!grip.current) gl.domElement.style.cursor = cursor }
  const take = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    grip.current = { x: e.clientX, y: e.clientY }
    gl.domElement.style.cursor = 'grabbing'
  }
  const stamp = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4 || mode !== 'rest' || time.current < END) return // the end of a turn, or the seal is on its way
    height.current.from = height.current.now
    time.current = RISE
    invalidate()
  }

  return (
    <group scale={Math.min(viewport.width / 3.5, 1.3)}>
      <group ref={sheet}>
        <group onPointerDown={take} onClick={stamp} onPointerOver={hand('grab')} onPointerOut={hand('')}>
          <mesh geometry={paper} receiveShadow><meshLambertMaterial map={front} /></mesh>
          <mesh geometry={paper}><meshLambertMaterial map={back} side={BackSide} /></mesh>
        </group>
        <mesh ref={wave} position={[SEAL.x, SEAL.y, bend(SEAL.x) + 0.02]} visible={false}>
          <ringGeometry args={[SEAL.r, SEAL.r + 0.025, 64]} />
          <meshBasicMaterial color={look.seal} transparent depthTest={false} />
        </mesh>
        {/* On the slope of the bent sheet, just clear of it: seen from behind, the seal must not come through. */}
        <group position={[SEAL.x, SEAL.y, bend(SEAL.x) + 0.045]} rotation-y={0.12 * SEAL.x}>
          <group ref={seal} scale={0.001} visible={false}>
            <mesh castShadow rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[SEAL.r, SEAL.r, 0.07, 72]} />
              <meshLambertMaterial color={look.seal} />
            </mesh>
            <group position-z={0.036}>
              <mesh><torusGeometry args={[0.305, 0.013, 12, 72]} /><meshStandardMaterial color={look.paper} roughness={0.5} /></mesh>
              <mesh><torusGeometry args={[0.262, 0.007, 12, 72]} /><meshStandardMaterial color={look.paper} roughness={0.5} /></mesh>
              {/* The check: two strokes with round ends that meet at the bottom. */}
              <mesh position={[-0.076, -0.03, 0]} rotation-z={Math.PI / 4}><capsuleGeometry args={[0.026, 0.108, 8, 16]} /><meshStandardMaterial color={look.paper} roughness={0.5} /></mesh>
              <mesh position={[0.05, 0.012, 0]} rotation-z={-Math.PI / 4}><capsuleGeometry args={[0.026, 0.226, 8, 16]} /><meshStandardMaterial color={look.paper} roughness={0.5} /></mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

/** `demand`: nothing is drawn while nothing moves. `flat`: the colours of the tokens, not those of a film. */
export function CertificateScene(props: SceneProps) {
  return (
    <Canvas flat className="touch-pan-y" frameloop="demand" dpr={[1, 2]} shadows="percentage" camera={{ position: [0, 0, 5.2], fov: 35 }}>
      <ambientLight intensity={2} />
      <directionalLight position={[-2, 3.2, 5]} intensity={1.7} castShadow shadow-mapSize={[1024, 1024]} />
      <Certificate {...props} />
    </Canvas>
  )
}

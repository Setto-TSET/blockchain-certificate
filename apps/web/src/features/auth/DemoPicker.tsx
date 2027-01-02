import { useNavigate } from 'react-router-dom'
import { DEMO_INST_ID, DEMO_ROLES, setDemoRole, type DemoRole } from '../../lib/demo'

const START: Record<DemoRole, string> = {
  learner: '/me/documents',
  issuer: `/institution/${DEMO_INST_ID}/certificates/issue`,
  institution_admin: `/institution/${DEMO_INST_ID}/certificates`,
  platform_admin: '/admin/dashboard',
  super_admin: '/admin/dashboard',
}

/** D-028: replaces the login form in demo mode. Picking a role signs in as sample data; nothing is checked or stored server-side. */
export function DemoPicker({ staffOnly = false }: { staffOnly?: boolean }) {
  const navigate = useNavigate()
  const roles = DEMO_ROLES.filter((r) => START[r.role].startsWith('/admin/') === staffOnly)
  return (
    <div className="flex flex-col gap-4">
      <p>โหมดเดโมไม่ต้องใช้รหัสผ่าน เลือกบทบาทเพื่อเข้าดูหน้าจอด้วยข้อมูลตัวอย่าง</p>
      <ul className="flex flex-col gap-3">
        {roles.map((r) => (
          <li key={r.role}>
            <button
              type="button"
              onClick={() => {
                setDemoRole(r.role)
                navigate(START[r.role], { replace: true })
              }}
              className="group flex min-h-11 w-full flex-col items-start rounded-[1.75rem] border border-field bg-paper px-6 py-3 text-left transition-colors duration-150 hover:bg-brand"
            >
              <span className="font-semibold">{r.label}</span>
              <span className="text-ink-soft group-hover:text-ink">{r.hint}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DemoBanner() {
  return (
    <p role="status" data-demo-banner className="border-b-4 border-amber bg-deep px-4 py-2 text-center font-medium text-on-dark">
      โหมดเดโม — ข้อมูลทั้งหมดเป็นข้อมูลตัวอย่าง ไม่ได้บันทึกลงระบบหรือบล็อกเชนจริง
    </p>
  )
}

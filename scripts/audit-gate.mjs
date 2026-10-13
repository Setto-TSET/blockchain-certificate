// Fails only on high/critical advisories reachable outside the contracts package.
// contracts (Hardhat 2 dev toolchain) is report-only, see docs/plan/DECISIONS.md D-011.
// Fails closed: any unexpected audit result is a failure.
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

export function evaluate(status, stdout, error) {
  if (error) return { ok: false, lines: [`audit-gate: spawn failed: ${error.message}`] }
  if (status !== 0 && status !== 1) return { ok: false, lines: [`audit-gate: pnpm audit exited ${status}`] }
  let json
  try {
    json = JSON.parse(stdout)
  } catch {
    return { ok: false, lines: ['audit-gate: could not parse pnpm audit output'] }
  }
  if (!json || typeof json !== 'object' || json.error)
    return { ok: false, lines: ['audit-gate: pnpm audit returned an error', JSON.stringify(json?.error ?? json)] }
  const adv = json.advisories
  if (!adv || typeof adv !== 'object' || Array.isArray(adv))
    return { ok: false, lines: ['audit-gate: no advisories object in pnpm audit output'] }
  const bad = Object.values(adv).filter(
    (a) =>
      ['high', 'critical'].includes(a.severity) &&
      a.findings.some((f) => f.paths.some((p) => !p.startsWith('contracts>'))),
  )
  if (bad.length)
    return { ok: false, lines: bad.map((a) => `${a.severity} ${a.module_name} ${a.vulnerable_versions} ${a.url}`) }
  return { ok: true, lines: ['audit-gate: no high/critical advisories outside contracts'] }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = spawnSync('pnpm audit --json', {
    shell: true, // fixed command string (no args array): pnpm.cmd can't be spawned directly on Windows
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  })
  const res = evaluate(r.status, r.stdout, r.error)
  console[res.ok ? 'log' : 'error'](res.lines.join('\n'))
  process.exit(res.ok ? 0 : 1)
}

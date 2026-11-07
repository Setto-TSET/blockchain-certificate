// THESIS_MAP experiment 4: response time of verification, N runs against the real chain and DB.
//   pnpm -C apps/api bench:verify <certificate-id> [runs=100]
// Times verifyCertificate() in-process (chain read + DB read + hash check), the work behind POST /api/verify-certificate
// minus Turnstile and the HTTP hop, which a script cannot pass and which depend on the visitor's network.
// Prints only timings and the public status.
import { performance } from "node:perf_hooks";
import { contractRegistry } from "../src/lib/registry";
import { supabaseStore } from "../src/lib/store";
import { verifyCertificate } from "../src/lib/verify";

const [id, runsArg = "100"] = process.argv.slice(2);
const runs = Number(runsArg);
if (!id || !/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(runs) || runs < 1) {
  console.error("usage: bench-verify.ts <certificate-id> [runs=100]");
  process.exit(1);
}

const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;

async function main() {
  const d = { store: supabaseStore(), reg: contractRegistry() };
  const first = await verifyCertificate({ id }, d); // warm-up: connections and ABI, not counted
  const ms: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    const r = await verifyCertificate({ id }, d);
    ms.push(performance.now() - t0);
    if (r.status !== first.status) throw new Error(`status changed during the run: ${first.status} → ${r.status}`);
  }
  const s = [...ms].sort((a, b) => a - b);
  const mean = ms.reduce((a, b) => a + b, 0) / ms.length;
  const f = (x: number) => x.toFixed(0);
  console.log(`status: ${first.status}`);
  console.log(`runs: ${runs}`);
  console.log(`| ครั้ง | เฉลี่ย (ms) | p50 | p95 | ต่ำสุด | สูงสุด |`);
  console.log(`|---:|---:|---:|---:|---:|---:|`);
  console.log(`| ${runs} | ${f(mean)} | ${f(pct(s, 50))} | ${f(pct(s, 95))} | ${f(s[0]!)} | ${f(s[s.length - 1]!)} |`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : "bench failed");
  process.exitCode = 1;
});

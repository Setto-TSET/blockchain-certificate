// D-073 prototype: prints names onto a blank certificate design, offline (no DB, no chain, nothing uploaded).
//   pnpm -C apps/api exec tsx scripts/render-custom-sample.ts <outDir> [background.png|jpg] [x y size #color] [names...]
// Without a background it draws a plain framed placeholder design. Defaults: x=0.5 y=0.5 size=40 #16283f.
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { customSchema, renderCustomCertificate } from "../src/lib/customCert";
import { makePng } from "../src/lib/testPng";

const [outDir, bgPath, x = "0.5", y = "0.5", size = "40", color = "#16283f", ...rest] = process.argv.slice(2);
if (!outDir) {
  console.error("usage: render-custom-sample.ts <outDir> [background|-] [x y size #color] [names...]");
  process.exit(1);
}
const names = rest.length ? rest : ["สมหญิง ใจดี", "นายสมชาย รักเรียนยิ่งกว่าใครในโรงเรียนแห่งนี้ทั้งหมด", "Jane Doe"];

// Placeholder design at 2× page size: cream paper, navy double frame, gold band.
const placeholder = () => makePng(1684, 1190, (px, py) => {
  const edge = Math.min(px, py, 1683 - px, 1189 - py);
  if ((edge >= 40 && edge < 52) || (edge >= 64 && edge < 68)) return [22, 40, 63];
  if (py > 300 && py < 316 && px > 500 && px < 1184) return [166, 124, 46];
  return [252, 248, 238];
});
const bg = bgPath && bgPath !== "-" ? new Uint8Array(readFileSync(bgPath)) : placeholder();
const layout = customSchema.parse({
  background_url: "https://local.sample/bg", name_x: Number(x), name_y: Number(y), name_size: Number(size), name_color: color,
});

mkdirSync(outDir, { recursive: true });
void (async () => {
  for (const [i, name] of names.entries()) {
    const bytes = await renderCustomCertificate(name, layout, randomUUID(), "https://certchain-web.vercel.app", { fetchBackground: async () => bg });
    const out = join(outDir, `custom-${i + 1}.pdf`);
    writeFileSync(out, bytes);
    console.log(`${out} sha256=${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}…`);
  }
})();

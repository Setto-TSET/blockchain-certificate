// Renders every ```mermaid block of a Markdown file (default docs/diagrams.md) to docs/diagrams/NN-<name>.png (2x)
// and .svg for the thesis. NN counts on from `first` (default 1) so several files can share the folder.
// Usage: bash scripts/render-diagrams.sh [file.md first] (installs mermaid into a temp dir, then runs this).
//   node scripts/render-diagrams.mjs <mermaid.min.js> <playwright module dir> [file.md] [first]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [mermaidJs, playwrightDir, source = "docs/diagrams.md", first = "1"] = process.argv.slice(2);
const { chromium } = createRequire(join(playwrightDir, "package.json"))("playwright");

const md = readFileSync(join(root, source), "utf8");
// Each block names its output file on its first line: %% file: <name>
const blocks = [...md.matchAll(/^```mermaid\n%% file: ([a-z0-9-]+)\n([\s\S]*?)^```$/gm)].map((m) => ({ name: m[1], code: m[2] }));

const font = readFileSync(join(root, "apps/api/assets/Sarabun-Regular.ttf")).toString("base64");
const out = join(root, "docs/diagrams");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 1200 } });
await page.setContent(`<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Sarabun; src: url(data:font/ttf;base64,${font}); }
  body { margin: 0; background: #fff; font-family: Sarabun; }
  #d { display: inline-block; padding: 24px; }
</style><div id="d"></div>`);
await page.addScriptTag({ content: readFileSync(mermaidJs, "utf8") });
await page.evaluate(() => document.fonts.load("16px Sarabun"));
await page.evaluate(() => window.mermaid.initialize({
  startOnLoad: false, theme: "neutral", fontFamily: "Sarabun", themeVariables: { fontFamily: "Sarabun", fontSize: "16px" },
  er: { useMaxWidth: false }, sequence: { useMaxWidth: false, mirrorActors: false }, xyChart: { width: 900, height: 500 },
}));

for (const [i, b] of blocks.entries()) {
  const name = `${String(i + Number(first)).padStart(2, "0")}-${b.name}`;
  const svg = await page.evaluate(async ([code, id]) => (await window.mermaid.render(id, code)).svg, [b.code, `m${i}`]);
  await page.evaluate((s) => { document.getElementById("d").innerHTML = s; }, svg);
  writeFileSync(join(out, `${name}.svg`), svg);
  await page.locator("#d").screenshot({ path: join(out, `${name}.png`) });
  console.log(name);
}
await browser.close();

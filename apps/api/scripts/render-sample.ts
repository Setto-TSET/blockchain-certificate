// Renders one certificate with the real template, offline (no DB, no chain). Used for the demo original and the
// /verify test fixtures (D-035), including deliberate forgeries that reuse a real id with another name.
//   pnpm -C apps/api exec tsx scripts/render-sample.ts <out.pdf> <id> <recipient> <activity> <institution> <YYYY-MM-DD> [appUrl] [template]
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { renderCertificate, type RenderMeta } from "../src/lib/render";

const [out, id, recipient_name, activity_name, institution_name, issue_date, appUrl = "https://certchain-web.vercel.app", template] = process.argv.slice(2);
if (!out || !id || !recipient_name || !activity_name || !institution_name || !issue_date) {
  console.error("usage: render-sample.ts <out.pdf> <id> <recipient> <activity> <institution> <YYYY-MM-DD> [appUrl] [template]");
  process.exit(1);
}
void renderCertificate({ recipient_name, activity_name, institution_name, issue_date, template: template as RenderMeta["template"] }, id, appUrl).then((bytes) => {
  writeFileSync(out, bytes);
  console.log(`${out} sha256=${createHash("sha256").update(bytes).digest("hex")}`);
});

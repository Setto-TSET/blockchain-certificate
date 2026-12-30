#!/usr/bin/env bash
# Builds the /verify test files (D-035) from the demo original, public/demo/certificate.pdf.
# Needs poppler (pdftoppm) and ImageMagick 6 (convert). Output is committed; re-run only when the template changes.
#   bash apps/web/scripts/make-verify-fixtures.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
SRC=apps/web/public/demo/certificate.pdf
OUT=apps/web/e2e/fixtures/verify
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

ID=00000000-0000-4000-8000-0000000000c1
# A forgery: the real certificate's id (so the QR code and printed id are genuine) on someone else's name.
pnpm -s -C apps/api exec tsx scripts/render-sample.ts "$TMP/forged.pdf" "$ID" "สมชาย ปลอมแปลง" \
  "ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5" "วิทยาลัยเทคโนโลยีตัวอย่าง" 2026-10-16 >/dev/null

cp "$SRC" "$OUT/original.pdf"
# Same content, different bytes (what "save as" or a metadata edit does).
sed 's/CertChain/CertChaiN/' "$SRC" > "$OUT/resaved.pdf"
cp "$TMP/forged.pdf" "$OUT/forged.pdf"

pdftoppm -r 150 -png -singlefile "$SRC" "$TMP/page"
pdftoppm -r 150 -png -singlefile "$TMP/forged.pdf" "$TMP/forged"

convert "$TMP/page.png" -quality 30 "$OUT/scan-q30.jpg"
convert "$TMP/page.png" -resize 50% -quality 70 "$OUT/small.jpg"
# A phone photo: slightly rotated, warm paper, a little blur, on a darker background.
convert "$TMP/page.png" -background '#6b6157' -rotate 3 -fill '#f3ead8' -colorize 10% -blur 0x0.6 -quality 80 "$OUT/photo-rotated.jpg"
# Signed by hand across the blank area under the date.
convert "$TMP/page.png" -fill none -stroke '#1a2a7a' -strokewidth 6 \
  -draw "bezier 520,860 600,760 680,960 760,840" -draw "bezier 760,840 820,780 880,900 960,830" \
  -quality 80 "$OUT/signed.jpg"
convert "$TMP/forged.png" -quality 80 "$OUT/forged.jpg"
# The QR code covered by a sticker: no code, no id to look up.
convert "$TMP/page.png" -fill '#e9e2c9' -draw "rectangle 1400,890 1700,1180" -quality 80 "$OUT/qr-covered.jpg"
# A scan saved back as PDF (no text layer): compared by pixels only.
convert "$OUT/scan-q30.jpg" -page 842x595 "$OUT/scanned.pdf" 2>/dev/null || convert "$OUT/scan-q30.jpg" "$OUT/scanned.pdf"

(cd "$OUT" && rm -f bundle.zip && python3 -c "
import zipfile
with zipfile.ZipFile('bundle.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for f in ['original.pdf', 'signed.jpg', 'forged.jpg']: z.write(f, 'certs/' + f)
")
ls -la "$OUT"

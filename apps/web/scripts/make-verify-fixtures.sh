#!/usr/bin/env bash
# Builds the /verify test files (D-035) from the demo original, public/demo/certificate.pdf.
# Needs Python with pymupdf and pillow. Output is committed; re-run only when the template changes.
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

"${PYTHON:-python3}" apps/web/scripts/verify-fixtures.py "$SRC" "$TMP/forged.pdf" "$OUT"
ls -la "$OUT"

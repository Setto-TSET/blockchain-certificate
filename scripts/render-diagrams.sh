#!/usr/bin/env bash
# Renders docs/diagrams.md (or: <file.md> <first number>) to docs/diagrams/*.png|svg. Needs network for npm the first time, and Chromium for
# Playwright (apps/web dev dependency; set CHROMIUM_PATH to use an installed one).
set -euo pipefail
cd "$(dirname "$0")/.."
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
npm install --silent --no-audit --no-fund --prefix "$TMP" mermaid@12.1.0 >/dev/null
node scripts/render-diagrams.mjs "$TMP/node_modules/mermaid/dist/mermaid.min.js" "$(cd apps/web && node -p 'require("path").dirname(require.resolve("playwright/package.json"))')" "$@"

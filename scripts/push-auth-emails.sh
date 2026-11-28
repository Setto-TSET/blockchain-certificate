#!/usr/bin/env bash
# Push only the auth email templates (6-digit OTP), OTP length/expiry and Site URL
# to the production Supabase project. Nothing else in supabase/config.toml is sent
# (config.toml holds localhost values, so never use `supabase config push` here).
#
# Usage: SUPABASE_ACCESS_TOKEN=sbp_... scripts/push-auth-emails.sh [--dry-run]
#   or put SUPABASE_ACCESS_TOKEN in the root .env (gitignored).
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT_REF="${PROJECT_REF:-pnynjlyxlzsauinsqiog}"
SITE_URL="${SITE_URL:-https://blockchain-certificate-2lxu.vercel.app}"

if [[ -z "${SUPABASE_ACCESS_TOKEN:-}" && -f .env ]]; then
  SUPABASE_ACCESS_TOKEN="$(grep -E '^SUPABASE_ACCESS_TOKEN=' .env | head -1 | cut -d= -f2- | tr -d '"\r')"
fi
[[ -n "${SUPABASE_ACCESS_TOKEN:-}" ]] || { echo "SUPABASE_ACCESS_TOKEN is missing" >&2; exit 1; }

payload="$(SITE_URL="$SITE_URL" python3 - <<'PY'
import json, os, re, tomllib
cfg = tomllib.load(open("supabase/config.toml", "rb"))
tpl = cfg["auth"]["email"]["template"]
site = os.environ["SITE_URL"]
out = {
    "site_url": site,
    "uri_allow_list": f"{site},{site}/**",
    "mailer_otp_length": cfg["auth"]["email"].get("otp_length", 6),
    "mailer_otp_exp": cfg["auth"]["email"].get("otp_expiry", 600),
}
for name, key in [("confirmation", "confirmation"), ("magic_link", "magic_link"),
                  ("recovery", "recovery"), ("reauthentication", "reauthentication")]:
    t = tpl[name]
    body = open(t["content_path"].removeprefix("./"), encoding="utf-8").read()
    assert "{{ .Token }}" in body, f"{name} template has no {{{{ .Token }}}}"
    out[f"mailer_subjects_{key}"] = t["subject"]
    out[f"mailer_templates_{key}_content"] = body
print(json.dumps(out, ensure_ascii=False))
PY
)"

if [[ "${1:-}" == "--dry-run" ]]; then
  echo "$payload" | python3 -c 'import json,sys; d=json.load(sys.stdin); [print(k, "=", (v[:60]+"…") if isinstance(v,str) and len(v)>60 else v) for k,v in d.items()]'
  exit 0
fi

code="$(curl -s -o /tmp/push-auth-emails.out -w '%{http_code}' -X PATCH \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' \
  --data-binary "$payload" "https://api.supabase.com/v1/projects/$PROJECT_REF/config/auth")"
if [[ "$code" != 2* ]]; then
  echo "Supabase returned HTTP $code" >&2; head -c 300 /tmp/push-auth-emails.out >&2; echo >&2; exit 1
fi
python3 - <<'PY'
import json
d = json.load(open("/tmp/push-auth-emails.out"))
print("site_url:", d.get("site_url"))
for k in ("confirmation", "magic_link", "recovery", "reauthentication"):
    print(k, "uses OTP:", "{{ .Token }}" in (d.get(f"mailer_templates_{k}_content") or ""))
PY
rm -f /tmp/push-auth-emails.out

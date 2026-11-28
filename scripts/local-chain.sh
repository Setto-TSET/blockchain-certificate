#!/usr/bin/env bash
# Local test chain for Docker mode (D-052). Run AFTER starting the node in another terminal:
#   LOCAL_CHAIN_ID=11155111 pnpm -C contracts exec hardhat node --hostname 127.0.0.1
# then:  scripts/local-chain.sh   → deploys the registry, points .env.local at it, resets the local nonce,
# and clears local institution addresses so staff press "ยืนยันสถานะ" again (a fresh chain has no issuers).
# The hardhat node keeps nothing after it stops: run this again every time you restart it, then restart the API.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"

[[ -f .env.local ]] || { echo ".env.local not found: local chain is for Docker mode only" >&2; exit 1; }
getv() { grep -E "^$1\s*=" .env.local | tail -1 | cut -d= -f2- | tr -d ' "\r'; }
SB_URL="$(getv SUPABASE_URL)"; SB_KEY="$(getv SUPABASE_SERVICE_ROLE_KEY)"
case "$SB_URL" in *supabase.co*|"") echo "refusing: .env.local SUPABASE_URL is not a local Supabase" >&2; exit 1;; esac

RPC=http://127.0.0.1:8545
# Hardhat's public dev account #0 (well-known test key, worthless): never the real system wallet.
DEVKEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
chain=$(curl -s -X POST -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' $RPC | python3 -c 'import json,sys; print(json.load(sys.stdin).get("result",""))' 2>/dev/null || true)
[[ "$chain" == "0xaa36a7" ]] || { echo "no local node with chainId 11155111 at $RPC (start it first, see top of this file)" >&2; exit 1; }

addr=$(cd contracts && SYSTEM_WALLET_PRIVATE_KEY=$DEVKEY LOCAL_CHAIN_ID=11155111 pnpm exec hardhat run scripts/deploy.ts --network localhost | sed -n 's/^CertificateRegistry: //p')
[[ -n "$addr" ]] || { echo "deploy failed" >&2; exit 1; }

python3 - "$addr" "$DEVKEY" "$RPC" <<'PY'
import re, sys
addr, key, rpc = sys.argv[1:]
p = ".env.local"; s = open(p, encoding="utf-8").read()
for k, v in (("SEPOLIA_RPC_URL", rpc), ("SYSTEM_WALLET_PRIVATE_KEY", key), ("CONTRACT_ADDRESS", addr)):
    s = re.sub(rf"^{k}\s*=.*$", f"{k}={v}", s, flags=re.M) if re.search(rf"^{k}\s*=", s, re.M) else s.rstrip("\n") + f"\n{k}={v}\n"
open(p, "w", encoding="utf-8").write(s)
PY

pnpm -C apps/api exec tsx --env-file=../../.env --env-file=../../.env.local scripts/init-chain-state.ts
curl -s -o /dev/null -X PATCH "$SB_URL/rest/v1/institutions?wallet_address=not.is.null" \
  -H "apikey: $SB_KEY" -H "Authorization: Bearer $SB_KEY" -H 'content-type: application/json' -d '{"wallet_address":null}'
echo "local chain ready: CONTRACT_ADDRESS=$addr — restart the API (pnpm -C apps/api dev:local), then staff press ยืนยันสถานะ for each institution"

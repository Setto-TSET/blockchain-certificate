#!/usr/bin/env bash
# Analyse the repo with the local SonarQube (docker container certchain-sonarqube on :9000).
# 1) fresh coverage, 2) lcov paths made repo-relative, 3) scanner in docker (Windows Docker Desktop via cmd.exe on WSL).
set -euo pipefail
cd "$(dirname "$0")/.."
source .sonar.local
export PATH="$HOME/.local/bin:$PATH"
(cd apps/web && pnpm exec vitest run --coverage --coverage.provider=v8 --coverage.reporter=lcov --coverage.include='src/**' >/dev/null)
(cd apps/api && pnpm exec vitest run --coverage --coverage.provider=v8 --coverage.reporter=lcov --coverage.include='src/**' --coverage.include='api/**' >/dev/null)
mkdir -p .scannerwork-coverage
sed 's#^SF:#SF:apps/web/#' apps/web/coverage/lcov.info > .scannerwork-coverage/web.lcov
sed 's#^SF:#SF:apps/api/#' apps/api/coverage/lcov.info > .scannerwork-coverage/api.lcov
ROOT_WIN=$(wslpath -w "$PWD")
cmd.exe /c "docker run --rm -e SONAR_HOST_URL=http://host.docker.internal:9000 -e SONAR_TOKEN=$SONAR_TOKEN -v $ROOT_WIN:/usr/src sonarsource/sonar-scanner-cli -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=600"

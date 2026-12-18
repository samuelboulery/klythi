#!/usr/bin/env sh
# Dans le conteneur de scripts/references.sh, jamais directement : l'image
# n'a que node, pnpm passe par npx à la version de packageManager.
set -eu
mkdir -p /tmp/bin
cat > /tmp/bin/pnpm <<FIN
#!/bin/sh
exec npx --yes $PNPM "\$@"
FIN
chmod +x /tmp/bin/pnpm
export PATH="/tmp/bin:$PATH" KLYTHI_REFERENCES=1
pnpm install --frozen-lockfile --reporter=silent --store-dir /tmp/pnpm-store
pnpm exec playwright test references --trace off "$@"

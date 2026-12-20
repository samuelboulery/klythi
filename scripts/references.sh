#!/usr/bin/env sh
# Les images de référence des écrans (tests/visual/references.spec.ts),
# toujours rendues dans la même image Docker de Playwright : même Chromium,
# mêmes bibliothèques de rendu, sur un Mac, dans le cloud ou en CI. Rendues
# ailleurs, deux pour cent des pixels changent sans que rien n'ait bougé.
#
#   sh scripts/references.sh            compare aux images de tests/references/
#   sh scripts/references.sh --ecrire   les réécrit, à regarder dans le diff
#
# Il faut Docker. node_modules est réinstallé dans le conteneur, à part de
# celui de la machine (dont les binaires natifs peuvent être ceux de macOS).
set -eu

# La version de @playwright/test du lockfile, épinglée par empreinte.
IMAGE="mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199"
PNPM="pnpm@11.22.0" # comme packageManager

racine=$(cd "$(dirname "$0")/.." && pwd)
option=""
if [ "${1:-}" = "--ecrire" ]; then option="--update-snapshots"; fi

# Derrière un proxy qui a sa propre autorité de certification.
ca=""
if [ -n "${NODE_EXTRA_CA_CERTS:-}" ] && [ -f "$NODE_EXTRA_CA_CERTS" ]; then
  ca="-v $NODE_EXTRA_CA_CERTS:/ca.crt:ro -e NODE_EXTRA_CA_CERTS=/ca.crt"
fi

# shellcheck disable=SC2086
docker run --rm --init --ipc=host $ca \
  -v "$racine:/klythi" -v /klythi/node_modules -w /klythi \
  -e CI="${CI:-}" -e PNPM="$PNPM" -e npm_config_update_notifier=false \
  "$IMAGE" sh scripts/references-conteneur.sh $option

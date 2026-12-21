#!/usr/bin/env bash
# Trie une liste de fichiers modifiés (un par ligne, sur l'entrée) et écrit
# sur la sortie `code=true|false` et `notes=true|false`, au format de
# $GITHUB_OUTPUT. verifier.yml s'en sert pour sauter les étapes lourdes, et
# la barrière de publication de construire.yml pour savoir si des commits non
# entièrement vérifiés ne touchent que des fichiers sans effet sur l'app.
#
# code=false : seuls le site, les notes de version et leur rendu généré, les
# scripts qui ne servent qu'à eux (le générateur des notes, les tests du
# worker du site), la doc et la licence changent. docs/contrat.md compte
# comme du code : pnpm verifier le compare à lib.rs (check:contrat).
# notes=true : le site ou les notes changent (interface lance alors leurs
# vérifications rapides).
set -euo pipefail

fichiers=$(grep -v '^$' || true)

site='site/|notes-version/|src/app/notesVersion\.gen\.ts$|scripts/notes-version(\.mjs|-test\.md)$|scripts/site-worker\.test\.mjs$'
leger="^($site|docs/|[^/]*\.md$|LICENSE$)"

if [ -z "$fichiers" ]; then
  # Rien de lisible : on vérifie tout plutôt que rien.
  code=true
elif printf '%s\n' "$fichiers" | grep -qvE "$leger"; then
  code=true
elif printf '%s\n' "$fichiers" | grep -qxF 'docs/contrat.md'; then
  code=true
else
  code=false
fi
if printf '%s\n' "$fichiers" | grep -qE "^($site)"; then
  notes=true
else
  notes=false
fi
echo "code=$code"
echo "notes=$notes"

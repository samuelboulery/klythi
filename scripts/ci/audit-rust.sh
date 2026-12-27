#!/usr/bin/env bash
# Depuis la racine du dépôt, avec la version de cargo-audit de verifier.yml.
set -euo pipefail

# RUSTSEC-2026-0724 (BUILD.md). Les extensions Tauri tirent zbus sur Linux/BSD.
# Au moindre doute sur l'une des cibles de construire.yml, auditer sans exception.
zbus_outside_release() {
  local target tree
  for target in aarch64-apple-darwin x86_64-pc-windows-msvc aarch64-pc-windows-msvc; do
    tree=$(cargo tree --manifest-path src-tauri/Cargo.toml --locked --all-features \
      --target "$target" --prefix none --format '{p}' --color never) || return 1
    [[ $tree == 'klythi v'* && $tree != *$'\nzbus '* ]] || return 1
  done
}

status=0
for lock in src-tauri/Cargo.lock crates/klythi-core/Cargo.lock crates/klythi-voix/Cargo.lock; do
  echo "::group::$lock"
  args=(--deny yanked)
  if [[ $lock == src-tauri/Cargo.lock ]] &&
    [[ $(awk '/^name = "zbus"$/ { getline; print }' "$lock") == 'version = "5.13.2"' ]] &&
    zbus_outside_release; then
    echo "::warning::RUSTSEC-2026-0724 — zbus 5.13.2 absent des trois cibles livrées. Suivi tauri-apps/plugins-workspace#3716."
    args+=(--ignore RUSTSEC-2026-0724)
  fi
  cargo audit --file "$lock" "${args[@]}" || status=1
  echo "::endgroup::"
done
exit "$status"

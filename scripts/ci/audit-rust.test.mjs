import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

// Exercer le script de la CI sans accès réseau ni base RustSec locale.
function audit(t, scenario, version = "5.13.2") {
  const dir = mkdtempDisposableSync(join(tmpdir(), "audit-rust-"));
  t.after(() => dir.remove());
  mkdirSync(join(dir.path, "src-tauri"));
  writeFileSync(
    join(dir.path, "src-tauri/Cargo.lock"),
    `[[package]]\nname = "zbus"\nversion = "${version}"\n`,
  );
  const result = spawnSync(
    "bash",
    [
      "-c",
      `
    cargo() {
      echo "$*" >&2
      if [[ $1 == tree ]]; then
        case "$scenario" in
          error) return 1 ;;
          empty) return 0 ;;
          shipped) printf 'klythi v1.0.0\\nzbus v5.13.2\\n' ;;
          *) printf 'klythi v1.0.0\\nzbus_names v4.3.1\\n' ;;
        esac
      elif [[ $scenario == other && $3 == crates/klythi-core/Cargo.lock ]]; then
        return 1
      fi
    }
    source "$1"
  `,
      "bash",
      join(import.meta.dirname, "audit-rust.sh"),
    ],
    {
      cwd: dir.path,
      env: { ...process.env, scenario },
      encoding: "utf8",
    },
  );
  assert.equal(result.status, scenario === "other" ? 1 : 0, result.stderr);
  return result.stderr.trim().split("\n");
}

const options = { skip: process.platform === "win32" };
const scans = [
  "audit --file src-tauri/Cargo.lock --deny yanked",
  "audit --file crates/klythi-core/Cargo.lock --deny yanked",
  "audit --file crates/klythi-voix/Cargo.lock --deny yanked",
];

test(
  "l'exception est limitée à l'app après vérification de chaque installateur",
  options,
  (t) => {
    const calls = audit(t, "outside");
    const build = readFileSync(
      new URL("../../.github/workflows/construire.yml", import.meta.url),
      "utf8",
    );
    const targets = Array.from(
      build.matchAll(/\btriple=([\w-]+)/g),
      (m) => m[1],
    );
    assert.deepEqual(
      calls
        .filter((s) => s.startsWith("tree "))
        .map((s) => s.match(/--target (\S+)/)[1])
        .sort(),
      targets.sort(),
    );
    assert.deepEqual(calls.slice(-3), [
      scans[0] + " --ignore RUSTSEC-2026-0724",
      ...scans.slice(1),
    ]);
  },
);

test(
  "l'audit complet reprend au moindre doute ou si zbus change",
  options,
  (t) => {
    for (const scenario of ["shipped", "empty", "error"]) {
      assert.deepEqual(audit(t, scenario).slice(-3), scans);
    }
    assert.deepEqual(audit(t, "outside", "5.14.0"), scans);
  },
);

test(
  "l'échec d'un audit est conservé et les suivants s'exécutent",
  options,
  (t) => {
    assert.deepEqual(audit(t, "other").slice(-2), scans.slice(1));
  },
);

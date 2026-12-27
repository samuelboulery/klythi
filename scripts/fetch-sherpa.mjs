#!/usr/bin/env node
// Downloads the native sherpa-onnx libraries that crates/klythi-voix links,
// checks their SHA-256 against scripts/sidecars.lock.json, and leaves the
// archive in a folder for SHERPA_ONNX_ARCHIVE_DIR (audit S14). Without it,
// the build script of sherpa-onnx-sys downloads the same archive at build
// time and checks nothing. Node standard library only.
//
//   node scripts/fetch-sherpa.mjs --target linux-x64 --dest <folder>
//   SHERPA_ONNX_ARCHIVE_DIR=<folder> cargo build --release --locked
//   node scripts/fetch-sherpa.mjs --self-test
//
// The lock's version must be the one Cargo.toml pins (`sherpa-onnx = "=X"`):
// the build script looks for the archive of its own version. To move to
// another release, update both and scripts/licences/natifs.json, run each
// target, and check its SHA-256 against the digest GitHub publishes.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const lockPath = join(here, "sidecars.lock.json");
const cargoPath = join(here, "..", "crates", "klythi-voix", "Cargo.toml");
const usage =
  "usage: node scripts/fetch-sherpa.mjs --target <target> --dest <folder> | --self-test";

function readLock() {
  const lock = JSON.parse(readFileSync(lockPath, "utf8"))["sherpa-onnx"];
  if (
    !lock ||
    !/^[\w.-]+\/[\w.-]+$/.test(lock.repo ?? "") ||
    !/^\d+\.\d+\.\d+$/.test(lock.version ?? "")
  ) {
    throw new Error(
      `${lockPath}: "sherpa-onnx" needs a repo ("owner/name") and a version ("X.Y.Z")`,
    );
  }
  for (const [target, entry] of Object.entries(lock.targets ?? {})) {
    if (
      !/^[a-z0-9-]+$/.test(target) ||
      !entry.file?.startsWith(`sherpa-onnx-v${lock.version}-`) ||
      !/^[\w.-]+\.tar\.bz2$/.test(entry.file) ||
      !/^[0-9a-f]{64}$/.test(entry.sha256 ?? "")
    ) {
      throw new Error(
        `${lockPath}: target "${target}" needs a file (sherpa-onnx-v${lock.version}-….tar.bz2) and a sha256 (64 hex digits)`,
      );
    }
  }
  return lock;
}

/** The version Cargo.toml of klythi-voix pins, or null. */
function pinnedVersion(cargoToml) {
  return /^sherpa-onnx\s*=\s*"=(\d+\.\d+\.\d+)"/m.exec(cargoToml)?.[1] ?? null;
}

async function sha256Of(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function download(url, to) {
  let response;
  try {
    response = await fetch(url, { redirect: "follow" });
  } catch (error) {
    throw new Error(
      `download of ${url} failed: ${error.cause?.message ?? error.message}`,
    );
  }
  if (!response.ok || !response.body)
    throw new Error(`download of ${url} refused: HTTP ${response.status}`);
  const hash = createHash("sha256");
  await pipeline(
    Readable.fromWeb(response.body),
    async function* (chunks) {
      for await (const chunk of chunks) {
        hash.update(chunk);
        yield chunk;
      }
    },
    createWriteStream(to),
  );
  return hash.digest("hex");
}

async function fetchTarget(target, dest) {
  const lock = readLock();
  const pinned = pinnedVersion(readFileSync(cargoPath, "utf8"));
  if (pinned !== lock.version) {
    throw new Error(
      `${cargoPath} pins sherpa-onnx ${pinned}, the lock names ${lock.version}`,
    );
  }
  const entry = lock.targets?.[target];
  if (!entry) {
    throw new Error(
      `unknown target "${target}" (known: ${Object.keys(lock.targets ?? {}).join(", ")})\n${usage}`,
    );
  }
  mkdirSync(dest, { recursive: true });
  const archive = join(dest, entry.file);
  if (existsSync(archive) && (await sha256Of(archive)) === entry.sha256) {
    console.log(`${target}: ${entry.file} already checked in ${dest}`);
    return;
  }
  const url = `https://github.com/${lock.repo}/releases/download/v${lock.version}/${entry.file}`;
  const partial = `${archive}.part`;
  console.log(`${target}: downloading ${url}`);
  try {
    const seen = await download(url, partial);
    if (seen !== entry.sha256) {
      throw new Error(
        `sha256 mismatch for ${entry.file}: got ${seen}, the lock expects ${entry.sha256}. Nothing was kept.`,
      );
    }
    renameSync(partial, archive);
  } finally {
    rmSync(partial, { force: true });
  }
  console.log(`${target}: ${entry.file} checked, in ${dest}`);
}

function selfTest() {
  const lock = readLock();
  assert.equal(
    pinnedVersion(readFileSync(cargoPath, "utf8")),
    lock.version,
    "the lock and crates/klythi-voix/Cargo.toml name the same sherpa-onnx",
  );
  const notices = JSON.parse(
    readFileSync(join(here, "licences/natifs.json"), "utf8"),
  );
  assert.equal(
    notices.find((entry) => entry.source === `https://github.com/${lock.repo}`)
      ?.version,
    lock.version,
    "the lock and scripts/licences/natifs.json name the same sherpa-onnx",
  );
  for (const target of ["linux-x64", "win-x64", "macos-arm64"])
    assert.ok(lock.targets[target], `the lock pins ${target}`);
  assert.equal(pinnedVersion('sherpa-onnx = "=2.0.3"\n'), "2.0.3");
  assert.equal(pinnedVersion('sherpa-onnx = "2.0.3"\n'), null);
  assert.equal(pinnedVersion('sherpa-onnx-sys = "=2.0.3"\n'), null);
  console.log("fetch-sherpa: self-test passed");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--self-test") return selfTest();
  const at = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const target = at("--target");
  const dest = at("--dest");
  if (args.length !== 4 || !target || !dest) throw new Error(usage);
  await fetchTarget(target, resolve(dest));
}

main().catch((error) => {
  console.error(`fetch-sherpa: ${error.message}`);
  process.exit(1);
});

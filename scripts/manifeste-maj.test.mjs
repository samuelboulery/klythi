import { test } from "node:test";
import assert from "node:assert/strict";
import { FICHIERS, manifeste } from "./manifeste-maj.mjs";

const signature = Buffer.from(
  "untrusted comment: signature from tauri secret key\nRUQ…\n",
).toString("base64");
const release =
  "https://github.com/samuelboulery/klythi/releases/download/v1.0.0-beta.42";
const plateformes = Object.fromEntries(
  Object.entries(FICHIERS).map(([nom, fichier]) => [
    nom,
    { signature, url: `${release}/${fichier}` },
  ]),
);
const base = {
  version: "1.0.0-beta.42",
  numero: "42",
  date: new Date("2026-12-18T12:00:00Z"),
  plateformes,
};
const avec = (nom, champs) => ({
  ...base,
  plateformes: { ...plateformes, [nom]: { ...plateformes[nom], ...champs } },
});

test("un manifeste complet a la forme que lit l'updater de Tauri", () => {
  assert.deepEqual(manifeste(base), {
    version: "1.0.0-beta.42",
    notes: "Bêta 42.",
    pub_date: "2026-12-18T12:00:00.000Z",
    platforms: {
      "darwin-aarch64": {
        signature,
        url: `${release}/Klythi-macOS.app.tar.gz`,
      },
      "windows-x86_64": {
        signature,
        url: `${release}/Klythi-Windows-x64.exe`,
      },
      "windows-aarch64": {
        signature,
        url: `${release}/Klythi-Windows-ARM64.exe`,
      },
    },
  });
});

test("latest.json porte les notes de la version, « Bêta N. » sans elles", () => {
  const notes =
    "## La réunion s’écrit en direct\n\nLe texte arrive pendant la réunion.\n";
  assert.equal(manifeste({ ...base, notes }).notes, notes.trim());
  assert.equal(manifeste({ ...base, notes: " \n" }).notes, "Bêta 42.");
});

test("la signature perd le saut de ligne du fichier .sig", () => {
  const m = manifeste(avec("windows-x86_64", { signature: `${signature}\n` }));
  assert.equal(m.platforms["windows-x86_64"].signature, signature);
});

const sansWindowsArm = { ...plateformes };
delete sansWindowsArm["windows-aarch64"];

for (const [cas, entree, raison] of [
  ["version sans bêta", { ...base, version: "1.0.0" }, /x\.y\.z-beta\.N/],
  ["numéro différent", { ...base, numero: "41" }, /numéro 41/],
  [
    "signature vide",
    avec("darwin-aarch64", { signature: " \n" }),
    /darwin-aarch64 : signature vide/,
  ],
  [
    "signature qui n'est pas minisign",
    avec("windows-aarch64", { signature: "abc" }),
    /windows-aarch64 : signature illisible/,
  ],
  [
    "url en http",
    avec("darwin-aarch64", {
      url: plateformes["darwin-aarch64"].url.replace("https", "http"),
    }),
    /attendu https/,
  ],
  [
    "url d'une autre version",
    avec("windows-x86_64", {
      url: plateformes["windows-x86_64"].url.replace("beta.42", "beta.41"),
    }),
    /Klythi-Windows-x64\.exe de v1\.0\.0-beta\.42/,
  ],
  [
    "installeur d'une autre architecture",
    avec("windows-aarch64", { url: plateformes["windows-x86_64"].url }),
    /Klythi-Windows-ARM64\.exe/,
  ],
  ["url absente", avec("darwin-aarch64", { url: undefined }), /invalide/],
  [
    "plateforme absente",
    { ...base, plateformes: sansWindowsArm },
    /windows-aarch64 : plateforme absente/,
  ],
  [
    "plateforme inconnue",
    {
      ...base,
      plateformes: {
        ...plateformes,
        "linux-x86_64": plateformes["darwin-aarch64"],
      },
    },
    /plateforme inconnue/,
  ],
]) {
  test(`refuse : ${cas}`, () => {
    assert.throws(() => manifeste(entree), raison);
  });
}

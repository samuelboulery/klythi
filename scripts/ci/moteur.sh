#!/usr/bin/env bash
#
# Le moteur de transcription pour de vrai (audit Q7, Q9), avec un petit modèle
# épinglé : les tests du superviseur que `cargo test` ignore (un vrai worker,
# des pannes injectées), puis une réunion de bout en bout par
# `--process-meeting`, jusqu'à la bibliothèque.
#
# Usage, depuis la racine, après `cargo build --bin klythi` (debug : l'injection
# de pannes n'existe pas en release) :
#   scripts/ci/moteur.sh
# Sous Linux sans écran, lancer le tout sous `xvfb-run -a`.
set -euo pipefail

racine=$(cd "$(dirname "$0")/../.." && pwd)
cible=${CARGO_TARGET_DIR:-$racine/src-tauri/target}
klythi="$cible/debug/klythi"
[ -x "$klythi" ] || { echo "pas de $klythi : cargo build --bin klythi d'abord" >&2; exit 2; }

travail=$(mktemp -d)
trap 'rm -rf "$travail"' EXIT

# Le plus petit modèle du catalogue qui sait diffuser en direct (50 Mo), et
# 11 s de parole du domaine public (le discours d'investiture de Kennedy,
# échantillon de whisper.cpp). Épinglés par somme : un fichier changé échoue.
telecharger() {
  local url=$1 fichier=$2 somme=$3
  curl -sSfL --retry 4 -o "$fichier" "$url"
  echo "$somme  $fichier" | sha256sum -c --quiet
}
modele_id=handy-computer/moonshine-streaming-tiny-gguf/moonshine-streaming-tiny-Q8_0.gguf
telecharger \
  "https://huggingface.co/handy-computer/moonshine-streaming-tiny-gguf/resolve/85ddff612fa3a2cf40b2f745abcfa90ef82f293b/moonshine-streaming-tiny-Q8_0.gguf" \
  "$travail/modele.gguf" 930e4622ad3a24158b91406c30c977fa6a26b34cb32d6ac3e57cfb23383a869e
telecharger \
  "https://raw.githubusercontent.com/ggml-org/whisper.cpp/v1.7.4/samples/jfk.wav" \
  "$travail/parole.wav" 59dfb9a4acb36fe2a2affc14bacbee2920ff435cb13cc314a08c13f66ba7860e

# libtranscribe et ses modules ggml, là où la compilation les a installés
# (la plus récente, si plusieurs compilations en ont laissé).
if [ "$(uname)" = Linux ]; then
  lib=$(find "$cible/debug/build" -path '*/out/lib/libtranscribe.so' -printf '%T@ %h\n' |
    sort -nr | head -1 | cut -d' ' -f2-)
  [ -n "$lib" ] || { echo "libtranscribe introuvable sous $cible/debug/build" >&2; exit 2; }
  export LD_LIBRARY_PATH="$lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi

if [ -z "${SANS_SUPERVISEUR:-}" ]; then
echo "== Superviseur du moteur, avec un vrai worker"
# Les tests qui demandent un GPU sont sautés : les runners n'en ont pas.
(
  cd "$racine/src-tauri"
  KLYTHI_TRANSCRIBE_WORKER_EXE="$klythi" \
  KLYTHI_TEST_MODEL="$travail/modele.gguf" \
  KLYTHI_TEST_WAV="$travail/parole.wav" \
    cargo test --locked --lib engine_supervisor -- --ignored --test-threads=1 \
      --skip gpu_only_crash_recovers_on_cpu \
      --skip one_off_gpu_backend_error_retries_on_gpu \
      --skip persistent_gpu_backend_error_recovers_on_cpu \
      --skip gpu_backend_init_crash_uses_cpu_only_worker \
      --skip pinned_device_fails_loudly
)
fi

echo "== Une réunion de bout en bout"
# Le modèle de détection de voix est une ressource de l'app : `cargo build`
# seul ne la copie pas à côté du binaire, où Tauri la cherche.
mkdir -p "$cible/debug/resources/models"
cp "$racine/src-tauri/resources/models/"*.gguf "$cible/debug/resources/models/"
# Un dossier de données à part : ni réglages ni bibliothèque de la machine.
maison="$travail/maison"
case "$(uname)" in
  Darwin) donnees="$maison/Library/Application Support/app.klythi.desktop" ;;
  *) donnees="$maison/.local/share/app.klythi.desktop" ;;
esac
mkdir -p "$donnees/models"
for r in reunion echo; do mkdir -p "$travail/$r/autres" "$travail/$r/moi"; done
cp "$travail/modele.gguf" "$donnees/models/moonshine-streaming-tiny-Q8_0.gguf"
cp "$travail/parole.wav" "$travail/reunion/autres/piste.wav"
# « Moi » dit autre chose au même moment : la seconde moitié d'abord. Le même
# son sur les deux pistes serait un écho, que Klythi retire (plus bas).
node -e '
  const fs = require("node:fs");
  const [, source, cible] = process.argv;
  const wav = fs.readFileSync(source);
  const son = wav.indexOf("data") + 8;
  const milieu = son + 2 * Math.floor((wav.length - son) / 4);
  fs.writeFileSync(cible, Buffer.concat([
    wav.subarray(0, son), wav.subarray(milieu), wav.subarray(son, milieu),
  ]));
' "$travail/parole.wav" "$travail/reunion/moi/piste.wav"
cp "$travail/parole.wav" "$travail/echo/autres/piste.wav"
cp "$travail/parole.wav" "$travail/echo/moi/piste.wav"
# Le rapport est la dernière ligne ; il ne contient jamais le texte.
traiter() {
  HOME="$maison" XDG_DATA_HOME="$maison/.local/share" \
    "$klythi" --process-meeting "$travail/$1" --model "$modele_id" \
    > "$travail/sortie.txt"
  tail -n 1 "$travail/sortie.txt"
}
rapport=$(traiter reunion)
echo "$rapport"
[ ! -e "$travail/reunion/moi-sans-echo" ] || { echo "réunion : un écho trouvé où il n'y en a pas" >&2; exit 1; }
RAPPORT="$rapport" DONNEES="$donnees" node -e '
  const r = JSON.parse(process.env.RAPPORT);
  const fs = require("node:fs");
  const echec = (m) => { console.error(`réunion : ${m}`); process.exit(1); };
  if (r.tracks.length !== 2) echec(`${r.tracks.length} pistes au lieu de 2`);
  for (const t of r.tracks) if (t.spans < 1) echec(`aucune parole sur la piste ${t.label}`);
  if (r.segments < 2 || r.characters < 20) echec(`${r.segments} segments, ${r.characters} caractères`);
  if (Math.abs(r.audio_secs - 11) > 0.5) echec(`durée ${r.audio_secs} s au lieu de 11`);
  const fichier = `${process.env.DONNEES}/bibliotheque/${r.id.toUpperCase()}.json`;
  if (!fs.existsSync(fichier)) echec(`pas enregistrée dans la bibliothèque (${fichier})`);
  const projet = JSON.parse(fs.readFileSync(fichier, "utf8"));
  if (JSON.stringify(projet).length < 100) echec("projet vide dans la bibliothèque");
  console.log("réunion transcrite et enregistrée");
'

echo "== Une réunion sur haut-parleurs : le micro n'entend que l'écho"
rapport=$(traiter echo)
echo "$rapport"
[ -s "$travail/echo/moi-sans-echo/piste.wav" ] || { echo "écho : pas de piste nettoyée" >&2; exit 1; }
RAPPORT="$rapport" node -e '
  const r = JSON.parse(process.env.RAPPORT);
  const echec = (m) => { console.error(`écho : ${m}`); process.exit(1); };
  const passages = (label) => r.tracks.find((t) => t.label === label)?.spans;
  if (!(passages("Autres") >= 1)) echec("aucune parole sur la piste Autres");
  if (passages("Moi") !== 0) echec(`${passages("Moi")} passages transcrits en double`);
  console.log("les autres ne sont transcrits qu’une fois");
'

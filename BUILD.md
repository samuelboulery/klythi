# Construire Klythi

App Tauri 2 (Rust + React). Gestionnaire de paquets : **pnpm seul**.

## Prérequis

- Rust stable, Node 24, pnpm (version fixée par `packageManager`).
- macOS : Xcode Command Line Tools (`xcode-select --install`).
- Windows : Visual Studio Build Tools 2022 (C++, Windows 11 SDK) et CMake.
  x64 : Vulkan SDK (`winget install KhronosGroup.VulkanSDK`).
  ARM64 : outils ARM64, Clang et Ninja de Visual Studio, voir
  [scripts/vm/README.md](scripts/vm/README.md) (recette complète, variables
  `TRANSCRIBE_CMAKE_ARGS`, `clang-cl`, `KLYTHI_VC_REDIST_DIRS`).

## Développer

```bash
pnpm install
pnpm tauri dev
```

## Ressources à préparer avant un installeur

`tauri.conf.json` embarque `src-tauri/resources/**/*`. Chaque cible n'y met que
ce qu'elle livre :

```bash
# llama-server, sous src-tauri/resources/llama/<cible>/ (win-x64, win-arm64, macos-arm64)
node scripts/fetch-sidecars.mjs --target <cible>

# klythi-voix (diarisation), sous src-tauri/resources/voix/ : l'archive
# sherpa-onnx vérifiée d'abord (linux-x64, win-x64, macos-arm64)
node scripts/fetch-sherpa.mjs --target <cible> --dest /tmp/sherpa
cd crates/klythi-voix && SHERPA_ONNX_ARCHIVE_DIR=/tmp/sherpa cargo build --release --locked

# les licences tierces, sous src-tauri/resources/licences/ (Réglages > À propos)
node scripts/licences-tierces.mjs --target <triplet Rust>
```

`licences-tierces.mjs` liste les crates liées à `klythi` et `klythi-voix`, les
paquets npm de l'interface et les bibliothèques natives de sherpa-onnx
(`scripts/licences/natifs.json`), avec les fichiers de licence que chacun
publie. Une bibliothèque native nouvelle s'ajoute à `natifs.json`.

Sans `SHERPA_ONNX_ARCHIVE_DIR`, le script de build de `sherpa-onnx-sys`
télécharge lui-même l'archive des bibliothèques natives, sans en vérifier la
somme. `fetch-sherpa.mjs` la télécharge et la compare au SHA-256 épinglé dans
`scripts/sidecars.lock.json` ; la CI fait de même. Un dossier
`target/sherpa-onnx-prebuilt/` déjà rempli est réutilisé tel quel : le vider
pour repartir de l'archive vérifiée.

Sous Windows ARM64, `klythi-voix` se construit en x64
(`--target x86_64-pc-windows-msvc`, exécuté émulé) et l'installeur embarque
aussi `llama/win-x64`. Le détail est dans `crates/klythi-voix/README.md`.

Les deux cibles Windows prennent la build Vulkan de llama.cpp : elle porte aussi
les backends processeur, chargés quand aucun pilote Vulkan ne répond. Si
llama-server plante avec la carte graphique, Klythi le relance sur le processeur
(`--device none`) jusqu'à la fin de la session (`text_model/server.rs`).

Sous Windows, `fetch-sidecars.mjs` renomme `ggml.dll` et `ggml-base.dll` de
llama.cpp en `lgml.dll` et `lgml-base.dll`, et réécrit leurs imports. Dans le
paquet du Store, Windows cherche une DLL à la racine du paquet avant le dossier
de l'exécutable : llama-server y trouvait le `ggml.dll` de transcribe-cpp,
posé à côté de `klythi.exe`, et s'arrêtait au démarrage avec 0xC0000139 (point
d'entrée introuvable). Chaque dossier `llama/<cible>/` reçoit aussi
`msvcp140.dll` et `vcruntime140.dll` (et `vcruntime140_1.dll` en x64) de la
même architecture, copiés du redistribuable de Visual Studio (étape
« Redistribuable VC++ » de `construire.yml`), pour l'installeur NSIS sur un PC
sans runtime à jour.

## Installeur

```bash
pnpm tauri build --bundles nsis   # Windows
pnpm tauri build --bundles dmg    # macOS
```

Sans signature : sous macOS, signature ad hoc (`signingIdentity: "-"`). Le
modèle `silero-vad` est déjà suivi par git.

## Paquet du Microsoft Store (MSIX)

Tauri ne fabrique pas de MSIX : `scripts/msix/empaqueter.ps1` le fait à partir
d'une construction terminée, avec `makeappx` du SDK Windows.

```powershell
pnpm tauri build --bundles nsis
pwsh scripts/msix/empaqueter.ps1 -Arch x64 -Name <Name> -Publisher <CN=...> `
  -PublisherDisplayName <nom affiché>
```

- `Name`, `Publisher` et `PublisherDisplayName` se recopient depuis Partner
  Center (« Identité du produit »), à la casse près. En CI ce sont les
  variables du dépôt `MSIX_NAME`, `MSIX_PUBLISHER` et
  `MSIX_PUBLISHER_DISPLAY_NAME` ; sans elles le paquet ne sert qu'à l'essai.
- Le paquet n'est pas signé : Microsoft le signe après la certification. Il
  ne s'installe donc pas tel quel. Pour l'essayer dans la VM, le signer avec
  un certificat d'essai dont le sujet est le `Publisher` du manifeste
  (`New-SelfSignedCertificate`, `signtool sign /fd SHA256`), installer ce
  certificat dans « Personnes autorisées », puis passer le Windows App
  Certification Kit.
- La version vient de `tauri.conf.json` et devient `a.b.c.0`. Le Store refuse
  un premier segment à 0 et réserve le quatrième. En CI, le troisième segment
  est le numéro de la bêta (`-Numero`) : `1.0.15.0` pour la bêta 15, toujours plus
  grand que la soumission précédente, comme le Store l'exige.
- Dans un paquet, le lancement au démarrage passe par la tâche de démarrage du
  manifeste (`src-tauri/src/autostart.rs`), et désinstaller efface les données
  de l'app, réunions et modèles compris.

## CI

`.github/workflows/construire.yml`, lancé à la main (Actions, « construire »,
choix d'une cible ou de toutes) : Windows x64 et ARM64 (NSIS et MSIX) et
macOS Apple Silicon (dmg), déposés en artefacts du run pendant 14 jours. Avec
« toutes », les artefacts `klythi-win-x64-msix` et `klythi-win-arm64-msix`
sont les deux fichiers à envoyer au Store (pas de `.msixbundle` : le paquet
ARM64 demande Windows 11, le x64 accepte Windows 10, et un lot exige les mêmes
dépendances). Le
bundle macOS s'appelle `Klythi.app` : il ne touche pas l'app Swift
`murmur.app`.

Avec « toutes » et la case « publier », un dernier job crée la version GitHub
`v<version>-beta.<N>`, marquée « latest », avec les installeurs
sous des noms fixes : `Klythi-Windows-x64.exe`, `Klythi-Windows-ARM64.exe`,
`Klythi-macOS.dmg`. Les liens à donner aux testeurs ne changent donc pas :
`https://github.com/samuelboulery/klythi/releases/latest/download/<nom>`. Les
notes de la version sont les dossiers de `notes-version/` que la version
« latest » précédente n'avait pas (`scripts/notes-version.mjs --github`, voir
`notes-version/README.md`), suivies de l'installation pour les testeurs
(`scripts/notes-version-test.md`) ; une erreur de l'API GitHub en lisant la
version précédente arrête la publication. N suit la dernière bêta publiée (le
plus grand N des versions GitHub, plus un) : un build sans « publier » ne
consomme pas de numéro. Les installeurs Windows et l'app macOS d'une version
publiée portent `<version>-beta.<N>`.

« publier » ne part que de `main`, sur un commit dont les quatre checks de
`verifier.yml` sont verts (noyau, interface, app macOS et Windows), et
seulement avec le certificat Apple : le run s'arrête sinon, avant de
construire. Les actions des deux workflows sont épinglées par SHA de commit ;
Dependabot (`.github/dependabot.yml`) propose leurs mises à jour.

### macOS dans la CI

`app (macos)` ne tourne pas sur une PR en brouillon : les machines macOS de
GitHub se font parfois attendre plus de 15 minutes, et GitHub annule alors le
job. Le bouton « Ready for review » relance `verifier.yml` en entier, macOS
compris, et chaque envoi suivant aussi. Tant que le check `app (macos)` manque
sur le dernier commit, `main` refuse la fusion. Pendant le brouillon, les
vérifications macOS se lancent sur un Mac avec les commandes « App »
d'`AGENTS.md`. Après la fusion, le run de `main` vérifie toujours les deux
systèmes.

### Avis de sécurité

`verifier.yml` lance `pnpm audit --prod` (bloquant) et le job `audit-rust`
(non bloquant). Pour reproduire ce dernier, lancer `scripts/ci/audit-rust.sh`
à la racine. Il exécute `cargo audit --deny yanked` sur les trois `Cargo.lock`.

Seule exception, [RUSTSEC-2026-0724](https://github.com/RustSec/advisory-db/blob/main/crates/zbus/RUSTSEC-2026-0724.md)
sur `zbus` 5.13.2 dans `src-tauri/Cargo.lock`. `tauri-plugin-opener` 2.5.3
(Linux et BSD) et `tauri-plugin-single-instance` 2.4.0 (Linux) exigent la
branche 5. Le correctif commence en 6.9.0. L'avis reste visible en avertissement
uniquement si `cargo tree --locked --all-features` confirme l'absence de
`zbus` sur macOS Apple Silicon et Windows x64 et ARM64. Si la version change
ou que la vérification échoue, l'audit complet reprend. Retirer l'exception
après la [migration des extensions Tauri](https://github.com/tauri-apps/plugins-workspace/issues/3716).

Dependabot propose aussi, chaque semaine, une PR groupée de mises à jour
mineures et correctives des trois `Cargo.lock`.

### Signature macOS

Sans les secrets ci-dessous, le dmg est signé ad hoc : macOS demande « Ouvrir
quand même » et les autorisations (micro, accessibilité, enregistrement de
l'écran) se perdent à chaque nouvelle version. Avec eux, l'app est signée
Developer ID, notarisée par Apple et agrafée. Secrets de l'environnement
`publication` (voir plus bas) :

| Secret                       | Contenu                                                                  |
| ---------------------------- | ------------------------------------------------------------------------ |
| `APPLE_CERTIFICATE`          | le certificat « Developer ID Application » exporté en .p12, en base64    |
| `APPLE_CERTIFICATE_PASSWORD` | le mot de passe choisi à l'export du .p12                                |
| `APPLE_ID`                   | l'adresse du compte Apple Developer                                      |
| `APPLE_PASSWORD`             | un mot de passe pour app créé sur account.apple.com (pas le vrai)        |
| `APPLE_TEAM_ID`              | l'identifiant d'équipe à 10 caractères (developer.apple.com, Membership) |

Le job signe d'abord chaque Mach-O de `src-tauri/resources/` (llama-server et
ses dylib, klythi-voix) avec le runtime renforcé, sans quoi Apple refuse la
notarisation, puis Tauri signe l'app et la notarise.

### Environnement `publication`

Les secrets de signature (`APPLE_*`, `TAURI_SIGNING_*`) vont dans
l'environnement GitHub `publication`, réservé à `main`. `construire.yml` n'y
entre, et ne lit ces secrets, qu'avec « publier » et la cible « toutes » : un
build d'essai est signé ad hoc et n'en reçoit aucun, quelle que soit sa
branche.

À régler une fois, dans Settings du dépôt :

1. Environments, New environment, `publication`.
2. Deployment branches and tags : Selected branches and tags, `main` seul.
3. Environment secrets : y remettre les sept secrets (GitHub ne montre plus
   leur valeur, il faut les reprendre à la source).
4. Secrets and variables, Actions : effacer les sept secrets du dépôt. Tant
   qu'ils y sont, un workflow d'une autre branche peut encore les lire.

### Mises à jour (macOS, Windows hors Store)

L'app macOS et l'app Windows installée par l'installeur NSIS des versions
GitHub se mettent à jour seules (Réglages, À propos, et une vérification au
lancement puis toutes les 6 heures, qu'on peut couper). Sur Windows, le
nouvel installeur tourne en mode passif (une barre de progression, aucune
question) et relance Klythi. Le paquet du Store ne s'en sert jamais : le
Store le met à jour.

- La clé publique est dans `src-tauri/tauri.conf.json`, avec l'adresse
  lue : `https://github.com/samuelboulery/klythi/releases/latest/download/latest.json`.
- `latest.json` porte trois plateformes : `darwin-aarch64` (l'archive
  `Klythi-macOS.app.tar.gz`), `windows-x86_64` et `windows-aarch64` (les
  installeurs `Klythi-Windows-x64.exe` et `Klythi-Windows-ARM64.exe`, signés
  par la même clé). Une installation Windows de la bêta 20 ou d'avant ne se met pas
  à jour seule : il faut lui installer une fois la nouvelle version à la main.
- Avec « publier », le job macOS donne à l'app la version de la release,
  `<version>-beta.<N>` : l'updater compare des versions semver, et
  `1.0.0-beta.12` passe après `1.0.0-beta.11` (les installeurs Windows
  aussi). Attention aux anciennes
  versions `-test.` : semver compare les étiquettes en ASCII, `beta` passe
  avant `test`, et `1.0.0-beta.N` reste plus petit que `1.0.0-test.M`. Une
  bêta ne passe après une `-test.` que si son `x.y.z` est plus grand ; sinon
  le Mac qui l'a installée ne voit pas la bêta (un dmg à la main). Le job macOS fait aussi l'archive
  `Klythi.app.tar.gz` et sa signature, les jobs Windows la signature de leur
  installeur, que le job « publier » dépose avec `latest.json`.
- Deux secrets de l'environnement `publication` : `TAURI_SIGNING_PRIVATE_KEY` (le contenu du fichier `.key`
  produit par `pnpm tauri signer generate -w ~/.tauri/klythi-maj.key`) et
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Sans la clé, « publier » échoue
  plutôt que de sortir une version que les Mac et PC installés ne verraient pas.
- Perdre la clé privée, c'est perdre la mise à jour des Mac déjà installés :
  il faudrait leur redonner un dmg à la main.
- Une version publiée doit toujours porter `latest.json` : l'app lit celui de
  la version marquée « latest ».
- Tant que l'app n'est pas signée Developer ID, chaque mise à jour fait
  perdre les autorisations macOS (micro, accessibilité), comme une
  réinstallation.

## Icônes de la barre des menus

Les icônes de la barre des menus et de la zone de notification
(`src-tauri/resources/tray_*.png`, `klythi*.png`, `recording.png`,
`transcribing.png`) sont dessinées par `python3 scripts/klythi-tray-icons.py`
(bibliothèque standard seule) : le modifier et le relancer plutôt que de
retoucher les images.

## Dépannage

- Accessibilité macOS restée cochée après une reconstruction locale (signature
  ad hoc, nouvelle identité de code) :

  ```bash
  osascript -e 'tell application id "app.klythi.desktop" to quit' || true
  tccutil reset Accessibility app.klythi.desktop
  ```

  Rouvrir l'app et accorder à nouveau l'accessibilité.

- Windows, erreurs de chemin trop long (`MSB3491`, `FTK1011`, `MSB6003`) : la
  construction passe par une jonction courte sous `%LOCALAPPDATA%\tcs`. Si elle
  est bloquée, raccourcir la cible Cargo : `$env:CARGO_TARGET_DIR = "C:\h"`.

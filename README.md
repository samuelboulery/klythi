<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="96" height="96" alt="">
</p>

<h1 align="center">Klythi</h1>

<p align="center">
  Dictée et comptes rendus de réunion, sur votre ordinateur.<br>
  Windows et macOS. Sans compte, sans télémétrie, votre voix n'est jamais envoyée.
</p>

<p align="center">
  <a href="https://klythi.app/#telecharger">Télécharger</a> ·
  <a href="LICENSE">Licence MIT</a> ·
  <a href="docs/confidentialite.md">Confidentialité</a> ·
  <a href="BUILD.md">Construire</a> ·
  <a href="README.en.md">English</a>
</p>

---

Maintenez un raccourci, parlez, relâchez : le texte s'écrit dans l'app que vous
utilisez. En réunion, l'app enregistre votre micro et le son de l'ordinateur
(dont la visio), transcrit, sépare les voix et rédige le compte rendu. La reconnaissance vocale
et le modèle de texte tournent sur la machine, même hors ligne une fois les
modèles téléchargés.

Gratuit et open source, version 1.0.0, en bêta.

## Télécharger

- **Windows et Mac** : sur [klythi.app](https://klythi.app/#telecharger), ou
  la [dernière version sur GitHub](https://github.com/samuelboulery/klythi/releases/latest).
- **Microsoft Store** : une version signée par Microsoft, en bêta privée.
  L'accès se demande sur [klythi.app](https://klythi.app/#beta-windows).

## Ce que fait l'app

**Dictée.** Ctrl+Espace sous Windows, Ctrl+Option+Espace sous macOS (modifiable).
L'historique garde chaque dictée avec le nom de l'app où elle a été écrite.

**Modes.** Un mode décide de ce que devient la dictée avant d'être collée.
Six sont livrés : Voix brute (le texte tel que dit, ponctué), Nettoyage
(hésitations retirées, ponctuation remise), Message, Courriel, Note (en liste)
et Consigne (une instruction appliquée au texte sélectionné : « plus court »,
« en anglais »). D'autres se créent avec vos propres instructions. Chaque mode
peut avoir son raccourci et s'activer seul quand une app donnée est au premier
plan.

**Vocabulaire.** Les noms, sigles et termes de métier que le modèle écrit mal :
Klythi les lui donne pendant l'écoute quand il sait les recevoir, ou corrige
juste après la dictée ; la liste s'exporte et s'importe. Les remplacements changent un mot dicté en un autre
(ponctuation dictée comprise), et dix packs métier (droit, santé,
développement, finance…) s'activent en un clic.

**Réunions.** Deux pistes enregistrées, la vôtre et celle des autres.
L'app peut proposer d'enregistrer dès qu'une app de visio prend le micro, et
la transcription s'affiche en direct pendant l'enregistrement. À l'arrêt, elle transcrit, distingue les personnes, et retient les voix que vous
nommez pour les reconnaître à la réunion suivante. Le compte rendu, les
actions et les réponses aux questions (« qu'a-t-on décidé sur le budget ? »,
posée à une réunion ou à toutes) viennent du modèle de texte local ; le
compte rendu suit le gabarit de votre choix.

**Transcriptions.** Déposez un fichier audio ou vidéo, ou un fichier par
personne à fusionner dans l'ordre du temps. Un éditeur corrige le texte, les
noms et l'horodatage. Export en txt, Markdown, srt, vtt, csv, html, json,
Word, ou selon un modèle de ligne à vous.

Un clic sur l'icône de Klythi (barre des menus sur Mac, zone de notification
sur Windows) ouvre un panneau qui change de mode, copie la dernière
dictée, lance une réunion ou transcrit un fichier. L'interface est en français
ou en anglais, en douze thèmes : sombres, clairs ou à contraste élevé.

## Modèles

Rien n'est livré avec l'installeur : chaque modèle se télécharge une fois,
depuis la rubrique Modèles, puis reste sur l'ordinateur. Sous macOS 26, les
modèles intégrés au système (reconnaissance vocale, Apple Intelligence)
dictent et résument sans rien télécharger depuis Klythi (macOS les obtient
auprès d'Apple, Apple Intelligence activé).

| Usage                                    | Modèles proposés                                                           |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| Transcription                            | Parakeet, Whisper, Moonshine, Canary                                       |
| Texte (modes, comptes rendus, questions) | Gemma 4 E2B et E4B, Qwen3 1,7B, via un `llama-server` embarqué ; ou Ollama |
| Voix des réunions                        | pyannote 3.0 (segmentation), CAM++ (empreintes), 36 Mo                     |

Prévoir de 35 Mo à 2,4 Go pour le modèle de dictée (davantage pour les plus
gros de la liste), 36 Mo pour les voix, et 1,3 à 4,6 Go de plus pour le modèle
de texte des modes et des comptes rendus (2,8 Go par défaut).

## Confidentialité

L'audio, les transcriptions, les comptes rendus et les empreintes vocales
restent dans le dossier de données de l'app. Le réseau sert à quatre choses :
télécharger un modèle quand vous le demandez (`huggingface.co`), lire la liste des packs de vocabulaire sur
`klythi.app` quand vous ouvrez l'onglet Packs, chercher une mise à jour sur
`github.com` (macOS, et Windows hors Microsoft Store, au lancement puis toutes
les 6 heures, réglable dans À propos), et joindre un serveur Ollama si vous en désignez un sur une autre
machine : il reçoit alors le texte confié au modèle de texte, transcriptions de
réunion comprises. Le journal technique ne contient ni texte dicté ni titre de réunion.

Les empreintes vocales sont des données biométriques : « Supprimer », dans
Modèles, les efface. Prévenez les personnes avant d'enregistrer une
réunion. Le détail est dans [docs/confidentialite.md](docs/confidentialite.md).

## Configuration requise

- **Windows 10 ou 11** en x64, **Windows 11** en ARM64 : la séparation des voix y
  tourne en émulation x64.
- **macOS 13.3 ou plus récent**, Apple Silicon. Enregistrer le son des autres
  apps demande macOS 14.2. Seul le micro est nécessaire pour dicter ; le
  collage automatique et le son des autres apps ont chacun leur autorisation,
  facultative.

## Construire depuis les sources

Rust stable, Node 24 et pnpm (jamais npm ni yarn).

```bash
pnpm install --frozen-lockfile
pnpm tauri dev
```

Les binaires d'aide (`llama-server`, `klythi-voix`) se préparent avant un
installeur ; prérequis par système, installeurs NSIS et dmg, paquet MSIX du
Store : tout est dans [BUILD.md](BUILD.md).

## Pour contribuer

Commencez par [AGENTS.md](AGENTS.md) : règles du dépôt, structure, commandes
de contrôle à passer avant un commit.

| Sujet                                             | Fichier                                      |
| ------------------------------------------------- | -------------------------------------------- |
| Commandes et événements entre Rust et l'interface | [docs/contrat.md](docs/contrat.md)           |
| Règles de design, jetons, primitives              | [docs/interface.md](docs/interface.md)       |
| Essais dans une VM Windows                        | [scripts/vm/README.md](scripts/vm/README.md) |

```
crates/klythi-core   logique pure : bibliothèque, voix, modes, export
crates/klythi-voix   binaire d'aide pour la séparation des voix (sherpa-onnx)
src-tauri            commandes, plateforme, fenêtres, modèle de texte
src                  interface React et TypeScript
```

L'interface est en français et en anglais. Les commits suivent les préfixes
conventionnels (`feat:`, `fix:`, `docs:`...), en français.

## Crédits et licence

Ce projet est un fork de [Handy](https://github.com/cjpais/Handy), de CJ Pais,
dont il reprend la dictée, la gestion des modèles et les raccourcis globaux.
Il est distribué sous la même [licence MIT](LICENSE).

Il s'appuie notamment sur [Tauri](https://tauri.app),
[llama.cpp](https://github.com/ggml-org/llama.cpp) et
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx).

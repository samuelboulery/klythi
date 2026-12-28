<p align="right">
  <strong>Français</strong> · <a href="README.en.md" lang="en">English</a>
</p>

<h1 align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="72" height="72" alt=""><br>
  Klythi
</h1>

<p align="center">
  <strong>Dictez dans vos applications. Retrouvez les décisions prises en réunion.</strong><br>
  Une fois les modèles installés, Klythi transcrit et résume sur votre ordinateur, même hors ligne.
</p>

<p align="center">
  Windows et macOS · Bêta · Gratuit et <a href="LICENSE">open source (MIT)</a> · Sans compte ni télémétrie
</p>

<p align="center">
  <a href="https://klythi.app/#telecharger"><strong>Télécharger Klythi</strong></a> ·
  <a href="#premiers-pas">Premiers pas</a> ·
  <a href="#confidentialité">Confidentialité</a> ·
  <a href="#limites-et-dépannage">Dépannage</a> ·
  <a href="https://klythi.app/nouveautes/">Nouveautés</a>
</p>

![Compte rendu d’un atelier photo avec les pistes Moi et Autres. Camille a réservé la salle, Rémi doit apporter trois trépieds.](docs/readme/meeting-fr.webp)

## Installation

| Configuration requise                      | Télécharger                                                          |
| ------------------------------------------ | -------------------------------------------------------------------- |
| Mac Apple Silicon, macOS 13.3 ou ultérieur | [Mac (.dmg)](https://klythi.app/telecharger/mac)                     |
| Windows 10 ou 11 sur processeur x64        | [Windows x64 (.exe)](https://klythi.app/telecharger/windows-x64)     |
| Windows 11 sur processeur ARM64            | [Windows ARM64 (.exe)](https://klythi.app/telecharger/windows-arm64) |

**Sur Mac**, ouvrez le fichier `.dmg` et glissez Klythi dans Applications. L’app est signée par son éditeur et notarisée par Apple.

**Sous Windows**, les installeurs directs ne sont pas signés. Windows peut afficher un avertissement. Pour une version signée, [demandez l’accès à la bêta privée du Microsoft Store](https://klythi.app/beta-windows/) avec un compte Microsoft personnel.

<details>
<summary>Mises à jour et vérification des téléchargements</summary>

Le Microsoft Store met sa version à jour automatiquement. Si vous avez installé Klythi directement, l’app vous propose les mises à jour. Sous Windows, si vous utilisez la bêta 20 ou une version antérieure, installez une fois la nouvelle version à la main.

La [dernière version sur GitHub](https://github.com/samuelboulery/klythi/releases/latest) contient les installeurs et leurs sommes de contrôle dans `SHA256SUMS.txt`. Par exemple, sous Windows x64, ouvrez PowerShell dans le dossier du téléchargement et comparez le résultat de `Get-FileHash .\Klythi-Windows-x64.exe` à la somme indiquée pour ce fichier.

</details>

## Premiers pas

### Dicter un message

1. Autorisez le micro et choisissez un modèle de transcription pour la langue que vous parlez. Pour commencer, essayez **Précis et rapide**. Le mode **Voix brute** fonctionne avec ce seul modèle.
2. Placez le curseur dans votre application. Maintenez <kbd>Ctrl</kbd> + <kbd>Espace</kbd> sous Windows ou <kbd>Ctrl</kbd> + <kbd>Option</kbd> + <kbd>Espace</kbd> sur Mac.
3. Parlez, puis relâchez. Klythi transcrit votre phrase et la colle à l’emplacement du curseur.

**Sur Mac**, la bêta 21 exige aussi l’autorisation **Accessibilité**. À partir de la bêta 22, le micro suffit pour dicter. Sans autorisation de collage automatique, Klythi copie le texte et vous le collez avec <kbd>⌘</kbd> + <kbd>V</kbd>.

Vous préférez garder les mains libres ? Appuyez une fois pour commencer, puis une seconde fois pour terminer. Personnalisez le raccourci dans **Réglages → Raccourcis**. Il reste actif quand vous fermez la fenêtre. Pour rouvrir Klythi, cliquez sur son icône dans la barre des menus sur Mac ou la zone de notification sous Windows.

![Dernière dictée dans Signal en mode Message. Le texte invite le groupe à venir samedi à 10 h avec ses appareils photo.](docs/readme/dictation-fr.webp)

### Adapter la dictée à vos applications

Avec un [modèle de texte](#choisir-les-modèles), vous pouvez reformuler une dictée avant de la coller. Dans **Modes**, associez **Courriel** à votre messagerie et **Note** à votre bloc-notes. Klythi change de mode quand vous passez d’une application à l’autre.

Parmi les six modes fournis, **Message** prépare un texte court et **Nettoyage** retire les hésitations. Avec **Consigne**, sélectionnez un paragraphe et dites « résume en trois points ». Vous pouvez aussi créer vos propres modes.

Dans **Vocabulaire**, ajoutez les noms et sigles souvent mal transcrits, définissez des remplacements ou activez des packs métier. Votre vocabulaire s’exporte pour le réutiliser sur un autre ordinateur.

### Enregistrer une réunion

1. Prévenez les participants et demandez leur accord avant d’enregistrer. Ouvrez **Réunions → Enregistrer une réunion…**
2. Gardez le micro activé et cliquez sur **Démarrer l’enregistrement**. Klythi enregistre votre micro sur la piste **Moi** et le son de l’ordinateur sur **Autres**. Sur Mac, cette seconde piste exige **macOS 14.2** ou ultérieur et une autorisation distincte.
3. Pendant la réunion, prenez des notes ou posez un repère pour retrouver un passage. Cliquez sur **Arrêter**. Par défaut, Klythi transcrit alors l’enregistrement complet.

Avec un modèle de texte, choisissez un gabarit de compte rendu, cochez les actions réalisées ou demandez « Combien de trépieds faut-il apporter ? ». Vous pouvez interroger une seule réunion ou rechercher une décision dans l’ensemble de vos réunions.

### Transcrire un fichier

Déposez un fichier audio ou vidéo dans **Transcriptions**. Vous avez un fichier par personne ? Choisissez **Réunion en plusieurs pistes…** pour réunir les interventions dans l’ordre chronologique.

Corrigez le texte, les noms et les horodatages, puis exportez en Word, Markdown, TXT, SRT, VTT, CSV, HTML, JSON ou dans un format personnalisé.

## Choisir les modèles

Avant de travailler hors ligne, téléchargez les modèles dont vous avez besoin dans **Modèles**. Ils ne sont pas inclus dans l’installeur. La langue de dictée dépend du modèle de transcription. Pour passer l’interface du français à l’anglais, ouvrez **Réglages → Langue et apparence**.

| Onglet            | Usage et taille du téléchargement                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Transcription** | Parakeet, Whisper et d’autres modèles transcrivent les dictées, réunions et fichiers. Comptez en général **35 Mo à 2,4 Go**. |
| **Texte et IA**   | Gemma ou Qwen reformulent les dictées, rédigent les comptes rendus et répondent aux questions. **1,3 à 4,6 Go** en option.   |
| **Voix**          | Klythi distingue les voix sur la piste **Autres** et reconnaît les personnes que vous nommez. **36 Mo** en option.           |

Sur Mac, la reconnaissance vocale intégrée au système est également disponible. Pour le texte, vous pouvez activer Apple Intelligence à partir de macOS 26. macOS peut télécharger des ressources au premier usage.

Sur Windows ARM64, la reconnaissance des voix utilise l’émulation x64.

## Confidentialité

- **Sur votre ordinateur.** Klythi conserve les enregistrements, l’historique des dictées, les transcriptions, les notes et les comptes rendus dans son dossier de données. Le journal technique ne contient ni texte dicté ni titre de réunion.
- **Voix reconnues.** Nommer une voix crée une empreinte vocale locale, une donnée biométrique. Vous pouvez l’effacer dans **Modèles → Voix**.
- **Connexions réseau.** Klythi télécharge les modèles depuis Hugging Face et les packs de vocabulaire depuis klythi.app. Les installations directes vérifient les mises à jour sur GitHub. Vous pouvez désactiver cette vérification dans **Réglages → À propos**.

> **Si vous configurez Ollama sur une autre machine**, ce serveur reçoit les textes à traiter. Selon l’usage, cela peut inclure vos dictées, une sélection, le contenu du presse-papiers ou la transcription d’une réunion. L’audio et les empreintes vocales restent sur votre ordinateur.

La [politique de confidentialité](docs/confidentialite.md) explique comment supprimer vos données et ce qui reste après désinstallation.

## Limites et dépannage

<details>
<summary>Ma dictée ne se colle pas</summary>

Copiez le texte depuis **Dictées**. Sur Mac, à partir de la bêta 22, vérifiez **Réglages → Dictée → Collage automatique**. Windows empêche le collage dans une application lancée en administrateur.

</details>

<details>
<summary>Je ne retrouve pas mon enregistrement dans Réunions</summary>

Si vous avez enregistré uniquement le son de l’ordinateur, ouvrez **Transcriptions**. Pour que le prochain enregistrement apparaisse dans **Réunions**, cochez **Ajouter mon micro**.

</details>

<details>
<summary>Plusieurs personnes apparaissent sous « Moi »</summary>

Klythi distingue les voix sur la piste **Autres** uniquement. Les personnes qui parlent dans votre micro restent regroupées. Pour distinguer les voix de vos interlocuteurs à distance, vérifiez **Modèles → Voix**.

</details>

<details>
<summary>Il manque une phrase dans le carnet en direct</summary>

Le direct est un aperçu. Sur un ordinateur très sollicité, il peut sauter des passages. Consultez la transcription complète après l’arrêt.

</details>

<details>
<summary>La transcription est prête, mais le compte rendu manque</summary>

Vérifiez qu’un modèle est prêt dans **Modèles → Texte et IA**, puis cliquez sur **Faire le compte rendu** dans la réunion.

</details>

**Avant de partager un compte rendu**, vérifiez les noms, les décisions et les échéances dans l’audio ou la transcription. Le modèle peut se tromper. **Refaire** remplace le compte rendu et la liste des actions, y compris les cases cochées.

Pour [signaler un problème sur GitHub](https://github.com/samuelboulery/klythi/issues), indiquez votre version de Klythi, votre système, le modèle utilisé et les étapes à reproduire. Utilisez un exemple fictif, sans audio ni texte confidentiel.

## Développement

Le simulateur utilise des données fictives, sans micro ni raccourcis système. Avec Node.js 24 et la version de pnpm indiquée dans [package.json](package.json), lancez ces commandes à la racine du dépôt.

```bash
pnpm install --frozen-lockfile
pnpm dev:mock
```

Ouvrez [localhost:1477](http://localhost:1477) ou [la version anglaise](http://localhost:1477/?langue=en). Les captures de cette page proviennent du simulateur.

Pour l’application native Tauri 2, installez [la version de Rust du projet](rust-toolchain.toml) et les prérequis de [BUILD.md](BUILD.md). La commande `pnpm tauri dev` lance l’application avec ses raccourcis système et son accès au micro.

Avant de contribuer, consultez [AGENTS.md](AGENTS.md) et lancez `pnpm verifier` pour contrôler l’interface et les tests unitaires.

- [Logique métier en Rust](crates/klythi-core) et [reconnaissance des voix](crates/klythi-voix)
- [Commandes et événements entre Rust et React](docs/contrat.md)
- [Interface Trame et composants TypeScript](docs/interface.md)
- [Tests en machine virtuelle Windows](scripts/vm/README.md)

## Crédits et licence

Klythi est un dérivé de [Handy](https://github.com/cjpais/Handy) de CJ Pais, dont il reprend la dictée, la gestion des modèles et les raccourcis globaux. Il est distribué sous la même [licence MIT](LICENSE).

Klythi s’appuie notamment sur [Tauri](https://tauri.app), [llama.cpp](https://github.com/ggml-org/llama.cpp) et [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx).

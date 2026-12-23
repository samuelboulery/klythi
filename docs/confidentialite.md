# Politique de confidentialité de Klythi

Dernière mise à jour : 23 décembre 2026.

Klythi est une app de dictée et de notes de réunion. Elle fonctionne sur votre
ordinateur : sans compte, sans télémétrie, sans rapport de plantage, sans
publicité.

## Ce que Klythi écoute

- **Votre micro**, pendant une dictée ou l'enregistrement d'une réunion. Il
  est fermé le reste du temps.
- **Le son des autres apps**, pendant l'enregistrement d'une réunion, pour
  entendre vos interlocuteurs.

Pour écrire le texte dicté, Klythi lit aussi le nom de l'app au premier plan
et, pour le mode Consigne et pour les modes où vous l'avez activé, le texte
sélectionné et le presse-papiers.

## Ce que Klythi garde, et où

Dans son dossier de données, sur votre ordinateur :

- l'audio des dictées et des réunions. Celui d'une réunion abandonnée avant sa
  transcription est gardé 30 jours, puis effacé au lancement suivant ;
- les transcriptions, les comptes rendus, vos notes ;
- l'historique des dictées, avec le nom de l'app où le texte a été écrit ;
- les **empreintes vocales** des personnes que vous nommez dans une réunion,
  pour les reconnaître à la suivante. C'est une donnée biométrique : elle ne
  quitte pas votre ordinateur, et « Supprimer », dans la rubrique Modèles, l’efface.
  Celles des voix restées sans nom partent avec leur réunion, quand elle est
  supprimée de la corbeille ;
- vos réglages et un journal technique, qui ne contient ni texte dicté ni
  titre de réunion.

Vous supprimez une dictée, une réunion ou une personne depuis l'app. À la
désinstallation :

- installée depuis le Microsoft Store, Klythi part avec son dossier de
  données ;
- installée avec l'installeur direct sur Windows, le désinstalleur propose
  d'effacer aussi les données. La case n'est pas cochée par défaut ;
- sur Mac, mettre Klythi à la corbeille laisse le dossier en place :
  supprimez à la main `~/Library/Application Support/app.klythi.desktop` et
  le dossier des journaux, `~/Library/Logs/app.klythi.desktop`.

## Ce qui sort de votre ordinateur

- **Le téléchargement des modèles**, depuis `huggingface.co`, quand vous
  le demandez. Ce serveur voit votre adresse IP et le nom du fichier demandé,
  rien d'autre.
- **La liste des packs de vocabulaire**, demandée à `klythi.app` quand vous
  ouvrez l'onglet Packs, et le pack que vous choisissez de télécharger. Le
  site voit votre adresse IP et le fichier demandé ; vos propres termes ne
  sont jamais envoyés.
- **Ollama, si vous le choisissez** comme modèle de texte et lui donnez
  l'adresse d'une autre machine : tout le texte confié au modèle de texte lui
  est alors envoyé. Ce sont vos dictées à mettre en forme, avec le texte
  sélectionné et le presse-papiers quand le mode les lit, et les
  transcriptions de réunion, pour en tirer le compte rendu, le titre et les
  réponses à vos questions. Klythi vous prévient quand l'adresse n'est pas celle de votre
  ordinateur.
- **La recherche de mises à jour, sur macOS et sur Windows** : au lancement puis toutes les
  6 heures, Klythi demande à `github.com` s'il existe une version plus
  récente. GitHub voit votre adresse IP et la version demandée, rien d'autre.
  Réglages, À propos, permet de couper cette recherche automatique. Installée
  depuis le Microsoft Store, Klythi ne fait pas cette recherche : le Store la
  met à jour.

Rien d'autre : ni l'audio ni les empreintes vocales ne sortent, et vos textes
ne partent que vers le serveur Ollama que vous avez désigné.

Sous macOS 26, si vous choisissez les modèles intégrés au système, c'est macOS
qui les télécharge auprès d'Apple au premier usage, et Apple Intelligence doit
être activé. Ils tournent ensuite sur votre ordinateur.

## Demande d'accès à la bêta Windows

Le formulaire de la bêta du Microsoft Store, sur `klythi.app`, recueille
votre adresse e-mail, votre prénom si vous le donnez, la date et l'état de la
demande. Ils servent seulement à vous ajouter à la bêta privée : l'adresse
est copiée dans Partner Center, l'espace développeur de Microsoft, qui en a
besoin pour vous ouvrir la fiche du Store.

Ces données sont stockées chez Neon, dans une base hébergée à Francfort
(Union européenne). Le site est servi par Cloudflare. Elles sont effacées à
la fin de la bêta privée, ou avant sur simple demande à l'adresse ci-dessous.

## Mesure d'audience de klythi.app

Le serveur de `klythi.app` compte les pages vues et les clics sur les boutons
de téléchargement, pour savoir combien de personnes découvrent Klythi. La page
ne pose aucun cookie et ne charge aucun script de mesure ni service tiers.
Pour chaque passage, il note la page ou le fichier, le site d'où vous venez,
votre pays tel que Cloudflare le déduit de votre adresse IP, et une empreinte
du jour calculée à partir de l'adresse IP et du navigateur. L'adresse IP
elle-même n'est pas gardée, et l'empreinte change chaque jour : elle ne
permet pas de vous reconnaître d'un jour à l'autre. Ces chiffres restent
trois mois chez Cloudflare (Workers Analytics Engine) et seul l'éditeur de
Klythi les consulte.

## Enregistrer d'autres personnes

Vous êtes responsable des enregistrements que vous faites. Prévenez les
personnes avant d'enregistrer une réunion et recueillez leur accord quand
la loi le demande ; Klythi vous le rappelle au début de chaque enregistrement.

## Contenu écrit par une IA

Les comptes rendus, les titres et les réponses sont écrits par un modèle de
langue qui tourne sur votre ordinateur, ou sur le serveur Ollama que vous avez
désigné. Ils peuvent contenir des erreurs :
relisez-les.

## Responsable et droits

Le responsable des données du formulaire de la bêta et de la mesure d'audience
est Samuel Boulery, éditeur de Klythi. Le formulaire repose sur votre demande
et votre consentement ; la mesure d'audience, côté serveur et sans cookie, sur
l'intérêt légitime à connaître la fréquentation du site. Hors des hébergeurs
cités, seul Microsoft (Partner Center) reçoit les adresses de la bêta.

Vous pouvez demander l'accès à vos données, leur rectification ou leur
effacement, et vous opposer à leur traitement, en écrivant à l'adresse
ci-dessous. Vous pouvez aussi adresser une réclamation à la
[CNIL](https://www.cnil.fr/fr/adresser-une-plainte).

## Contact

Pour toute question ou pour signaler un contenu :
[samuel@boulery.com](mailto:samuel@boulery.com).

---

# Klythi privacy policy

Last updated: December 23, 2026.

Klythi is a dictation and meeting notes app. It runs on your computer: no
account, no telemetry, no crash reports, no ads.

## What Klythi listens to

- **Your microphone**, during a dictation or while a meeting is recorded. It
  is closed the rest of the time.
- **The sound of other apps**, while a meeting is recorded, to hear the other
  participants.

To type the dictated text, Klythi also reads the name of the app you are
using and, for the Instruction mode and the modes you turned it on for, the
selected text and the clipboard.

## What Klythi keeps, and where

In its data folder, on your computer:

- the audio of dictations and meetings. That of a meeting discarded before it
  was transcribed is kept 30 days, then erased at the next launch;
- transcripts, summaries and your notes;
- the dictation history, with the name of the app the text was typed into;
- the **voiceprints** of the people you name in a meeting, to recognize them
  in the next one. This is biometric data: it never leaves your computer, and
  "Delete", in the Models section, erases it.
  Those of voices left unnamed go with their meeting, when it is deleted from
  the trash;
- your settings and a technical log, which holds no dictated text and no
  meeting title.

You delete a dictation, a meeting or a person from the app. When you
uninstall:

- installed from the Microsoft Store, Klythi goes with its data folder;
- installed with the direct installer on Windows, the uninstaller offers to
  erase the data too. The box is not checked by default;
- on a Mac, moving Klythi to the Trash leaves the folder in place: delete
  `~/Library/Application Support/app.klythi.desktop` and the log folder,
  `~/Library/Logs/app.klythi.desktop`, by hand.

## What leaves your computer

- **Model downloads**, from `huggingface.co`, when you ask for them. This
  server sees your IP address and the name of the file, nothing else.
- **The list of vocabulary packs**, asked from `klythi.app` when you open the
  Packs tab, and the pack you choose to download. The site sees your IP
  address and the file requested; your own terms are never sent.
- **Ollama, if you choose it** as the text model and give it the address of
  another machine: all the text given to the text model is then sent to it.
  That means your dictations to format, with the selected text and the
  clipboard when the mode reads them, and meeting transcripts, to write the
  summary, the title and the answers to your questions. Klythi warns you
  when the address is not your own computer.
- **Checking for updates, on macOS and Windows**: at launch and then every 6 hours,
  Klythi asks `github.com` whether a newer version exists. GitHub sees your
  IP address and the version requested, nothing else. Settings, About, turns
  this automatic check off. Installed from the Microsoft Store, Klythi does
  not make this check: the Store updates it.

Nothing else: no audio and no voiceprint leaves, and your text goes only to
the Ollama server you chose.

On macOS 26, if you choose the models built into the system, macOS downloads
them from Apple on first use, and Apple Intelligence must be turned on. They
then run on your computer.

## Windows beta access requests

The Microsoft Store beta form, on `klythi.app`, collects your email address,
your first name if you give it, and the date and status of the request. They
are used only to add you to the private beta: the address is copied into
Partner Center, Microsoft's developer site, which needs it to open the Store
listing to you.

This data is stored by Neon, in a database hosted in Frankfurt (European
Union). The site is served by Cloudflare. It is erased when the private beta
ends, or sooner if you ask at the address below.

## Visit counts on klythi.app

The `klythi.app` server counts page views and clicks on the download buttons,
to know how many people discover Klythi. The page sets no cookie and loads no
measurement script or third-party service. For each visit it records the page
or file, the site you came from, your country as Cloudflare infers it from
your IP address, and a daily fingerprint computed from the IP address and the
browser. The IP address itself is not kept, and the fingerprint changes every
day: it cannot recognize you from one day to the next. These figures stay
three months at Cloudflare (Workers Analytics Engine) and only Klythi's
publisher looks at them.

## Recording other people

You are responsible for the recordings you make. Tell the participants before
you record a meeting and get their consent where the law requires it; Klythi
reminds you at the start of each recording.

## Content written by AI

Summaries, titles and answers are written by a language model running on your
computer, or on the Ollama server you chose. They may contain mistakes: read them over.

## Controller and your rights

The controller of the beta form data and of the visit counts is Samuel
Boulery, Klythi's publisher. The form relies on your request and consent; the
visit counts, kept on the server without cookies, on the legitimate interest in
knowing how the site is visited. Apart from the hosts named above, only
Microsoft (Partner Center) receives the beta addresses.

You can ask to access, correct or erase your data, and object to its
processing, by writing to the address below. You can also lodge a complaint
with the [CNIL](https://www.cnil.fr/en/home), the French data protection
authority.

## Contact

For any question or to report content:
[samuel@boulery.com](mailto:samuel@boulery.com).

#!/usr/bin/env node
// Release notes: one folder per version under notes-version/<date>/, the only
// source for the app's "Nouveautés", the site's /nouveautes/ page and the
// GitHub release text.
//
//   notes-version/2026-12-17/
//     note.json   titles and app summaries (fr, en), images with alt texts,
//                 optional "systemes" (macos, windows)
//     fr.md       the short article for the site, in French
//     en.md       the same in English
//     *.webp      one or two images, 1600 px wide, each with a copy
//                 800 px wide named <image>-800.webp for small screens
//
// node scripts/notes-version.mjs            writes the app and site files
// node scripts/notes-version.mjs --github [--deja <dates>] [--depuis <date>]
//                                            prints the release's notes for GitHub
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { texte, typographier } from "./typographie.mjs";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dossierNotes = path.join(racine, "notes-version");
const SITE = "https://klythi.app";

const LANGUES = ["fr", "en"];
const MOIS = {
  fr: "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(
    " ",
  ),
  en: "January February March April May June July August September October November December".split(
    " ",
  ),
};
const dateLisible = (date, langue) => {
  const [a, m, j] = date.split("-").map(Number);
  return langue === "fr"
    ? `${j} ${MOIS.fr[m - 1]} ${a}`
    : `${MOIS.en[m - 1]} ${j}, ${a}`;
};

/** Paragraphs, "- " lists, **bold** and `code`: all a note needs. */
const blocs = (md) =>
  md
    .trim()
    .split(/\n{2,}/)
    .map((bloc) => {
      const lignes = bloc.split("\n");
      if (lignes.every((l) => l.startsWith("- ")))
        return {
          type: "liste",
          elements: lignes.map((l) => enLigne(l.slice(2))),
        };
      const seul = bloc.match(/^\*\*(.+)\*\*$/);
      if (seul) return { type: "intertitre", texte: seul[1] };
      return { type: "paragraphe", texte: enLigne(lignes.join(" ")) };
    });
const enLigne = (texte) =>
  texte
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((m) =>
      m.startsWith("**")
        ? { gras: m.slice(2, -2) }
        : m.startsWith("`")
          ? { code: m.slice(1, -1) }
          : m,
    );

/** Width and height of a .webp, from its header. */
const tailleWebp = (fichier) => {
  const b = fs.readFileSync(fichier);
  if (
    b.toString("ascii", 0, 4) !== "RIFF" ||
    b.toString("ascii", 8, 12) !== "WEBP"
  )
    throw new Error(`${fichier} : pas un .webp`);
  const type = b.toString("ascii", 12, 16);
  if (type === "VP8X")
    return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (type === "VP8L") {
    const v = b.readUInt32LE(21);
    return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};

const lire = () =>
  fs
    .readdirSync(dossierNotes)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
    .map((date, i) => {
      const dossier = path.join(dossierNotes, date);
      const note = JSON.parse(
        fs.readFileSync(path.join(dossier, "note.json"), "utf8"),
      );
      const images = note.images ?? [];
      if (images.length > 2) throw new Error(`${date} : deux images au plus`);
      if (
        note.version !== undefined &&
        !/^\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/.test(note.version)
      )
        throw new Error(`${date} : version « ${note.version} » mal formée`);
      for (const im of images) {
        const fichier = path.join(dossier, im.fichier);
        if (!fs.existsSync(fichier))
          throw new Error(`${date} : ${im.fichier} manque`);
        const [l, h] = tailleWebp(fichier);
        if (Math.abs(l / h - 16 / 9) > 0.02)
          throw new Error(
            `${date} : ${im.fichier} n'est pas en 16:9 (${l}×${h})`,
          );
        if (l < 1120)
          throw new Error(
            `${date} : ${im.fichier} fait moins de 1120 px de large`,
          );
        if (!im.fr || !im.en)
          throw new Error(
            `${date} : texte alternatif de ${im.fichier} manquant`,
          );
        // La copie de 800 px, servie aux petits écrans (audit M14).
        const reduite = im.fichier.replace(/\.webp$/, "-800.webp");
        if (!fs.existsSync(path.join(dossier, reduite)))
          throw new Error(`${date} : ${reduite} manque (800 px de large)`);
        const [lr] = tailleWebp(path.join(dossier, reduite));
        if (lr !== 800)
          throw new Error(`${date} : ${reduite} ne fait pas 800 px de large`);
        Object.assign(im, { largeur: l, hauteur: h, reduite });
      }
      const textes = {};
      for (const l of LANGUES) {
        if (!note[l]?.titre || !note[l]?.resume)
          throw new Error(`${date} : titre ou résumé ${l} manque`);
        // Apostrophes and no-break spaces in the source text, so the app's
        // "Nouveautés" read like the site (audit B2); `code` stays as is.
        const t = (s) => texte(s, l);
        const segments = (ss) =>
          ss.map((s) =>
            typeof s === "string" ? t(s) : s.gras ? { gras: t(s.gras) } : s,
          );
        textes[l] = {
          ...note[l],
          titre: t(note[l].titre),
          resume: t(note[l].resume),
          article: blocs(
            fs.readFileSync(path.join(dossier, `${l}.md`), "utf8"),
          ).map((b) =>
            b.type === "liste"
              ? { ...b, elements: b.elements.map(segments) }
              : b.type === "intertitre"
                ? { ...b, texte: t(b.texte) }
                : { ...b, texte: segments(b.texte) },
          ),
        };
        for (const im of images) im[l] = t(im[l]);
      }
      return {
        id: i + 1,
        date,
        version: note.version,
        systemes: note.systemes,
        images,
        textes,
      };
    });

const echapper = (s) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const htmlEnLigne = (segments) =>
  segments
    .map((s) =>
      typeof s === "string"
        ? echapper(s)
        : s.gras
          ? `<strong>${echapper(s.gras)}</strong>`
          : `<code>${echapper(s.code)}</code>`,
    )
    .join("");
const htmlArticle = (article) =>
  article
    .map((b) =>
      b.type === "liste"
        ? `<ul>${b.elements.map((e) => `<li>${htmlEnLigne(e)}</li>`).join("")}</ul>`
        : b.type === "intertitre"
          ? `<h3>${echapper(b.texte)}</h3>`
          : `<p>${htmlEnLigne(b.texte)}</p>`,
    )
    .join("\n          ");

// --- App: a TypeScript module, images imported so Vite bundles them.
const ecrireApp = (notes) => {
  const imports = [];
  const corps = notes.map((n) => {
    const images = n.images.map((im) => {
      const nom = `image${imports.length}`;
      imports.push(
        `import ${nom} from "../../notes-version/${n.date}/${im.fichier}";`,
      );
      return `{ src: ${nom}, alt: ${JSON.stringify({ fr: im.fr, en: im.en })} }`;
    });
    return `  {
    id: ${n.id},
    date: ${JSON.stringify(n.date)},${n.systemes ? `\n    systemes: ${JSON.stringify(n.systemes)},` : ""}
    images: [${images.join(", ")}],
    textes: ${JSON.stringify(n.textes)},
  },`;
  });
  const sortie = `// Generated by scripts/notes-version.mjs from notes-version/. Do not edit.
${imports.join("\n")}
import type { NoteVersion } from "./notesVersion";

export const NOTES: readonly NoteVersion[] = [
${corps.join("\n")}
];
`;
  fs.writeFileSync(path.join(racine, "src/app/notesVersion.gen.ts"), sortie);
};

// --- Site: a static page per language, images copied beside it.
const PAGE = {
  fr: {
    titreDocument:
      "Nouveautés de Klythi, dictée et comptes rendus de réunion en local",
    description:
      "Ce qui change dans Klythi, l’app de dictée et de comptes rendus de réunion qui tourne sur votre Mac ou votre PC : chaque version, en images.",
    chapeau:
      "Sur Mac, Klythi signale les mises à jour et les installe en un clic ; sur Windows, le Microsoft Store s'en charge. L'installeur Windows de ce site fonctionne comme sur Mac. Depuis la bêta 20 ou une version plus ancienne, installez une fois la nouvelle version à la main.",
    accueilLien: "/",
    telecharger: "Télécharger la dernière version",
    telechargerLien: "/#telecharger",
    image:
      "Klythi : votre voix, en clair. Dictée et comptes rendus de réunion, sur votre ordinateur.",
    imageFichier: "partage.png",
    autre: "English",
    autreLien: "/nouveautes/en/",
    lien: "/nouveautes/",
    evitement: "Aller au contenu",
    agrandir: "Agrandir la capture",
    menu: "Navigation principale",
    sommaire: "Versions",
    logo: "Klythi, accueil",
    trame: "Changer de thème",
    accueilPage: "Accueil",
    nouveautes: "Nouveautés",
    confidentialite: "Confidentialité",
    credit: "Pied de page",
    haut: "Haut de page",
    download: "Télécharger",
    descriptionPage:
      "Les nouvelles fonctions de Klythi, les améliorations et les correctifs, version après version.",
    maj: "Comment mettre Klythi à jour ?",
    fermer: "Fermer",
    precedente: "Capture précédente",
    suivante: "Capture suivante",
    lire: "Lire la note de version",
    replier: "Replier la note",
    copier: "Copier le lien",
  },
  en: {
    titreDocument: "What’s new in Klythi, local dictation and meeting notes",
    description:
      "What changes in Klythi, the dictation and meeting notes app that runs on your Mac or PC: every release, with screenshots.",
    chapeau:
      "On a Mac, Klythi points out updates and installs them in one click; on Windows, the Microsoft Store takes care of them. The Windows installer from this site works as on a Mac. From beta 20 or earlier, install the new version by hand once.",
    accueilLien: "/en/",
    telecharger: "Download the latest release",
    telechargerLien: "/en/#telecharger",
    image:
      "Klythi: your voice, in writing. Dictation and meeting summaries, on your computer.",
    imageFichier: "partage-en.png",
    autre: "Français",
    autreLien: "/nouveautes/",
    lien: "/nouveautes/en/",
    evitement: "Skip to content",
    agrandir: "Open screenshot",
    menu: "Main navigation",
    sommaire: "Releases",
    logo: "Klythi home",
    trame: "Switch theme",
    accueilPage: "Home",
    nouveautes: "What’s new",
    confidentialite: "Privacy",
    credit: "Footer",
    haut: "Back to top",
    download: "Download",
    descriptionPage:
      "New features, improvements and fixes in Klythi, release by release.",
    maj: "How do I update Klythi?",
    fermer: "Close",
    precedente: "Previous screenshot",
    suivante: "Next screenshot",
    lire: "Read release notes",
    replier: "Collapse notes",
    copier: "Copy link",
  },
};

// Largeur affichée des captures (reader.css) : le bloc fait 820 px au
// plus, deux captures s'y partagent la ligne dès 768 px, et sous 640 px
// elles prennent tout l'écran.
const tailles = (nombre) =>
  nombre === 2
    ? "(min-width: 1024px) 402px, (min-width: 768px) 46vw, 100vw"
    : "(min-width: 1024px) 820px, 100vw";

/** "1.0.0-beta.20" → "1.0.0 bêta 20" (as the site's worker writes it). */
const libelleVersion = (version, l) =>
  version
    .replace(/-beta\.?/, l === "fr" ? " bêta " : " beta ")
    .replace(/-([a-z]+)\.?/, " $1 ");

const signature = `<svg aria-hidden="true" viewBox="0 0 32 32"><path stroke="currentColor" stroke-width="5" d="M3 9v14M11 1v30M19 6v20M27 1v12m0 6v12"/></svg>Klythi`;

// Trame miniatures for the site. The viewer always opens the original WebP.
const copyIcon = `<svg class="action-icon" viewBox="0 0 24 24"><path d="M9 8h11v13H9zM15 5V3H4v13h2"/></svg>`;
const micIcon = `<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/></svg>`;
const participantsIcon = `<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20v-1a5 5 0 0 1 10 0v1M5 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 4a3 3 0 0 1 0 6M16 13a5 5 0 0 1 5 5v2"/></svg>`;
const dictationPreview = (title, text, copy) =>
  `<span class="stage" aria-hidden="true"><span class="preview trame grain-corner">
  <span class="brand">${signature}</span>
  <span class="speech"><svg class="action-icon" viewBox="0 0 24 24"><path d="M3 9v6m4-10v14m5-17v20m5-16v12m4-9v6"/></svg>${title}</span>${text}
  <span class="copy-text">${copyIcon}${copy}</span></span></span>`;
const quickAccessPreview = (title, search, copy, record, transcribe) =>
  `<span class="stage" aria-hidden="true"><span class="preview acces-rapide"><b>${title}<small>⌘ K</small></b>
  <span class="option picked"><svg class="action-icon" viewBox="0 0 24 24"><path d="M10 3a7 7 0 1 0 .01 0M15 15l6 6"/></svg>${search}</span>
  <span class="command">${copyIcon}${copy}</span>
  <span class="command"><svg class="action-icon" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0"/></svg>${record}</span>
  <span class="command"><svg class="action-icon" viewBox="0 0 24 24"><path d="M5 2h10l4 4v16H5zM14 2v6h5M9 14h6m-3-3v6"/></svg>${transcribe}</span></span></span>`;

// A static sample of the two pixel meters in the expanded meeting pill.
const meterPreview = (levels) =>
  `<svg class="meter" viewBox="0 0 ${levels.length * 4 - 1} 27" stroke="currentColor" stroke-width="3" stroke-dasharray="3 1"><path d="${levels
    .map((level, i) => `M${i * 4 + 1.5} ${12 - level * 4}v${level * 8 + 3}`)
    .join("")}"/></svg>`;
const meetingPreview = (title, me, others) =>
  `<span class="stage" aria-hidden="true"><span class="preview pastille-reunion">
  <b class="live"><i></i>${title}<small>12:47</small></b>
  <span class="speech">${micIcon}${me}
  ${meterPreview([0, 0, 1, 0, 1, 2, 1, 3, 2, 1, 1, 0, 0, 1, 1, 2, 3, 1, 2, 1, 1, 0, 0, 1, 0, 1, 2, 1, 0, 0])}</span>
  <span class="speech participants">${participantsIcon}${others}
  ${meterPreview([0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 2, 1, 2, 3, 2, 1, 2, 1, 0, 0, 1, 2, 1, 3, 2, 1, 1, 0, 1, 0])}</span></span></span>`;
const comparisonPreview = (title, cpu, gpu) =>
  `<span class="stage" aria-hidden="true"><span class="preview comparatif-modeles">
  <b><svg class="action-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${title}</b>
  <span class="preview-tabs">Parakeet Ultra</span>
  <span class="switch-row">${cpu}<small>5 min</small></span>
  <span class="switch-row">${gpu}<small>3 min</small></span></span></span>`;

// Other notes fall back to the responsive WebP.
const MINIATURES = {
  fr: {
    "pastille-reunion.webp": {
      label: "Pastille de réunion",
      body: meetingPreview("Réunion en cours", "Moi", "Autres"),
    },
    "comparatif-modeles.webp": {
      label: "Temps de transcription",
      body: comparisonPreview(
        "1 h de réunion",
        "Sans carte graphique",
        "Avec carte graphique",
      ),
    },
    "trame.webp": {
      label: "Nouvelle identité de Klythi",
      body: dictationPreview(
        "Dernière dictée",
        "Penser à arroser les plantes du bureau avant vendredi.",
        "Copier le texte",
      ),
    },
    "acces-rapide.webp": {
      label: "Accès rapide",
      body: quickAccessPreview(
        "Accès rapide",
        "Rechercher une commande",
        "Copier la dernière dictée",
        "Enregistrer une réunion",
        "Transcrire un fichier",
      ),
    },
    "carnet-direct.webp": {
      label: "Carnet en direct",
      body: `<span class="stage" aria-hidden="true"><span class="preview carnet-direct"><b class="live"><i></i>Réunion en cours<small>12:47</small></b>
  <span class="speech">${micIcon}Moi<small>12:30</small></span>On fait le point lundi ?
  <span class="speech participants">${participantsIcon}Autres<small>12:42</small></span>Oui, à dix heures.</span></span>`,
    },
    "choix-modele.webp": {
      label: "Choix du modèle",
      body: `<span class="stage" aria-hidden="true"><span class="preview choix-modele"><b>Modèle de transcription</b>
  <span class="option picked"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg>Précis et rapide<small>706 Mo</small></span>
  <span class="option">Léger<small>208 Mo</small></span>
  <span class="option">Toutes les langues</span></span></span>`,
    },
    "notifications.webp": {
      label: "Notifications",
      body: `<span class="stage" aria-hidden="true"><span class="preview notifications"><b><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0v4l2 4H4l2-4zM10 20q2 2 4 0"/></svg>Notifications</b><span class="switch-row">Compte rendu prêt<i></i></span><span class="switch-row">Fichier transcrit<i></i></span><span class="switch-row">Nouvelle version<i></i></span></span></span>`,
    },
    "vocabulaire.webp": {
      label: "Vocabulaire",
      body: `<span class="stage" aria-hidden="true"><span class="preview vocabulaire"><b>Vocabulaire</b><span class="preview-tabs">Mes termes<span>Packs</span></span><span class="option">Klythi<small>cliti</small></span><span class="option">Figma<small>figue ma</small></span></span></span>`,
    },
    "prise-en-main.webp": {
      label: "Prise en main",
      body: `<span class="stage" aria-hidden="true"><span class="preview prise-en-main"><b class="welcome">Bienvenue<small>01 / 08</small></b><span class="preview-title">Klythi écrit ce que vous dites.</span><span class="progress"></span></span></span>`,
    },
    "langue-themes.webp": {
      label: "Thèmes",
      body: `<span class="stage" aria-hidden="true"><span class="preview langue-themes"><b>Apparence</b><span class="swatches"><i></i><i></i><i></i><i></i><i></i><i></i></span></span></span>`,
    },
    "premier-modele.webp": {
      label: "Premier modèle",
      body: `<span class="stage" aria-hidden="true"><span class="preview premier-modele"><b>Choisir un modèle</b><span class="option">Canary v2<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"/></svg></span><span class="option">Canary 180M Flash<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"/></svg></span><span class="option">Whisper Medium<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"/></svg></span></span></span>`,
    },
  },
  en: {
    "pastille-reunion.webp": {
      label: "Meeting pill",
      body: meetingPreview("Meeting in progress", "Me", "Others"),
    },
    "comparatif-modeles.webp": {
      label: "Transcription times",
      body: comparisonPreview(
        "1-hour meeting",
        "Without a graphics card",
        "With a graphics card",
      ),
    },
    "trame.webp": {
      label: "Klythi’s new look",
      body: dictationPreview(
        "Latest dictation",
        "Remember to water the office plants before Friday.",
        "Copy text",
      ),
    },
    "acces-rapide.webp": {
      label: "Quick access",
      body: quickAccessPreview(
        "Quick access",
        "Search commands",
        "Copy latest dictation",
        "Record a meeting",
        "Transcribe a file",
      ),
    },
    "carnet-direct.webp": {
      label: "Live notebook",
      body: `<span class="stage" aria-hidden="true"><span class="preview carnet-direct"><b class="live"><i></i>Meeting in progress<small>12:47</small></b>
  <span class="speech">${micIcon}Me<small>12:30</small></span>Shall we catch up on Monday?
  <span class="speech participants">${participantsIcon}Others<small>12:42</small></span>Yes, at ten.</span></span>`,
    },
    "choix-modele.webp": {
      label: "Choosing a model",
      body: `<span class="stage" aria-hidden="true"><span class="preview choix-modele"><b>Transcription model</b>
  <span class="option picked"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg>Accurate and fast<small>706 MB</small></span>
  <span class="option">Light<small>208 MB</small></span>
  <span class="option">All languages</span></span></span>`,
    },
    "notifications.webp": {
      label: "Notifications",
      body: `<span class="stage" aria-hidden="true"><span class="preview notifications"><b><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0v4l2 4H4l2-4zM10 20q2 2 4 0"/></svg>Notifications</b><span class="switch-row">Meeting summary ready<i></i></span><span class="switch-row">File transcribed<i></i></span><span class="switch-row">New version<i></i></span></span></span>`,
    },
    "vocabulaire.webp": {
      label: "Vocabulary",
      body: `<span class="stage" aria-hidden="true"><span class="preview vocabulaire"><b>Vocabulary</b><span class="preview-tabs">My terms<span>Packs</span></span><span class="option">Klythi<small>cliti</small></span><span class="option">Figma<small>figue ma</small></span></span></span>`,
    },
    "prise-en-main.webp": {
      label: "Onboarding",
      body: `<span class="stage" aria-hidden="true"><span class="preview prise-en-main"><b class="welcome">Welcome<small>01 / 08</small></b><span class="preview-title">Klythi writes what you say.</span><span class="progress"></span></span></span>`,
    },
    "langue-themes.webp": {
      label: "Themes",
      body: `<span class="stage" aria-hidden="true"><span class="preview langue-themes"><b>Appearance</b><span class="swatches"><i></i><i></i><i></i><i></i><i></i><i></i></span></span></span>`,
    },
    "premier-modele.webp": {
      label: "First model",
      body: `<span class="stage" aria-hidden="true"><span class="preview premier-modele"><b>Choose a model</b><span class="option">Canary v2<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"/></svg></span><span class="option">Canary 180M Flash<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"/></svg></span><span class="option">Whisper Medium<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"/></svg></span></span></span>`,
    },
  },
};

const htmlNote = (n, l) => {
  const p = PAGE[l];
  const t = n.textes[l];
  const figures = n.images
    .map((im) => {
      const path = `/nouveautes/images/${n.date}`;
      const src = `${path}/${im.fichier}`;
      const thumb = MINIATURES[l][im.fichier];
      const label = echapper(thumb?.label ?? t.titre);
      const preview =
        thumb?.body ??
        `<img src="${src}" srcset="${path}/${im.reduite} 800w, ${src} ${im.largeur}w" sizes="${tailles(n.images.length)}" alt="${echapper(im[l])}" width="${im.largeur}" height="${im.hauteur}" loading="lazy" decoding="async">`;
      return `<a class="capture" data-label="${label}" data-alt="${echapper(im[l])}" href="${src}" aria-label="${p.agrandir} · ${label}">
  ${preview}
  <span class="zoom"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM17 17l5 5M8 11h6m-3 3V8"/></svg></span>
</a>`;
    })
    .join("\n");
  const systemes = n.systemes
    ? ` · ${n.systemes.map((s) => (s === "macos" ? "macOS" : "Windows")).join(", ")}`
    : "";
  // Whole article suppressed by the worker until the release is available.
  return `<article class="entry" id="${n.date}" data-section data-note="${n.date}" aria-labelledby="titre-${n.date}">
  <div class="meta"><div><time datetime="${n.date}">${dateLisible(n.date, l)}</time>${n.version ? ` · ${libelleVersion(n.version, l)}` : ""}${systemes}</div>
  <button hidden class="copy" data-copy="${n.date}" aria-label="${p.copier} · ${echapper(t.titre)}" title="${p.copier}"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m10 14 4-4M7.5 11.5l-3 3a4 4 0 0 0 5.7 5.7l3-3M16.5 12.5l3-3a4 4 0 0 0-5.7-5.7l-3 3"/></svg><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg></button></div>
  <h2 id="titre-${n.date}"><a href="#${n.date}">${echapper(t.titre)}</a></h2>
  <p class="intro">${echapper(t.resume)}</p>
${figures ? `  <div class="captures">${figures}</div>` : ""}
  <details><summary><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg><span>${p.lire}</span><span>${p.replier}</span></summary>
  <div class="notes">${htmlArticle(t.article)}</div></details>
</article>`;
};

const ecrireSite = (notes) => {
  const dossierSite = path.join(racine, "site/nouveautes");
  fs.rmSync(dossierSite, { recursive: true, force: true });
  for (const n of notes)
    for (const im of n.images) {
      const cible = path.join(dossierSite, "images", n.date);
      fs.mkdirSync(cible, { recursive: true });
      for (const fichier of [im.fichier, im.reduite])
        fs.copyFileSync(
          path.join(dossierNotes, n.date, fichier),
          path.join(cible, fichier),
        );
    }
  for (const l of LANGUES) {
    const p = PAGE[l];
    const articles = [...notes]
      .reverse()
      .map((n) => htmlNote(n, l))
      .join("\n\n      ");
    const other = l === "fr" ? "en" : "fr";
    const page = `<!doctype html>
<html lang="${l}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'">
  <title>${p.titreDocument}</title>
  <meta name="description" content="${p.description}">
  <meta name="theme-color" content="#f4f7fc">
  <meta name="color-scheme" content="light dark">
  <link rel="canonical" href="${SITE}${p.lien}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Klythi">
  <meta property="og:locale" content="${l === "fr" ? "fr_FR" : "en_US"}">
  <meta property="og:url" content="${SITE}${p.lien}">
  <meta property="og:title" content="${p.titreDocument}">
  <meta property="og:description" content="${p.description}">
  <meta property="og:image" content="${SITE}/assets/${p.imageFichier}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${p.image}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="alternate" hreflang="fr" href="${SITE}/nouveautes/">
  <link rel="alternate" hreflang="en" href="${SITE}/nouveautes/en/">
  <link rel="alternate" hreflang="x-default" href="${SITE}/nouveautes/en/">
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">
<link rel="apple-touch-icon" href="/assets/klythi-256.png">
<script src="/js/reader-theme.js"></script>
<link rel="stylesheet" href="/css/tokens.css">
<link rel="stylesheet" href="/css/nouveautes.css">
<link rel="stylesheet" href="/css/reader.css">
<script defer src="/js/trame.js"></script>
<script defer src="/js/reader.js"></script>
<script defer src="/js/editions.js"></script>
</head>
<!-- Generated by scripts/notes-version.mjs from notes-version/. Do not edit. -->
<body id="top" class="nouveautes">
<a class="skip" href="#contenu">${p.evitement}</a>
<header class="mast">
<a class="brand" href="${p.accueilLien}" aria-label="${p.logo}">${signature}</a>
<nav id="links" aria-label="${p.menu}"><a href="${p.accueilLien}">${p.accueilPage}</a><a href="${p.lien}" aria-current="page">${p.nouveautes}</a><a href="/confidentialite/${l === "en" ? "en/" : ""}">${p.confidentialite}</a></nav>
<div class="tools"><a id="language" lang="${other}" hreflang="${other}" href="${p.autreLien}" aria-label="${p.autre}">${other.toUpperCase()}</a><button type="button" aria-label="${p.trame}" data-theme-toggle></button>
<a class="get" href="${p.telechargerLien}"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"/></svg><span>${p.download}</span></a>
<button id="menu" type="button" aria-expanded="false" aria-label="Menu" aria-controls="links"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h18M3 16h18"/></svg></button></div>
</header>
<main id="contenu">
<div class="cover">
<div class="lead">
<h1>${p.nouveautes}<span>.</span></h1>
<p>${p.descriptionPage}</p>
</div><div class="art" data-art="sheets" aria-hidden="true">
<img src="/assets/art/sheets-light.png" alt="" width="340" height="286">
<img src="/assets/art/sheets-dark.png" alt="" width="340" height="286">
<canvas width="340" height="286" hidden></canvas></div></div>
<div class="layout"><aside hidden class="contents"><h2>${p.sommaire}</h2><button class="index-toggle" aria-controls="index" aria-expanded="false" type="button">${p.sommaire}<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg></button>
<nav id="index" aria-label="${p.sommaire}"></nav></aside>
<div class="reading releases">
${articles}
<section class="updates"><h2>${p.maj}</h2><p>${p.chapeau}</p>
 <a href="${p.telechargerLien}"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"/></svg>${p.telecharger}</a></section>
 </div></div>
<dialog id="gallery" aria-labelledby="shot-title">
<div class="viewer">
<div class="viewer-head"><h2 id="shot-title"></h2><button aria-label="${p.fermer}" data-close autofocus><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button></div>
<img id="shot" alt="">
<div class="viewer-controls"><button data-step="-1" aria-label="${p.precedente}"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button><span id="counter" aria-live="polite"></span><button data-step="1" aria-label="${p.suivante}"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></div>
</div></dialog>
<div id="notice" role="status"></div></main>
<footer><a class="brand" href="${p.accueilLien}" aria-label="${p.logo}">${signature}</a><nav aria-label="${p.credit}"><a href="${p.accueilLien}">${p.accueilPage}</a><a href="${p.lien}" aria-current="page">${p.nouveautes}</a><a href="/confidentialite/${l === "en" ? "en/" : ""}">${p.confidentialite}</a><a href="https://github.com/samuelboulery/klythi">GitHub</a></nav>
<a href="#top"><svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>${p.haut}</a></footer>
</body></html>
`;
    const fichier = path.join(
      dossierSite,
      l === "fr" ? "index.html" : "en/index.html",
    );
    fs.mkdirSync(path.dirname(fichier), { recursive: true });
    // Apostrophes et espaces insécables, dans le texte seulement (audit L10).
    fs.writeFileSync(fichier, typographier(page, l));
  }
  ecrirePlan(notes);
};

// --- Sitemap (audit L5, SEO9): each page dated by what it says of itself.
// The news by their last note, the privacy policy by its "last updated"
// line. The home page changes with each release, its text and the version
// the worker writes in: no date rather than a wrong one.
const MOIS_NUMERO = Object.fromEntries(
  LANGUES.flatMap((l) => MOIS[l].map((m, i) => [m.toLowerCase(), i + 1])),
);
const dateDeMiseAJour = (fichier) => {
  const html = fs.readFileSync(path.join(racine, fichier), "utf8");
  const fr = /Dernière mise à jour\s*:\s*(\d{1,2})\s+(\p{L}+)\s+(\d{4})/u.exec(
    html,
  );
  const en = /Last updated:\s*(\p{L}+)\s+(\d{1,2}),\s+(\d{4})/u.exec(html);
  const [jour, mois, annee] = fr
    ? [fr[1], fr[2], fr[3]]
    : en
      ? [en[2], en[1], en[3]]
      : [];
  const m = mois && MOIS_NUMERO[mois.toLowerCase()];
  if (!m) throw new Error(`${fichier} : date de mise à jour introuvable`);
  return `${annee}-${String(m).padStart(2, "0")}-${jour.padStart(2, "0")}`;
};
const ecrirePlan = (notes) => {
  const derniere = notes.at(-1)?.date;
  const pages = [
    ["/"],
    ["/en/"],
    ["/nouveautes/", derniere],
    ["/nouveautes/en/", derniere],
    ["/confidentialite/", dateDeMiseAJour("site/confidentialite/index.html")],
    [
      "/confidentialite/en/",
      dateDeMiseAJour("site/confidentialite/en/index.html"),
    ],
  ];
  const urls = pages
    .map(
      ([lien, date]) =>
        `  <url><loc>${SITE}${lien}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}</url>`,
    )
    .join("\n");
  fs.writeFileSync(
    path.join(racine, "site/sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/notes-version.mjs. Do not edit. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`,
  );
};

// --- GitHub: the notes a release brings, French then English, images
// from the site. `--deja a,b` leaves out the folders the last release had.
// `--depuis <date>`, for a last release from before notes-version/: leaves
// out the notes dated that day or before.
const texteGitHub = (notes, deja, depuis) => {
  const nouvelles = notes
    .filter((n) => !deja.includes(n.date) && !(depuis && n.date <= depuis))
    .reverse();
  const md = (n, l) => {
    const t = n.textes[l];
    const images = n.images
      .map(
        (im) =>
          `![${im[l]}](${SITE}/nouveautes/images/${n.date}/${im.fichier})`,
      )
      .join("\n");
    const article = t.article
      .map((b) =>
        b.type === "liste"
          ? b.elements.map((e) => `- ${mdEnLigne(e)}`).join("\n")
          : b.type === "intertitre"
            ? `#### ${b.texte}`
            : mdEnLigne(b.texte),
      )
      .join("\n\n");
    return `### ${t.titre}\n\n${t.resume}\n\n${images ? `${images}\n\n` : ""}${article}`;
  };
  if (nouvelles.length === 0) return "";
  const langue = (l) => nouvelles.map((n) => md(n, l)).join("\n\n");
  return `${langue("fr")}\n\n<details lang="en"><summary>English</summary>\n\n${langue("en")}\n\n</details>\n\n[klythi.app/nouveautes](${SITE}/nouveautes/)\n`;
};
const mdEnLigne = (segments) =>
  segments
    .map((s) =>
      typeof s === "string" ? s : s.gras ? `**${s.gras}**` : `\`${s.code}\``,
    )
    .join("");

const notes = lire();
const argument = (nom) => {
  const i = process.argv.indexOf(nom);
  return i === -1 ? undefined : (process.argv[i + 1] ?? "");
};
if (process.argv.includes("--github"))
  process.stdout.write(
    texteGitHub(
      notes,
      (argument("--deja") ?? "").split(",").filter(Boolean),
      argument("--depuis"),
    ),
  );
else {
  ecrireApp(notes);
  ecrireSite(notes);
  console.log(`${notes.length} notes de version écrites.`);
}

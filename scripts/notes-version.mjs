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
    titre: "Nouveautés de Klythi",
    titreDocument:
      "Nouveautés de Klythi, dictée et comptes rendus de réunion en local",
    description:
      "Ce qui change dans Klythi, l’app de dictée et de comptes rendus de réunion qui tourne sur votre Mac ou votre PC : chaque version, en images.",
    chapeau:
      "Ce qui change dans Klythi, version après version. Sur Mac, Klythi signale les mises à jour et les installe en un clic ; sur Windows, le Microsoft Store s'en charge. L'installeur Windows téléchargé sur ce site ne se met pas à jour seul : retéléchargez-le pour passer à une nouvelle version.",
    accueil: "Retour à l'accueil",
    accueilLien: "/",
    telecharger: "Télécharger la dernière version",
    telechargerSuite: "pour Mac ou Windows.",
    telechargerLien: "/#telecharger",
    image:
      "Klythi : vous parlez, le texte s’écrit. Dictée et comptes rendus de réunion, sur votre ordinateur.",
    autre: "English",
    autreLien: "/nouveautes/en/",
    lien: "/nouveautes/",
    mention:
      "Cette page ne charge aucune ressource extérieure et ne pose aucun cookie. Le serveur compte les visites sans vous suivre.",
    evitement: "Aller au contenu",
    agrandir: "(taille réelle)",
  },
  en: {
    titre: "What's new in Klythi",
    titreDocument: "What’s new in Klythi, local dictation and meeting notes",
    description:
      "What changes in Klythi, the dictation and meeting notes app that runs on your Mac or PC: every release, with screenshots.",
    chapeau:
      "What changes in Klythi, release after release. On a Mac, Klythi points out updates and installs them in one click; on Windows, the Microsoft Store takes care of them. The Windows installer downloaded from this site does not update itself: download it again to move to a new release.",
    // The home page is in French only, but it is where the download is.
    accueil: "klythi.app (in French)",
    accueilLien: `${SITE}/`,
    telecharger: "Download the latest release",
    telechargerSuite: "for Mac or Windows.",
    telechargerLien: `${SITE}/#telecharger`,
    // The share image is in French: say so rather than translate it (audit SEO6).
    image:
      "The Klythi logo and its French tagline, “Vous parlez, le texte s’écrit.” (You speak, the text writes itself.), with “Dictation and meeting notes, on your computer. Windows and macOS” below, in French.",
    autre: "Français",
    autreLien: "/nouveautes/",
    lien: "/nouveautes/en/",
    mention:
      "This page loads nothing from elsewhere and sets no cookie. The server counts visits without tracking you.",
    evitement: "Skip to content",
    agrandir: "(full size)",
  },
};

// Largeur affichée des captures (nouveautes.css) : le bloc fait 820 px au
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

const htmlNote = (n, l) => {
  const t = n.textes[l];
  const figures = n.images
    .map(
      (im) =>
        // Affichée sur 400 px environ : un lien ouvre la capture en taille réelle (audit L16).
        `<figure class="version__figure"><a class="version__agrandir" href="/nouveautes/images/${n.date}/${im.fichier}"><img src="/nouveautes/images/${n.date}/${im.fichier}" srcset="/nouveautes/images/${n.date}/${im.reduite} 800w, /nouveautes/images/${n.date}/${im.fichier} ${im.largeur}w" sizes="${tailles(n.images.length)}" alt="${echapper(im[l])}" width="${im.largeur}" height="${im.hauteur}" loading="lazy" decoding="async"><span class="lecteur-seul"> ${PAGE[l].agrandir}</span></a></figure>`,
    )
    .join("\n          ");
  const systemes = n.systemes
    ? `<span class="version__systeme">${n.systemes.map((s) => (s === "macos" ? "macOS" : "Windows")).join(", ")}</span>`
    : "";
  // data-note : le worker du site retire la note tant que sa release n'est pas publiée.
  return `<article class="version" id="${n.date}" data-note="${n.date}" aria-labelledby="titre-${n.date}">
        <div class="version__date">
          <p class="legende"><time datetime="${n.date}">${dateLisible(n.date, l)}</time>${n.version ? ` · ${libelleVersion(n.version, l)}` : ""}</p>
          ${systemes}
        </div>
        <div class="version__contenu">
          <h2 id="titre-${n.date}"><a href="#${n.date}">${echapper(t.titre)}</a></h2>
          <p class="chapeau">${echapper(t.resume)}</p>${
            n.images.length
              ? `
          <div class="version__images version__images--${n.images.length}">
          ${figures}
          </div>`
              : ""
          }
          <div class="version__corps">
          ${htmlArticle(t.article)}
          </div>
        </div>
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
    const page = `<!doctype html>
<html lang="${l}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'">
  <title>${p.titreDocument}</title>
  <meta name="description" content="${p.description}">
  <meta name="theme-color" content="#07080a">
  <meta name="color-scheme" content="dark">
  <link rel="canonical" href="${SITE}${p.lien}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Klythi">
  <meta property="og:locale" content="${l === "fr" ? "fr_FR" : "en_US"}">
  <meta property="og:url" content="${SITE}${p.lien}">
  <meta property="og:title" content="${p.titreDocument}">
  <meta property="og:description" content="${p.description}">
  <meta property="og:image" content="${SITE}/assets/partage.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${p.image}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="alternate" hreflang="fr" href="${SITE}/nouveautes/">
  <link rel="alternate" hreflang="en" href="${SITE}/nouveautes/en/">
  <link rel="alternate" hreflang="x-default" href="${SITE}/nouveautes/en/">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="apple-touch-icon" href="/assets/klythi-256.png">
  <link rel="preload" href="/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/css/tokens.css">
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/nouveautes.css">
</head>
<!-- Generated by scripts/notes-version.mjs from notes-version/. Do not edit. -->
<body class="page-versions">
  <a class="evitement bouton bouton--doux bouton--compact" href="#contenu">${p.evitement}</a>

  <div class="fond-halo" aria-hidden="true"></div>
  <header class="entete">
    <div class="conteneur entete__barre">
      <a class="marque" href="${p.accueilLien}">
        <img src="/assets/klythi-56.png" srcset="/assets/klythi-56.png 2x, /assets/klythi-256.png 3x" alt="" width="28" height="28">
        <span>Klythi</span>
      </a>
      <a class="legal__langue" href="${p.autreLien}" hreflang="${l === "fr" ? "en" : "fr"}" lang="${l === "fr" ? "en" : "fr"}">${p.autre}</a>
    </div>
  </header>

  <main id="contenu" class="conteneur versions">
    <header class="versions__tete">
      <h1>${p.titre}</h1>
      <p class="chapeau">${p.chapeau}</p>
      <p class="note"><a href="${p.telechargerLien}">${p.telecharger}</a> ${p.telechargerSuite}</p>
    </header>

      ${articles}
  </main>

  <footer class="pied">
    <div class="conteneur">
      <p class="pied__mention"><a href="${p.accueilLien}">${p.accueil}</a> · <a href="${p.telechargerLien}">${p.telecharger}</a> · ${p.mention}</p>
    </div>
  </footer>
</body>
</html>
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

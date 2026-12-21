// Démo « fichiers » : un fichier déposé, transcrit sur l’ordinateur, puis
// exporté. Aucun fichier n’est jamais lu : tout dépôt joue le scénario du
// fichier d’exemple de atelier/COPY.md.
import { pourCent, tr } from "../langue.js";
import { iconeRubrique } from "./icones-app.js?v=2";

const NB = " ";
const nb = (s) =>
  s
    .replace(/ ([?!:;])/g, `${NB}$1`)
    .replace(/« /g, `«${NB}`)
    .replace(/ »/g, `${NB}»`);

const FICHIER = tr("conference-compost-collectif.m4a", "community-compost-talk.m4a");
const DUREE = "42:18";
const TITRE = tr("Conférence compost collectif", "Community compost talk");

const LIGNES = [
  ["00:02", "00:05", tr("Bonjour à toutes et à tous, merci d’être venus ce soir.", "Good evening everyone, thank you for coming tonight.")],
  ["00:06", "00:11", tr("On va parler du compost collectif, qui tourne depuis deux ans dans le quartier.", "We’re going to talk about the community compost, which has been running in the neighborhood for two years.")],
  ["00:12", "00:17", tr("Au départ, il y avait trois bacs et une dizaine de foyers.", "At first, there were three bins and about ten households.")],
  ["00:18", "00:23", tr("Aujourd’hui, on compte huit bacs et une quarantaine de foyers.", "Today, we have eight bins and about forty households.")],
];

// Extraits composés comme crates/klythi-core/src/export.rs les écrit, avec
// les phrases de LIGNES.
const MOMENTS = [
  ["00:00:02,400", "00:00:05,900"],
  ["00:00:06,300", "00:00:11,800"],
  ["00:00:12,200", "00:00:17,500"],
  ["00:00:18,100", "00:00:23,600"],
];
const PHRASES = LIGNES.map(([, , texte]) => texte);
const point = (t) => t.replace(",", ".");
const EXTRAITS = {
  srt: PHRASES.map((p, i) => `${i + 1}\n${MOMENTS[i][0]} --> ${MOMENTS[i][1]}\n${p}`).join("\n\n"),
  // Réglages d’export par défaut : sans horodatage (audit P21).
  md: PHRASES.join("\n\n"),
  csv: [
    tr("debut;fin;texte", "start;end;text"),
    ...PHRASES.map((p, i) => `${point(MOMENTS[i][0])};${point(MOMENTS[i][1])};${p}`),
  ].join("\n"),
};

// Entrées du menu d’export de l’app, dans l’ordre de COPY.md.
const FORMATS = [
  ["txt", tr("Texte", "Text"), ".txt"],
  ["md", "Markdown", ".md"],
  ["srt", tr("Sous-titres", "Subtitles"), ".srt"],
  ["vtt", tr("Sous-titres web", "Web subtitles"), ".vtt"],
  ["docx", "Word", ".docx"],
  ["json", "JSON", ".json"],
  ["csv", tr("Tableur", "Spreadsheet"), ".csv"],
  ["html", tr("Page web", "Web page"), ".html"],
  ["perso", tr("Format personnalisé", "Custom format"), ".txt"],
];

const LIVE = {
  depot: tr("Fichier ajouté à la file d’attente.", "File added to the queue."),
  nonLu: tr("Votre fichier n’est pas lu : la démo transcrit toujours le fichier d’exemple.", "Your file isn’t read: the demo always transcribes the sample file."),
  enCours: tr(`Transcription de ${FICHIER} sur cet ordinateur.`, `Transcribing ${FICHIER} on this computer.`),
  prete: tr("Transcription terminée. Le bouton Ouvrir l’affiche.", "Transcription done. The Open button shows it."),
  fin: tr("Transcription terminée, 4 lignes affichées.", "Transcription done, 4 lines shown."),
  format: (f) => tr(`Aperçu au format ${f}.`, `Preview in ${f} format.`),
  copie: tr("Transcription copiée.", "Transcript copied."),
};

const TYPE_GLISSE = "application/x-klythi-exemple";

function el(tag, attrs = {}, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
}
const svg = (chemin, taille = 16, vb = 16) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", `0 0 ${vb} ${vb}`);
  s.setAttribute("width", taille);
  s.setAttribute("height", taille);
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("focusable", "false");
  s.innerHTML = chemin;
  return s;
};
const ICONES = {
  depot: '<path d="M16 4v16 M9.5 13.5 16 20l6.5-6.5 M6 21v4.5A1.5 1.5 0 0 0 7.5 27h17a1.5 1.5 0 0 0 1.5-1.5V21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  audio: '<path d="M4 2.5h5l3 3v8H4z M9 2.5v3h3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M6.5 8.5v3M8 7.5v5M9.5 9v2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>',
  coche: '<path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  lecture: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/>',
  copier: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3.5 10.5h-.5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v.5" fill="none" stroke="currentColor" stroke-width="1.3"/>',
};

export function mount(root, { reducedMotion = false } = {}) {
  const reduit = !!reducedMotion;
  const nettoyages = [];
  const ecouter = (cible, type, fn, opts) => {
    cible.addEventListener(type, fn, opts);
    nettoyages.push(() => cible.removeEventListener(type, fn, opts));
  };

  /* Horloge unique, en pause hors écran ou onglet caché. */
  let aLEcran = true;
  let ongletVisible = !document.hidden;
  const taches = new Set();
  const attendre = (ms, fn) => {
    const t = { restant: ms, fn };
    taches.add(t);
    return t;
  };
  let dernier = performance.now();
  const horloge = setInterval(() => {
    const maintenant = performance.now();
    const dt = Math.min(maintenant - dernier, 120);
    dernier = maintenant;
    if (!aLEcran || !ongletVisible) return;
    for (const t of [...taches]) {
      if (!taches.has(t)) continue;
      t.restant -= dt;
      if (t.restant <= 0) {
        taches.delete(t);
        t.fn();
      }
    }
  }, 50);

  const live = el("div", { class: "lecteur-seul", "aria-live": "polite", "aria-atomic": "true" });
  let tAnnonce = null;
  const annoncer = (msg) => {
    clearTimeout(tAnnonce);
    live.textContent = "";
    tAnnonce = setTimeout(() => (live.textContent = nb(msg)), 60);
  };
  const rejouer = (n, classe) => {
    if (reduit || !n) return;
    n.classList.remove(classe);
    void n.offsetWidth;
    n.classList.add(classe);
  };

  let etape = "depot"; // depot | file | editeur
  let format = "srt";

  /* --------------------------------------------------------- Fenêtre */
  const laterale = el(
    "div",
    { class: "d-fichiers-laterale", "aria-hidden": "true" },
    [
      ["dictees", tr("Dictées", "Dictations")],
      ["modes", "Modes"],
      ["transcriptions", "Transcriptions"],
      ["reunions", tr("Réunions", "Meetings")],
      ["vocabulaire", tr("Vocabulaire", "Vocabulary")],
      ["reglages", tr("Réglages", "Settings")],
      ["modeles", tr("Modèles", "Models")],
    ].map(([id, l]) =>
      el("span", { class: `d-fichiers-lat${id === "transcriptions" ? " est-active" : ""}` }, iconeRubrique(id), el("span", { text: l })),
    ),
  );

  /* Dépôt */
  const carteExemple = el(
    "div",
    { class: "d-fichiers-exemple", draggable: "true", "aria-hidden": "true" },
    el("span", { class: "d-fichiers-exemple-icone" }, svg(ICONES.audio, 16)),
    el("span", { class: "d-fichiers-exemple-nom", text: FICHIER }),
    el("span", { class: "d-fichiers-exemple-duree", text: DUREE }),
  );
  const texteZone = el("p", { class: "d-fichiers-zone-texte", text: tr("Déposez un fichier audio ou vidéo", "Drop an audio or video file") });
  const boutonTranscrire = el("button", { type: "button", class: "d-fichiers-bouton-app d-fichiers-bouton-app--accent", text: tr("Transcrire un fichier", "Transcribe a file"), onclick: () => deposer({ exemple: true, focus: true }) });
  const zone = el(
    "div",
    { class: "d-fichiers-zone" },
    el("span", { class: "d-fichiers-zone-icone" }, svg(ICONES.depot, 32, 32)),
    texteZone,
    el("p", { class: "d-fichiers-second", text: tr("Le fichier rejoint la file d’attente des transcriptions.", "The file joins the transcription queue.") }),
    boutonTranscrire,
  );
  const titreDepot = el("h3", { class: "d-fichiers-titre-page", tabindex: "-1", text: "Transcriptions" });
  const sceneDepot = el(
    "div",
    { class: "d-fichiers-scene d-fichiers-scene--depot" },
    titreDepot,
    el("div", { class: "d-fichiers-exemple-rangee" }, el("span", { class: "d-fichiers-second", "aria-hidden": "true", text: tr("Fichier d’exemple", "Sample file") }), carteExemple),
    zone,
  );

  /* File d’attente */
  const titreFile = el("h3", { class: "d-fichiers-titre-page", tabindex: "-1", text: "Transcriptions" });
  const etatFile = el("p", { class: "d-fichiers-file-etat" });
  const remplissage = el("span", { class: "d-fichiers-remplissage" });
  const barre = el("span", { class: "d-fichiers-barre", role: "progressbar", "aria-label": tr("Transcription", "Transcribing"), "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "0" }, remplissage);
  const pourcent = el("span", { class: "d-fichiers-pourcent", text: pourCent(0) });
  const noteNonLu = el("p", { class: "d-fichiers-note", hidden: true, text: nb(LIVE.nonLu) });
  const boutonOuvrir = el("button", { type: "button", class: "d-fichiers-bouton-app", text: tr("Ouvrir", "Open"), hidden: true, onclick: () => ouvrir({ focus: true }) });
  const coche = el("span", { class: "d-fichiers-coche", hidden: true, "aria-hidden": "true" }, svg(ICONES.coche, 14));
  const ligneFile = el(
    "div",
    { class: "d-fichiers-file carte-taillee" },
    el("span", { class: "d-fichiers-exemple-icone", "aria-hidden": "true" }, svg(ICONES.audio, 16)),
    el("div", { class: "d-fichiers-file-corps" }, etatFile, el("div", { class: "d-fichiers-file-jauge" }, barre, pourcent)),
    coche,
    boutonOuvrir,
  );
  const sceneFile = el("div", { class: "d-fichiers-scene d-fichiers-scene--file", hidden: true }, titreFile, ligneFile, noteNonLu);

  /* Éditeur et export */
  const titreEditeur = el("h3", { class: "d-fichiers-titre-page", tabindex: "-1", text: TITRE });
  const lignes = el(
    "ol",
    { class: "d-fichiers-lignes", role: "list", "aria-label": tr("Transcription", "Transcript") },
    LIGNES.map(([debut, fin, texte], i) =>
      el(
        "li",
        { class: "d-fichiers-ligne", style: `--rang:${i}` },
        el("span", { class: "d-fichiers-temps" },
          el("span", { text: debut }),
          el("span", { class: "d-fichiers-temps-fin" }, el("span", { "aria-hidden": "true", text: `→ ${fin}` }), el("span", { class: "lecteur-seul", text: ` ${tr("à", "to")} ${fin}` }))),
        el("span", { class: "d-fichiers-ligne-texte", text: texte }),
      ),
    ),
  );
  const editeur = el(
    "section",
    { class: "d-fichiers-editeur", "aria-label": tr("Transcription", "Transcript") },
    el(
      "div",
      { class: "d-fichiers-editeur-entete" },
      el("p", { class: "d-fichiers-legende", text: tr("Transcription", "Transcript") }),
      el(
        "span",
        { class: "d-fichiers-lecture" },
        el("button", { type: "button", class: "d-fichiers-rond", "aria-disabled": "true", "aria-label": tr("Lire", "Play"), title: tr("Lecture désactivée dans la démo", "Playback is off in the demo") }, svg(ICONES.lecture, 12)),
        el("span", { class: "d-fichiers-second", text: tr("Lecture désactivée dans la démo", "Playback is off in the demo") }),
      ),
    ),
    lignes,
  );

  const radios = {};
  const groupeFormats = el("div", { class: "d-fichiers-formats", role: "radiogroup", "aria-labelledby": "" });
  for (const [id, nom, ext] of FORMATS) {
    radios[id] = el(
      "button",
      { type: "button", role: "radio", class: "d-fichiers-format", "aria-checked": "false", tabindex: "-1", onclick: () => choisirFormat(id, { annonce: true }) },
      el("span", { text: nom }),
      el("span", { class: "d-fichiers-format-ext", text: ext }),
    );
    groupeFormats.append(radios[id]);
  }
  ecouter(groupeFormats, "keydown", (e) => {
    const ids = FORMATS.map((f) => f[0]);
    let i = ids.indexOf(format);
    if (e.key === "ArrowRight" || e.key === "ArrowDown") i = (i + 1) % ids.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") i = (i - 1 + ids.length) % ids.length;
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = ids.length - 1;
    else return;
    e.preventDefault();
    choisirFormat(ids[i], { annonce: true });
    radios[ids[i]].focus();
  });
  const uid = Math.random().toString(36).slice(2, 8);
  const titreExport = el("h4", { class: "d-fichiers-titre-section", id: `d-fichiers-export-${uid}`, text: tr("Exporter", "Export") });
  groupeFormats.setAttribute("aria-labelledby", titreExport.id);

  const nomApercu = el("span", { class: "d-fichiers-apercu-format" });
  const code = el("code", { class: "d-fichiers-code" });
  const pre = el("pre", { class: "d-fichiers-pre", tabindex: "0", "aria-label": tr("Extrait de l’export", "Excerpt of the export") }, code);
  const sansExtrait = el("p", { class: "d-fichiers-sans-extrait", hidden: true, text: tr("Aperçu montré dans la démo pour les sous-titres (.srt), le Markdown (.md) et le tableur (.csv).", "The demo shows a preview for subtitles (.srt), Markdown (.md) and the spreadsheet (.csv).") });
  const statutCopie = el("span", { class: "d-fichiers-statut", "aria-hidden": "true" });
  const boutonCopier = el("button", { type: "button", class: "d-fichiers-bouton-app", onclick: () => copier() }, svg(ICONES.copier, 14), el("span", { text: tr("Copier", "Copy") }));
  const corpsApercu = el("div", { class: "d-fichiers-apercu-corps" }, pre, sansExtrait);
  const apercu = el(
    "section",
    { class: "d-fichiers-apercu", "aria-labelledby": `d-fichiers-apercu-${uid}` },
    el(
      "div",
      { class: "d-fichiers-apercu-entete" },
      el("p", { class: "d-fichiers-legende", id: `d-fichiers-apercu-${uid}`, text: tr("Aperçu de l’export", "Export preview") }),
      nomApercu,
    ),
    corpsApercu,
    el("div", { class: "d-fichiers-apercu-pied" }, boutonCopier, statutCopie),
  );
  const exportBloc = el("section", { class: "d-fichiers-export", "aria-labelledby": titreExport.id }, titreExport, groupeFormats, apercu);

  const sceneEditeur = el(
    "div",
    { class: "d-fichiers-scene d-fichiers-scene--editeur", hidden: true },
    el("div", { class: "d-fichiers-entete" }, titreEditeur, el("p", { class: "d-fichiers-second d-fichiers-chiffres", text: `${FICHIER} · ${DUREE}` })),
    el("div", { class: "d-fichiers-grille" }, editeur, exportBloc),
  );

  const contenu = el("div", { class: "d-fichiers-contenu" }, sceneDepot, sceneFile, sceneEditeur);
  const fenetre = el(
    "div",
    { class: "d-fichiers-fenetre" },
    el(
      "div",
      { class: "d-fichiers-barre-titre", "aria-hidden": "true" },
      el("span", { class: "d-fichiers-ronds" }, el("span"), el("span"), el("span")),
      el("span", { class: "d-fichiers-titre-fenetre", text: "Klythi" }),
    ),
    el("div", { class: "d-fichiers-corps" }, laterale, contenu),
  );

  const boutonRecommencer = el("button", { type: "button", class: "bouton bouton--doux bouton--compact", text: tr("Recommencer", "Start over"), onclick: () => recommencer({ focus: true }) });
  const region = el(
    "div",
    { class: `d-fichiers${reduit ? " d-fichiers--reduit" : ""}`, role: "group", "aria-label": tr("Démonstration de la transcription d’un fichier", "File transcription demo") },
    el("p", { class: "d-fichiers-consigne", text: nb(tr("Déposez le fichier d’exemple dans la zone, ou choisissez « Transcrire un fichier ».", "Drop the sample file in the area, or choose “Transcribe a file”.")) }),
    fenetre,
    el("div", { class: "d-fichiers-commandes" }, boutonRecommencer),
    live,
  );
  root.replaceChildren(region);

  /* ------------------------------------------------- Glisser-déposer */
  // Le fichier n’est jamais lu : seuls les types annoncés sont consultés,
  // pour savoir si c’est la carte d’exemple.
  ecouter(carteExemple, "dragstart", (e) => {
    e.dataTransfer.setData(TYPE_GLISSE, FICHIER);
    e.dataTransfer.setData("text/plain", FICHIER);
    e.dataTransfer.effectAllowed = "copy";
    carteExemple.classList.add("est-tenue");
  });
  ecouter(carteExemple, "dragend", () => carteExemple.classList.remove("est-tenue"));
  let profondeur = 0;
  const survol = (oui) => {
    zone.classList.toggle("est-survolee", oui);
    texteZone.textContent = oui ? tr("Déposez pour transcrire", "Drop to transcribe") : tr("Déposez un fichier audio ou vidéo", "Drop an audio or video file");
  };
  ecouter(zone, "dragenter", (e) => {
    if (etape !== "depot") return;
    e.preventDefault();
    profondeur += 1;
    survol(true);
  });
  ecouter(zone, "dragleave", () => {
    profondeur = Math.max(0, profondeur - 1);
    if (profondeur === 0) survol(false);
  });
  // Toute la démo accepte le dépôt : le navigateur n’ouvre pas le fichier.
  ecouter(region, "dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = zone.contains(e.target) && etape === "depot" ? "copy" : "none";
  });
  ecouter(region, "drop", (e) => {
    e.preventDefault();
    profondeur = 0;
    survol(false);
    if (etape !== "depot" || !zone.contains(e.target)) return;
    const types = e.dataTransfer ? [...e.dataTransfer.types] : [];
    deposer({ exemple: types.includes(TYPE_GLISSE), focus: true });
  });

  /* --------------------------------------------------------- Étapes */
  function montrer(nom) {
    etape = nom;
    const scenes = { depot: sceneDepot, file: sceneFile, editeur: sceneEditeur };
    for (const [k, s] of Object.entries(scenes)) {
      const avant = s.hidden;
      s.hidden = k !== nom;
      if (avant && !s.hidden) rejouer(s, "d-fichiers-entre");
    }
    region.dataset.etape = nom;
  }

  let tTache = null;
  function deposer({ exemple, focus }) {
    if (etape !== "depot") return;
    montrer("file");
    noteNonLu.hidden = exemple;
    boutonOuvrir.hidden = true;
    coche.hidden = true;
    ligneFile.classList.remove("est-finie");
    rejouer(ligneFile, "d-fichiers-glisse");
    regler(0);
    etatFile.textContent = reduit ? tr("En attente", "Waiting") : tr(`Transcription de ${FICHIER}…`, `Transcribing ${FICHIER}…`);
    annoncer(`${LIVE.depot} ${exemple ? "" : `${LIVE.nonLu} `}${LIVE.enCours}`);
    if (focus) titreFile.focus();
    if (reduit) {
      barre.hidden = true;
      pourcent.hidden = true;
      tTache = attendre(900, terminer);
      return;
    }
    barre.hidden = false;
    pourcent.hidden = false;
    // Paliers irréguliers sur 2,4 s, comme une vraie file.
    const paliers = [[300, 8], [350, 23], [300, 37], [400, 52], [300, 64], [350, 81], [250, 93], [150, 100]];
    let i = 0;
    const pas = () => {
      const [ms, v] = paliers[i++];
      regler(v);
      tTache = i < paliers.length ? attendre(paliers[i][0], pas) : attendre(ms + 250, terminer);
    };
    tTache = attendre(paliers[0][0], pas);
  }
  function regler(v) {
    remplissage.style.setProperty("--valeur", String(v / 100));
    barre.setAttribute("aria-valuenow", String(v));
    pourcent.textContent = pourCent(v);
  }
  function terminer() {
    etatFile.textContent = tr("Transcription terminée", "Transcription done");
    barre.hidden = true;
    pourcent.hidden = true;
    coche.hidden = false;
    boutonOuvrir.hidden = false;
    ligneFile.classList.add("est-finie");
    annoncer(LIVE.prete);
    if (region.contains(document.activeElement) || document.activeElement === document.body) boutonOuvrir.focus();
  }
  function ouvrir({ focus }) {
    montrer("editeur");
    rejouer(lignes, "d-fichiers-arrivee");
    rejouer(exportBloc, "d-fichiers-entre-tard");
    choisirFormat(format, { annonce: false });
    annoncer(LIVE.fin);
    if (focus) titreEditeur.focus();
  }

  function choisirFormat(id, { annonce }) {
    format = id;
    for (const [k, r] of Object.entries(radios)) {
      r.setAttribute("aria-checked", String(k === id));
      r.tabIndex = k === id ? 0 : -1;
    }
    const [, nom, ext] = FORMATS.find((f) => f[0] === id);
    nomApercu.textContent = `${nom} ${ext}`;
    const extrait = EXTRAITS[id];
    pre.hidden = !extrait;
    sansExtrait.hidden = !!extrait;
    boutonCopier.hidden = !extrait;
    statutCopie.textContent = "";
    if (extrait) code.textContent = extrait;
    rejouer(corpsApercu, "d-fichiers-entre");
    if (annonce) annoncer(LIVE.format(`${nom} ${ext}`));
  }

  let tStatut = null;
  async function copier() {
    const extrait = EXTRAITS[format];
    if (!extrait) return;
    try {
      if (!navigator.clipboard || !window.isSecureContext) throw new Error("presse-papiers indisponible");
      await navigator.clipboard.writeText(extrait);
      statutCopie.textContent = LIVE.copie;
      annoncer(LIVE.copie);
      clearTimeout(tStatut);
      tStatut = setTimeout(() => (statutCopie.textContent = ""), 3000);
    } catch {
      // Repli silencieux : l’extrait est sélectionné, prêt pour Ctrl+C.
      const sel = window.getSelection();
      if (sel) {
        const r = document.createRange();
        r.selectNodeContents(code);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }
  }

  function recommencer({ focus }) {
    taches.clear();
    tTache = null;
    format = "srt";
    statutCopie.textContent = "";
    montrer("depot");
    survol(false);
    if (focus) boutonTranscrire.focus();
  }

  /* --------------------------------------------- Pause hors écran */
  const io = new IntersectionObserver((entrees) => {
    for (const e of entrees) aLEcran = e.isIntersecting;
  });
  io.observe(region);
  ecouter(document, "visibilitychange", () => {
    ongletVisible = !document.hidden;
  });

  montrer("depot");
  void tTache;

  return {
    destroy() {
      clearInterval(horloge);
      clearTimeout(tAnnonce);
      clearTimeout(tStatut);
      taches.clear();
      io.disconnect();
      nettoyages.forEach((f) => f());
      root.replaceChildren();
    },
  };
}

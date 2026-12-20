// Démo « reunion » : une réunion proposée, enregistrée sur deux pistes,
// transcrite, ses voix nommées, son compte rendu et des questions.
// Tout est simulé : aucun son, aucun micro, aucune donnée réelle.
// Textes repris de atelier/COPY.md.
import { iconeRubrique } from "./icones-app.js?v=2";

const NB = "\u00a0";
/** Espaces insécables du français : avant ? ! : ; et dans les guillemets. */
const nb = (s) =>
  s
    .replace(/ ([?!:;])/g, `${NB}$1`)
    .replace(/« /g, `«${NB}`)
    .replace(/ »/g, `${NB}»`);

const DUREE_REUNION = 292; // 04:52
const TITRE = nb("Point hebdo : refonte du site de l’association");
const META = "Jeudi 7 janvier 2027, 10 h 00 · 04:52 · Visio";

/** Voix : "moi", 1 (Intervenant 1), 2 (Intervenant 2). Couleurs de l’app. */
const COULEUR = { moi: "4", 1: "1", 2: "2" };
const NOMS_PROPOSES = { 1: "Léa", 2: "Thomas" };
const PAROLE = { 1: "1 min 32 de parole", 2: "1 min 48 de parole" };

const LIGNES = [
  ["00:04", "moi", "Bon, on fait le point sur la refonte. Léa, tu en es où des maquettes ?"],
  ["00:11", 1, "L’accueil et la page Agenda sont faites. Il me reste la page Dons, je la finis d’ici demain."],
  ["00:29", "moi", "Parfait. Thomas, côté hébergement ?"],
  ["00:36", 2, "J’ai comparé trois offres. On peut rester chez l’hébergeur actuel, 120 euros par an, ou passer à 85 euros mais il faut tout migrer."],
  ["01:02", 1, "La migration, on n’aura jamais le temps avant la mise en ligne."],
  ["01:14", "moi", "D’accord, on reste où on est. 120 euros, ça tient dans les 400 euros prévus pour la refonte."],
  ["01:51", 2, "Pour la date, je propose le lundi 1er février. Ça laisse deux semaines de tests."],
  ["02:09", "moi", "Ça me va. Léa ?"],
  ["02:13", 1, "Moi aussi, à condition d’avoir les photos de l’atelier avant le 15."],
  ["02:38", "moi", "Je les demande à Karim aujourd’hui."],
  ["03:17", 2, "Dernier point, le formulaire de dons. J’aimerais le faire tester par deux ou trois bénévoles."],
  ["03:40", "moi", "Bonne idée. Tu peux t’en occuper la semaine du 18 ?"],
  ["03:46", 2, "Oui. Je prépare un petit questionnaire pour eux."],
  ["04:31", "moi", "On se revoit jeudi prochain. Merci à vous deux."],
].map(([t, v, x]) => ({ t, v, x: nb(x) }));

const RESUME = nb(
  "Point d’avancement sur la refonte du site. Les maquettes sont presque terminées : il ne reste que la page Dons. L’équipe garde l’hébergeur actuel et fixe la mise en ligne au lundi 1er février.",
);
const DECISIONS = [
  ["Rester chez l’hébergeur actuel, 120 € par an, dans l’enveloppe de 400 € prévue pour la refonte", "01:14"],
  ["Mise en ligne le lundi 1er février, après deux semaines de tests", "01:51"],
  ["Faire tester le formulaire de dons par deux ou trois bénévoles", "03:17"],
];
const ACTIONS = [
  [1, "Finir la maquette de la page Dons", "vendredi 8 janvier"],
  ["moi", "Demander les photos de l’atelier à Karim", "jeudi 7 janvier"],
  [2, "Faire tester le formulaire de dons par des bénévoles", "semaine du 18 janvier"],
  [2, "Préparer le questionnaire des bénévoles", "avant le 18 janvier"],
];

// Réponses : {1} et {2} prennent le nom courant des voix. Comme dans l’app,
// la réponse sur une réunion est un texte seul ; sur toutes les réunions,
// elle cite ses passages par numéro, listés dessous avec leur réunion et
// leur moment.
const QUESTIONS = [
  {
    q: "Qu’a-t-on décidé sur le budget ?",
    r: "On garde l’hébergeur actuel, à 120 € par an : la somme tient dans les 400 € prévus pour la refonte. L’offre à 85 € a été écartée parce qu’elle demandait une migration.",
  },
  {
    q: "Quand le site sera-t-il en ligne ?",
    r: "Le lundi 1er février. {2} l’a proposé pour garder deux semaines de tests, et vous l’avez accepté avec {1}.",
  },
  {
    q: "Qu’est-ce qui pourrait retarder la mise en ligne ?",
    r: "Les photos de l’atelier : {1} en a besoin avant le 15 janvier pour finir les maquettes. Vous avez prévu de les demander à Karim le jour même.",
  },
];
const QUESTION_TOUTES = {
  q: "Qu’a-t-on décidé sur le budget ?",
  r: "Le 17 décembre, l’équipe a fixé une enveloppe de 400 € pour la refonte du site [1]. Le 7 janvier, elle a choisi de garder l’hébergeur actuel à 120 € par an, dans cette enveloppe [2].",
  sources: [
    { n: 1, reunion: "Point hebdo du 17 décembre", t: "03:05" },
    { n: 2, reunion: "Point hebdo : refonte du site de l’association", t: "01:14" },
  ],
};

const ETAPES = ["Enregistrer", "Transcription", "Qui parlait ?", "Compte rendu", "Questions"].map(nb);

const LIVE = {
  proposition: "Une app de visio utilise le micro. Klythi propose d’enregistrer, comme il peut le faire une fois l’option activée.",
  debut: "Enregistrement de deux pistes, Moi et Autres.",
  arret: "Enregistrement arrêté. Transcription sur cet ordinateur.",
  transcription: "Transcription prête, 14 répliques.",
  voix: (ancien, nom) => `${ancien} s’appelle désormais ${nom}, dans toute la réunion.`,
  compteRendu: "Compte rendu prêt : 3 décisions, 4 actions.",
  reponse: (n) => (n ? `Réponse prête, avec ${n} ${n > 1 ? "passages cités" : "passage cité"}.` : "Réponse prête."),
  saut: (t) => `Transcription à ${t}.`,
};

/* ------------------------------------------------------------------ Outils */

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
const svg = (chemin, taille = 16) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 16 16");
  s.setAttribute("width", taille);
  s.setAttribute("height", taille);
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("focusable", "false");
  s.innerHTML = chemin;
  return s;
};
const ICONES = {
  coche: '<path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  lecture: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/>',
};
const secVersHorloge = (s) => {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
};
const horlogeVersSec = (t) => {
  const [m, s] = t.split(":").map(Number);
  return m * 60 + s;
};

/* ------------------------------------------------------------------- Démo */

export function mount(root, { reducedMotion = false } = {}) {
  const reduit = !!reducedMotion;
  const nettoyages = [];
  const ecouter = (cible, type, fn, opts) => {
    cible.addEventListener(type, fn, opts);
    nettoyages.push(() => cible.removeEventListener(type, fn, opts));
  };

  /* Horloge unique : tout ce qui bouge avance ici, et s’arrête quand la
     démo est hors écran ou l’onglet caché. */
  let aLEcran = true;
  let ongletVisible = !document.hidden;
  const actif = () => aLEcran && ongletVisible;
  const taches = new Set();
  const animations = new Set();
  const attendre = (ms, fn) => {
    const t = { restant: ms, fn };
    taches.add(t);
    return t;
  };
  const annuler = (t) => t && taches.delete(t);
  let dernier = performance.now();
  const horloge = setInterval(() => {
    const maintenant = performance.now();
    const dt = Math.min(maintenant - dernier, 120);
    dernier = maintenant;
    if (!actif()) return;
    for (const t of [...taches]) {
      if (!taches.has(t)) continue;
      t.restant -= dt;
      if (t.restant <= 0) {
        taches.delete(t);
        t.fn();
      }
    }
    for (const a of [...animations]) a(dt);
  }, 60);

  /* -------------------------------------------------------------- État */
  const etat = {
    etape: 1,
    max: 1,
    phase: "proposition", // proposition | ignore | enregistrement | traitement | fiche
    onglet: "transcription",
    secondes: 0,
    enPause: false,
    traite: false,
    noms: { 1: null, 2: null },
    plusTard: { 1: false, 2: false },
    portee: "reunion",
    auto: false,
    crAnnonce: false,
    crVu: false,
  };
  const nomDe = (v) => (v === "moi" ? "Moi" : etat.noms[v] ?? `Intervenant ${v}`);
  const responsable = (v) => (v === "moi" ? "Vous" : nomDe(v));

  /* ------------------------------------------------------------ Annonces */
  const live = el("div", { class: "lecteur-seul", "aria-live": "polite", "aria-atomic": "true" });
  let tAnnonce = null;
  const annoncer = (msg) => {
    clearTimeout(tAnnonce);
    live.textContent = "";
    tAnnonce = setTimeout(() => (live.textContent = nb(msg)), 60);
  };
  // Dans la fiche, allerSection fait déjà défiler la page jusqu’au bloc.
  const focaliser = (n) => n && n.focus({ preventScroll: page.contains(n) });

  /* ------------------------------------------------------- Étapes (haut) */
  const boutonsEtapes = ETAPES.map((libelle, i) =>
    el(
      "button",
      {
        type: "button",
        class: "d-reunion-etape",
        onclick: () => {
          if (i + 1 > etat.max) return;
          arreterAuto();
          allerEtape(i + 1, { focus: true });
        },
      },
      el("span", { class: "d-reunion-etape-rond", "aria-hidden": "true" },
        el("span", { class: "d-reunion-etape-num", text: String(i + 1) }),
        svg(ICONES.coche, 14)),
      el("span", { class: "lecteur-seul", text: `Étape ${i + 1}${NB}: ${libelle}` }),
      el("span", { class: "d-reunion-etape-libelle", "aria-hidden": "true", text: libelle }),
    ),
  );
  const etapes = el(
    "ol",
    { class: "d-reunion-etapes", role: "list", "aria-label": "Étapes" },
    boutonsEtapes.map((b) => el("li", { class: "d-reunion-etapes-item" }, b)),
  );
  const etapeCourante = el("p", { class: "d-reunion-etape-courante", "aria-hidden": "true" });

  /* ----------------------------------------------------- Fausse fenêtre */
  const titreFenetre = el("span", { class: "d-reunion-titre-fenetre", text: "Visio" });
  const barre = el(
    "div",
    { class: "d-reunion-barre", "aria-hidden": "true" },
    el("span", { class: "d-reunion-ronds" }, el("span"), el("span"), el("span")),
    titreFenetre,
  );
  const laterale = el(
    "div",
    { class: "d-reunion-laterale", "aria-hidden": "true" },
    [
      ["dictees", "Dictées"],
      ["modes", "Modes"],
      ["transcriptions", "Transcriptions"],
      ["reunions", "Réunions"],
      ["vocabulaire", "Vocabulaire"],
      ["reglages", "Réglages"],
      ["modeles", "Modèles"],
    ].map(([id, l]) =>
      el("span", { class: `d-reunion-lat${id === "reunions" ? " est-active" : ""}` }, iconeRubrique(id), el("span", { text: l })),
    ),
  );

  /* Scène 1 : visio, proposition puis enregistrement. */
  const visio = el(
    "div",
    { class: "d-reunion-visio", "aria-hidden": "true" },
    el("span", { class: "d-reunion-visio-tuile" }, el("span", { class: "d-reunion-visio-tete" })),
    el("span", { class: "d-reunion-visio-tuile" }, el("span", { class: "d-reunion-visio-tete" })),
    el("span", { class: "d-reunion-visio-tuile" }, el("span", { class: "d-reunion-visio-tete" })),
    el("span", { class: "d-reunion-visio-tuile" }, el("span", { class: "d-reunion-visio-tete" })),
  );

  /* La pastille de l’app : un rail accroché au bord droit de l’écran, avec
     une carte à côté pour ce qui demande une réponse (src/fenetres/pastille). */
  const SVGNS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const tour = (r) => 2 * Math.PI * r;
  const ICONE_MICRO = {
    traits: [
      "M9.2 5.8A2.8 2.8 0 0 1 12 3A2.8 2.8 0 0 1 14.8 5.8V10.6A2.8 2.8 0 0 1 12 13.4A2.8 2.8 0 0 1 9.2 10.6Z",
      "M6 11.4a6 6 0 0 0 12 0",
      "M12 17.4V20.6",
    ],
  };
  const ICONE_DRAPEAU = { traits: ["M6 21V4", "M6 4.6h11.2l-2.4 3.9 2.4 3.9H6"] };
  const ICONE_PAUSE = { traits: ["M9 6v12", "M15 6v12"] };
  const ICONE_CARNET = { traits: ["M7 3.5h10a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z", "M9.5 8h5", "M9.5 11.5h5", "M9.5 15h3"] };
  const ICONE_REPRENDRE = { traits: ["M8 5.5v13l10-6.5Z"] };
  const iconeTrace = ({ traits }, cote) => {
    const s = svgEl("svg", { viewBox: "0 0 24 24", width: cote, height: cote, fill: "none", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false" });
    for (const d of traits) s.append(svgEl("path", { d }));
    return s;
  };

  // Le rond du repos : le micro dans un anneau (pointillé bleu quand Klythi
  // propose, ambre pendant l’enregistrement, son opacité suit le niveau).
  const anneauPuce = svgEl("circle", { cx: "22", cy: "22", r: "19.5", fill: "none", "stroke-width": "2.5", "stroke-linecap": "round", class: "d-reunion-puce-arc" });
  const svgPuce = svgEl("svg", { width: "44", height: "44", viewBox: "0 0 44 44", "aria-hidden": "true", class: "d-reunion-puce-anneau" });
  svgPuce.append(svgEl("circle", { cx: "22", cy: "22", r: "19.5", fill: "none", "stroke-width": "2", class: "d-reunion-puce-fond" }), anneauPuce);
  const puce = el("span", { class: "d-reunion-puce", "aria-hidden": "true" }, svgPuce, iconeTrace(ICONE_MICRO, 18));
  const duree = el("span", { class: "d-reunion-duree", text: "00:00" });

  // Niveau d’une piste : un anneau qui se remplit et un point, le nom dessous.
  const creerNiveau = (nom, ton) => {
    const arc = svgEl("circle", { cx: "15", cy: "15", r: "13", fill: "none", "stroke-width": "2.5", "stroke-linecap": "round", stroke: "currentColor", "stroke-dasharray": `0 ${tour(13)}` });
    const s = svgEl("svg", { width: "30", height: "30", viewBox: "0 0 30 30", "aria-hidden": "true" });
    s.append(svgEl("circle", { cx: "15", cy: "15", r: "13", fill: "none", "stroke-width": "2.5", class: "d-reunion-niveau-fond" }), arc);
    const noeud = el(
      "span",
      { class: `d-reunion-niveau d-reunion-niveau--${ton}`, role: "img", "aria-label": `Niveau ${nom}` },
      el("span", { class: "d-reunion-niveau-rond" }, s, el("span", { class: "d-reunion-niveau-point" })),
      el("span", { class: "d-reunion-niveau-nom", text: nom, "aria-hidden": "true" }),
    );
    return { noeud, arc, lisse: 0.1 };
  };
  const niveauMoi = creerNiveau("Moi", "moi");
  const niveauAutres = creerNiveau("Autres", "autres");
  const filet = () => el("span", { class: "d-reunion-filet", "aria-hidden": "true" });
  const boutonRail = (libelle, icone, onclick, classe = "") => {
    const b = el("button", { type: "button", class: `d-reunion-rail-bouton ${classe}`.trim(), "aria-label": libelle, title: libelle, onclick });
    b.append(icone);
    return b;
  };
  const boutonRepere = boutonRail("Poser un repère", iconeTrace(ICONE_DRAPEAU, 14), () => poserRepere());
  const boutonCarnet = boutonRail("Ouvrir le carnet", iconeTrace(ICONE_CARNET, 14), () => ouvrirCarnet());
  const boutonPause = boutonRail("Pause", iconeTrace(ICONE_PAUSE, 14), () => basculerPause());
  const boutonArreter = boutonRail("Arrêter", el("span", { class: "d-reunion-carre", "aria-hidden": "true" }), () => { arreterAuto(); arreter({ focus: true }); });
  const commandesRail = el(
    "div",
    { class: "d-reunion-rail-commandes" },
    filet(),
    niveauMoi.noeud,
    niveauAutres.noeud,
    filet(),
    boutonRepere,
    boutonCarnet,
    boutonPause,
    boutonArreter,
  );
  const rail = el(
    "div",
    { class: "d-reunion-rail" },
    el("span", { class: "d-reunion-joint d-reunion-joint--haut", "aria-hidden": "true" }),
    el("span", { class: "d-reunion-joint d-reunion-joint--bas", "aria-hidden": "true" }),
    puce,
    duree,
    commandesRail,
  );

  // Cartes à côté du rail.
  const boutonEnregistrer = el("button", { type: "button", class: "d-reunion-carte-action d-reunion-carte-action--principal", text: "Enregistrer", onclick: () => { arreterAuto(); enregistrer({ focus: true }); } });
  const boutonToujours = el("button", { type: "button", class: "d-reunion-carte-action", text: "Toujours", title: "Enregistrer, et toujours enregistrer cette app sans demander", onclick: () => { arreterAuto(); enregistrer({ focus: true }); annoncer("Visio sera toujours enregistrée, sans demander."); } });
  const boutonJamais = el("button", { type: "button", class: "d-reunion-carte-action", text: "Jamais", title: "Ne plus proposer pour cette app", onclick: () => { arreterAuto(); ignorer({ jamais: true }); } });
  const boutonIgnorer = el("button", { type: "button", class: "d-reunion-carte-action", text: "Ignorer", onclick: () => { arreterAuto(); ignorer(); } });
  const idCarte = `d-reunion-carte-${Math.random().toString(36).slice(2, 8)}`;
  const carteProposition = el(
    "div",
    { class: "d-reunion-carte carte-taillee", role: "group", "aria-labelledby": idCarte },
    el("span", { class: "d-reunion-carte-titre", id: idCarte, text: "Visio utilise le micro" }),
    el("span", { class: "d-reunion-carte-ligne" }, boutonEnregistrer, boutonToujours, boutonJamais, boutonIgnorer),
  );
  const carteInfo = el("div", { class: "d-reunion-carte carte-taillee", "aria-hidden": "true", hidden: true });
  const ancre = el("div", { class: "d-reunion-ancre", "data-forme": "proposee" }, rail, carteProposition, carteInfo);

  const boutonReproposer = el("button", { type: "button", class: "bouton bouton--doux bouton--compact", text: "Recommencer", onclick: () => { allerEtape(1, { focus: true }); } });
  const texteIgnore = el("p", { class: "d-reunion-second", hidden: true, text: "Klythi ne proposera plus d’enregistrer pour Visio." });
  const ignore = el("div", { class: "d-reunion-ignore", hidden: true }, texteIgnore, boutonReproposer);
  const sceneVisio = el("div", { class: "d-reunion-scene d-reunion-scene--visio" }, visio, ancre, ignore);

  /* Scène 2 : traitement. */
  // Libellés de l’app : Réunions, « En cours » (reunions.json, traitement),
  // et la pastille, « Transcription N % » (audit P23).
  const titreTraitement = el("h3", { class: "d-reunion-titre-page", tabindex: "-1", text: "En cours" });
  const lignesTraitement = [
    ["Transcription", 1300],
    ["Distinction des voix", 800],
    ["Rédaction du compte rendu", 800],
  ].map(([libelle, ms]) => {
    const remplissage = el("span", { class: "d-reunion-barre-remplie" });
    const pourcent = el("span", { class: "d-reunion-pourcent", text: "" });
    const barreP = el("span", { class: "d-reunion-barre-douce", role: "progressbar", "aria-label": libelle, "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "0" }, remplissage);
    const coche = el("span", { class: "d-reunion-coche", "aria-hidden": "true" }, svg(ICONES.coche, 14));
    const ligne = el("li", { class: "d-reunion-traitement-ligne" }, el("span", { class: "d-reunion-traitement-libelle", text: libelle }), barreP, pourcent, coche);
    return { ligne, remplissage, pourcent, barreP, ms, valeur: 0 };
  });
  const segmentsPiste = (piste) => {
    const n = el("div", { class: "d-reunion-segments", "aria-hidden": "true" });
    LIGNES.forEach((l, i) => {
      const estMoi = l.v === "moi";
      if ((piste === "moi") !== estMoi) return;
      const debut = horlogeVersSec(l.t);
      const fin = i + 1 < LIGNES.length ? horlogeVersSec(LIGNES[i + 1].t) : DUREE_REUNION;
      n.append(el("span", { "data-voix": COULEUR[l.v], style: `left:${(debut / DUREE_REUNION) * 100}%;width:${((fin - debut) / DUREE_REUNION) * 100}%` }));
    });
    return n;
  };
  const pistesVoix = () =>
    el(
      "div",
      { class: "d-reunion-pistes-voix" },
      el("div", { class: "d-reunion-piste-voix" }, el("span", { class: "d-reunion-piste-libelle", text: nb("Piste : Moi") }), segmentsPiste("moi")),
      el("div", { class: "d-reunion-piste-voix" }, el("span", { class: "d-reunion-piste-libelle", text: nb("Piste : Autres") }), segmentsPiste("autres")),
    );
  const pistesTraitement = pistesVoix();
  const boutonVoirFiche = el("button", { type: "button", class: "bouton bouton--doux bouton--compact", text: "Ouvrir", hidden: true, onclick: () => montrerFiche({ focus: true }) });
  const sceneTraitement = el(
    "div",
    { class: "d-reunion-scene d-reunion-scene--traitement", hidden: true },
    titreTraitement,
    el("p", { class: "d-reunion-second", text: "À l’arrêt, la transcription et le compte rendu se font seuls, sur cet ordinateur." }),
    el("ol", { class: "d-reunion-traitement", role: "list" }, lignesTraitement.map((l) => l.ligne)),
    pistesTraitement,
    boutonVoirFiche,
  );

  /* Scène 3 : la fiche. */
  const titreFiche = el("h3", { class: "d-reunion-titre-page", tabindex: "-1", text: TITRE });
  const uid = Math.random().toString(36).slice(2, 8);
  // Comme l’app (src/ecrans/reunions/Fiche.tsx) : une page continue, compte
  // rendu, qui parlait, question, transcription ; Exporter dans l’en-tête.
  const page = el("div", { class: "d-reunion-panneau d-reunion-page", tabindex: "0", role: "group", "aria-label": "Fiche de la réunion" });

  // Transcription : qui parlait, pistes, répliques.
  const noteConnue = el(
    "p",
    { class: "d-reunion-note-connue", hidden: true },
    el("span", { class: "d-reunion-badge", text: "Déjà connu" }),
    el("span", { text: "Klythi reconnaîtra ces voix à la prochaine réunion." }),
  );
  const lignesVoix = {};
  const champs = {};
  for (const v of [1, 2]) {
    const ancien = `Intervenant ${v}`;
    const champ = el("input", { type: "text", class: "d-reunion-champ", value: NOMS_PROPOSES[v], "aria-label": `Nom de ${ancien}`, autocomplete: "off", spellcheck: "false" });
    champs[v] = champ;
    const formulaire = el(
      "form",
      { class: "d-reunion-voix-form", onsubmit: (e) => { e.preventDefault(); arreterAuto(); nommer(v, champ.value, { focus: true }); } },
      champ,
      el("button", { type: "submit", class: "d-reunion-bouton-app", text: "Nommer" }),
      el("button", { type: "button", class: "d-reunion-bouton-app d-reunion-bouton-app--fantome", text: "Plus tard", onclick: () => { arreterAuto(); plusTard(v); } }),
    );
    const entete = el(
      "div",
      { class: "d-reunion-voix-entete" },
      el("span", { class: "puce-voix", "data-voix": COULEUR[v], "data-puce": String(v), text: ancien }),
      el("span", { class: "d-reunion-second d-reunion-chiffres", text: PAROLE[v] }),
    );
    lignesVoix[v] = el("li", { class: "d-reunion-voix" }, entete, formulaire);
  }
  const titreQui = el("h4", { class: "d-reunion-titre-section", tabindex: "-1", text: nb("Qui parlait ?") });
  const quiParlait = el(
    "section",
    { class: "d-reunion-qui carte-taillee", "aria-labelledby": `d-reunion-qui-${uid}` },
    titreQui,
    el("p", { class: "d-reunion-second", text: nb("Donnez un nom à une voix : il vaut partout, dans la transcription, le compte rendu et les actions.") }),
    el("ul", { class: "d-reunion-voix-liste", role: "list" }, lignesVoix[1], lignesVoix[2]),
    noteConnue,
  );
  titreQui.id = `d-reunion-qui-${uid}`;

  const lecture = el(
    "div",
    { class: "d-reunion-lecture" },
    el("button", { type: "button", class: "d-reunion-rond-bouton", "aria-disabled": "true", "aria-label": "Lire", title: "Lecture désactivée dans la démo" }, svg(ICONES.lecture, 12)),
    el("span", { class: "d-reunion-second", text: "Lecture désactivée dans la démo" }),
  );
  const repliques = el("ol", { class: "d-reunion-repliques", role: "list", "aria-label": "Transcription" });
  const noeudsLignes = LIGNES.map((l, i) => {
    const puce = el("span", { class: "puce-voix", "data-voix": COULEUR[l.v], "data-puce": String(l.v), text: nomDe(l.v) });
    const li = el(
      "li",
      { class: "d-reunion-replique", id: `d-reunion-l-${l.t.replace(":", "")}-${uid}`, tabindex: "-1", style: `--rang:${i}` },
      el("span", { class: "d-reunion-temps", text: l.t }),
      el("span", { class: "d-reunion-replique-voix" }, puce),
      el("span", { class: "d-reunion-replique-texte", text: l.x }),
    );
    repliques.append(li);
    return li;
  });
  const titreTranscription = el("h4", { class: "d-reunion-titre-section", id: `d-reunion-tr-${uid}`, tabindex: "-1", text: "Transcription" });
  const secTranscription = el(
    "section",
    { class: "d-reunion-bloc", "aria-labelledby": titreTranscription.id },
    titreTranscription,
    el("div", { class: "d-reunion-entete-transcription" }, lecture, pistesVoix()),
    repliques,
  );

  // Compte rendu.
  const boutonTemps = (t) =>
    el("button", { type: "button", class: "d-reunion-renvoi", "aria-label": `Aller au moment ${t} de la transcription`, onclick: () => { arreterAuto(); allerAuMoment(t); } }, t);
  const listeActions = el("ul", { class: "d-reunion-actions", role: "list" });
  const remplirActions = () => {
    listeActions.replaceChildren(
      ...ACTIONS.map(([v, texte, quand], i) => {
        const case_ = el(
          "button",
          {
            type: "button",
            role: "checkbox",
            "aria-checked": "false",
            class: "d-reunion-case",
            onclick: (e) => {
              const b = e.currentTarget;
              b.setAttribute("aria-checked", b.getAttribute("aria-checked") === "true" ? "false" : "true");
            },
          },
          el("span", { class: "d-reunion-case-carre", "aria-hidden": "true" }, svg(ICONES.coche, 11)),
          el("span", { class: "d-reunion-case-texte", text: texte }),
        );
        return el(
          "li",
          { class: "d-reunion-action d-reunion-cascade", style: `--rang:${i + 5}` },
          case_,
          el("span", { class: "d-reunion-action-meta" },
            el("span", { class: "puce-voix", "data-voix": COULEUR[v], "data-puce": String(v), text: responsable(v) }),
            el("span", { class: "d-reunion-second d-reunion-chiffres", text: quand })),
        );
      }),
    );
  };
  remplirActions();
  const titreCr = el("h4", { class: "d-reunion-titre-section", id: `d-reunion-cr-${uid}`, tabindex: "-1", text: "Compte rendu" });
  const compteRendu = el(
    "div",
    { class: "d-reunion-cr" },
    titreCr,
    el("p", { class: "d-reunion-resume d-reunion-cascade", style: "--rang:0", text: RESUME }),
    el("h5", { class: "legende d-reunion-cascade", style: "--rang:1", text: "Décisions" }),
    el(
      "ul",
      { class: "d-reunion-decisions", role: "list" },
      DECISIONS.map(([texte, t], i) => el("li", { class: "d-reunion-cascade", style: `--rang:${i + 2}` }, el("span", { text: `${nb(texte)} ` }), boutonTemps(t))),
    ),
    el("h5", { class: "legende d-reunion-cascade", style: "--rang:5", text: "Actions" }),
    listeActions,
  );
  const secCr = el("section", { class: "d-reunion-bloc", "aria-labelledby": titreCr.id }, compteRendu);

  // Questions.
  const radios = {};
  const groupePortee = el("div", { class: "d-reunion-segmente", role: "radiogroup", "aria-label": "Portée de la question" });
  for (const [id, libelle] of [["reunion", "Cette réunion"], ["toutes", "Toutes vos réunions"]]) {
    radios[id] = el("button", { type: "button", role: "radio", class: "d-reunion-segment", text: libelle, onclick: () => { arreterAuto(); choisirPortee(id, { focus: false }); } });
    groupePortee.append(radios[id]);
  }
  ecouter(groupePortee, "keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    choisirPortee(etat.portee === "reunion" ? "toutes" : "reunion", { focus: true });
  });
  const questionsReunion = el(
    "div",
    { class: "d-reunion-questions-groupe", role: "group", "aria-labelledby": `d-reunion-qr-${uid}` },
    el("p", { class: "legende", id: `d-reunion-qr-${uid}`, text: "Poser une question sur cette réunion" }),
    el(
      "ul",
      { class: "d-reunion-questions-liste", role: "list" },
      QUESTIONS.map((q, i) => el("li", {}, el("button", { type: "button", class: "d-reunion-question", text: nb(`« ${q.q} »`), onclick: () => { arreterAuto(); demander(QUESTIONS[i]); } }))),
    ),
  );
  const questionsToutes = el(
    "div",
    { class: "d-reunion-questions-groupe", hidden: true },
    el(
      "div",
      { class: "d-reunion-invite" },
      el("p", { class: "d-reunion-invite-texte", text: nb("Demander à toutes vos réunions : qu’a-t-on décidé sur le budget ?") }),
      el("button", { type: "button", class: "d-reunion-bouton-app", text: "Demander", onclick: () => { arreterAuto(); demander(QUESTION_TOUTES); } }),
    ),
  );
  const reponse = el("div", { class: "d-reunion-reponse carte-taillee", hidden: true });
  const secQuestions = el("section", { class: "d-reunion-bloc d-reunion-bloc--questions", "aria-label": "Questions" }, groupePortee, questionsReunion, questionsToutes, reponse);
  page.append(secCr, quiParlait, secQuestions, secTranscription);
  const sections = { cr: secCr, qui: quiParlait, questions: secQuestions, transcription: secTranscription };

  // Exporter : la liste des formats de l’app, sans fichier écrit dans la démo.
  const listeFormats = el(
    "ul",
    { class: "d-reunion-menu carte-taillee", role: "list", hidden: true },
    ["Compte rendu complet (.md)", "Texte (.txt)", "Sous-titres (.srt)", "Sous-titres web (.vtt)", "Word (.docx)", "JSON (.json)", "Tableur (.csv)", "Page web (.html)", "Format personnalisé (.txt)"].map((f) =>
      el("li", {}, el("button", { type: "button", class: "d-reunion-menu-element", text: f, onclick: () => fermerExport({ annonce: `Export ${f} simulé : aucun fichier n’est écrit dans la démo.` }) })),
    ),
  );
  const boutonExporter = el("button", { type: "button", class: "d-reunion-bouton-app", text: "Exporter", "aria-expanded": "false", onclick: () => { arreterAuto(); if (listeFormats.hidden) ouvrirExport(); else fermerExport(); } });
  const boutonModifier = el("button", { type: "button", class: "d-reunion-bouton-app d-reunion-bouton-app--fantome", text: "Modifier la transcription", onclick: () => { arreterAuto(); allerSection("transcription", { etapeVoulue: Math.max(2, etat.etape) }); focaliser(titreTranscription); } });
  const actionsFiche = el("div", { class: "d-reunion-fiche-actions" }, boutonModifier, el("div", { class: "d-reunion-menu-ancre" }, boutonExporter, listeFormats));
  function ouvrirExport() {
    listeFormats.hidden = false;
    boutonExporter.setAttribute("aria-expanded", "true");
    listeFormats.querySelector("button")?.focus();
  }
  function fermerExport({ annonce = null } = {}) {
    if (listeFormats.hidden) return;
    listeFormats.hidden = true;
    boutonExporter.setAttribute("aria-expanded", "false");
    boutonExporter.focus();
    if (annonce) annoncer(annonce);
  }
  ecouter(listeFormats, "keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      fermerExport();
    }
  });

  const sceneFiche = el(
    "div",
    { class: "d-reunion-scene d-reunion-scene--fiche", hidden: true },
    el("div", { class: "d-reunion-fiche-entete" }, el("div", {}, titreFiche, el("p", { class: "d-reunion-second d-reunion-chiffres", text: META })), actionsFiche),
    page,
  );

  const contenu = el("div", { class: "d-reunion-contenu" }, sceneVisio, sceneTraitement, sceneFiche);
  const fenetre = el("div", { class: "d-reunion-fenetre" }, barre, el("div", { class: "d-reunion-corps" }, laterale, contenu));

  /* ---------------------------------------------------------- Commandes */
  const boutonPrecedent = el("button", { type: "button", class: "bouton bouton--doux bouton--compact", text: "Étape précédente", onclick: () => { arreterAuto(); if (etat.etape > 1) allerEtape(etat.etape - 1, { focus: true }); } });
  const boutonSuivant = el("button", { type: "button", class: "bouton bouton--doux bouton--compact", text: "Étape suivante", onclick: () => { arreterAuto(); suivant({ focus: true }); } });
  const libelleAuto = el("span", { text: "Lancer la démo" });
  const iconeAuto = el("span", { class: "d-reunion-icone-auto", "aria-hidden": "true" }, svg(ICONES.lecture, 14));
  const boutonAuto = el("button", { type: "button", class: "bouton bouton--plein bouton--compact", hidden: reduit, onclick: () => (etat.auto ? arreterAuto() : lancerAuto()) }, iconeAuto, libelleAuto);
  const boutonRecommencer = el("button", { type: "button", class: "bouton bouton--lien bouton--compact", text: "Recommencer", onclick: () => { arreterAuto(); recommencer({ focus: true }); } });
  const commandes = el(
    "div",
    { class: "d-reunion-commandes" },
    el("div", { class: "d-reunion-commandes-pas" }, boutonPrecedent, boutonSuivant),
    el("div", { class: "d-reunion-commandes-lecture" }, boutonAuto, boutonRecommencer),
  );

  const region = el(
    "div",
    { class: `d-reunion${reduit ? " d-reunion--reduit" : ""}`, role: "region", "aria-label": "Démonstration d’une réunion enregistrée" },
    el("p", { class: "d-reunion-consigne", text: "Lancez l’enregistrement, puis parcourez les étapes. Tout est simulé, aucun son n’est joué." }),
    etapes,
    etapeCourante,
    fenetre,
    commandes,
    live,
  );
  root.replaceChildren(region);

  /* -------------------------------------------------------- Rendu commun */
  const rejouer = (n, classe) => {
    if (reduit || !n) return;
    n.classList.remove(classe);
    void n.offsetWidth;
    n.classList.add(classe);
  };

  function majEtapes() {
    boutonsEtapes.forEach((b, i) => {
      const n = i + 1;
      b.classList.toggle("est-faite", n < etat.etape && n <= etat.max);
      b.classList.toggle("est-courante", n === etat.etape);
      if (n === etat.etape) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
      // Étape pas encore atteinte : annoncée inactive, hors de la tabulation.
      if (n > etat.max) {
        b.setAttribute("aria-disabled", "true");
        b.tabIndex = -1;
      } else {
        b.removeAttribute("aria-disabled");
        b.removeAttribute("tabindex");
      }
    });
    etapeCourante.textContent = `Étape ${etat.etape} sur 5${NB}: ${ETAPES[etat.etape - 1]}`;
    boutonPrecedent.disabled = etat.etape === 1;
    boutonSuivant.disabled = etat.phase === "fiche" && etat.etape === 5;
  }

  function montrerScene(nom) {
    const scenes = { visio: sceneVisio, traitement: sceneTraitement, fiche: sceneFiche };
    for (const [k, s] of Object.entries(scenes)) {
      const avant = s.hidden;
      s.hidden = k !== nom;
      if (avant && !s.hidden) rejouer(s, "d-reunion-entre");
    }
    const klythi = nom !== "visio";
    titreFenetre.textContent = klythi ? "Klythi" : "Visio";
    fenetre.classList.toggle("d-reunion-fenetre--app", klythi);
  }

  /* ---------------------------------------------------- Étape 1 : visio */
  let tCarte = null;
  const cacherCarteInfo = () => {
    clearTimeout(tCarte);
    tCarte = null;
    carteInfo.hidden = true;
  };
  /* Une carte brève à côté du rail (« Prévenez les personnes présentes », repère).
     Mouvement réduit : elle reste jusqu’à la suivante. */
  function carteBreve(contenu, ms) {
    cacherCarteInfo();
    carteInfo.replaceChildren(...contenu);
    carteInfo.hidden = false;
    rejouer(carteInfo, "d-reunion-flotte");
    if (!reduit && ms) tCarte = setTimeout(() => { carteInfo.hidden = true; }, ms);
  }
  function formeAncre(forme) {
    ancre.dataset.forme = forme;
    const c = tour(19.5);
    anneauPuce.setAttribute("stroke-dasharray", forme === "proposee" ? "4 6" : `${c} ${c}`);
    if (forme !== "enregistre") anneauPuce.style.opacity = "1";
  }

  function montrerProposition({ focus = false, annonce = true } = {}) {
    arreterEnregistrement();
    cacherCarteInfo();
    etat.phase = "proposition";
    etat.etape = 1;
    etat.enPause = false;
    montrerScene("visio");
    ancre.hidden = false;
    carteProposition.hidden = false;
    ignore.hidden = true;
    formeAncre("proposee");
    duree.textContent = "00:00";
    rejouer(ancre, "d-reunion-glisse");
    majEtapes();
    if (annonce) annoncer(LIVE.proposition);
    if (focus) focaliser(boutonEnregistrer);
  }

  function ignorer({ jamais = false } = {}) {
    etat.phase = "ignore";
    ancre.hidden = true;
    ignore.hidden = false;
    texteIgnore.hidden = !jamais;
    if (jamais) annoncer(texteIgnore.textContent);
    focaliser(boutonReproposer);
  }

  let animOnde = null;
  let parole = { moi: 0, autres: 0, reste: 0 };
  function enregistrer({ focus = false } = {}) {
    etat.phase = "enregistrement";
    etat.etape = 1;
    etat.enPause = false;
    montrerScene("visio");
    ancre.hidden = false;
    carteProposition.hidden = true;
    ignore.hidden = true;
    formeAncre("enregistre");
    rejouer(commandesRail, "d-reunion-deplie");
    majPause();
    etat.secondes = reduit ? DUREE_REUNION : 0;
    duree.textContent = secVersHorloge(etat.secondes);
    carteBreve([el("span", { text: nb("Prévenez les personnes présentes") })], 3200);
    if (reduit) {
      // Jauges fixes, lisibles : un instant de parole figé.
      figerNiveaux();
    } else {
      demarrerOndes();
    }
    majEtapes();
    annoncer(LIVE.debut);
    if (focus) focaliser(boutonArreter);
  }

  function poserNiveau(n, v) {
    const c = tour(13);
    n.arc.setAttribute("stroke-dasharray", `${(c * Math.min(Math.max(v, 0), 1)).toFixed(2)} ${c.toFixed(2)}`);
    n.arc.style.opacity = v > 0.01 ? "1" : "0";
    n.noeud.style.setProperty("--niveau", v.toFixed(2));
  }
  function figerNiveaux() {
    poserNiveau(niveauMoi, 0.55);
    poserNiveau(niveauAutres, 0.8);
    anneauPuce.style.opacity = "1";
  }
  function poserRepere() {
    if (etat.phase !== "enregistrement") return;
    carteBreve(
      [el("span", { class: "d-reunion-carte-repere" }, iconeTrace(ICONE_DRAPEAU, 12), el("span", { text: `Repère à ${secVersHorloge(etat.secondes)}` }))],
      2200,
    );
    annoncer(`Repère posé à ${secVersHorloge(etat.secondes)}.`);
  }

  /* Le carnet : dans l’app une petite fenêtre, ici une carte qui l’explique. */
  function ouvrirCarnet() {
    if (etat.phase !== "enregistrement") return;
    carteBreve(
      [
        el("span", { class: "d-reunion-carte-repere" }, iconeTrace(ICONE_CARNET, 12), el("span", { text: "Carnet" })),
        el("span", { class: "d-reunion-carte-second", text: `Une note écrite à ${secVersHorloge(etat.secondes)} garde ce moment et rejoint la réunion.` }),
      ],
      3600,
    );
    annoncer("Carnet ouvert : vos notes gardent leur moment dans la réunion.");
  }

  function demarrerOndes() {
    if (animOnde) return;
    let cumul = 0;
    animOnde = (dt) => {
      if (etat.enPause) return;
      etat.secondes = Math.min(DUREE_REUNION, etat.secondes + (dt / 1000) * 36);
      duree.textContent = secVersHorloge(etat.secondes);
      cumul += dt;
      if (cumul < 90) return;
      cumul = 0;
      // Qui parle : tours de parole de 0.8 à 2 s, avec des silences courts.
      parole.reste -= 90;
      if (parole.reste <= 0) {
        const r = Math.random();
        parole = r < 0.45 ? { moi: 1, autres: 0 } : r < 0.9 ? { moi: 0, autres: 1 } : { moi: 0, autres: 0 };
        parole.reste = 800 + Math.random() * 1200;
      }
      pousser(niveauMoi, parole.moi);
      pousser(niveauAutres, parole.autres);
      anneauPuce.style.opacity = (0.35 + 0.65 * Math.max(niveauMoi.lisse, niveauAutres.lisse)).toFixed(2);
    };
    animations.add(animOnde);
  }
  function pousser(n, parle) {
    const cible = parle ? 0.4 + Math.random() * 0.6 : 0.03 + Math.random() * 0.08;
    n.lisse = n.lisse * 0.5 + cible * 0.5;
    poserNiveau(n, n.lisse);
  }
  function arreterEnregistrement() {
    if (animOnde) animations.delete(animOnde);
    animOnde = null;
  }
  function basculerPause() {
    etat.enPause = !etat.enPause;
    majPause();
    if (etat.enPause) {
      poserNiveau(niveauMoi, 0);
      poserNiveau(niveauAutres, 0);
      carteBreve([el("span", { class: "d-reunion-carte-second", text: "En pause" })], 0);
    } else {
      cacherCarteInfo();
      if (reduit) figerNiveaux();
    }
  }
  function majPause() {
    const l = etat.enPause ? "Reprendre" : "Pause";
    boutonPause.setAttribute("aria-label", l);
    boutonPause.title = l;
    boutonPause.replaceChildren(iconeTrace(etat.enPause ? ICONE_REPRENDRE : ICONE_PAUSE, 14));
    boutonRepere.disabled = etat.enPause;
    ancre.classList.toggle("est-en-pause", etat.enPause);
  }

  /* ------------------------------------------------- Étape 2 : traitement */
  let tTraitement = null;
  function arreter({ focus = false } = {}) {
    arreterEnregistrement();
    cacherCarteInfo();
    annoncer(LIVE.arret);
    lancerTraitement({ focus });
  }

  function lancerTraitement({ focus = false } = {}) {
    etat.phase = "traitement";
    etat.etape = 2;
    etat.max = Math.max(etat.max, 2);
    montrerScene("traitement");
    boutonVoirFiche.hidden = true;
    pistesTraitement.classList.remove("est-colore");
    majEtapes();
    if (focus) focaliser(titreTraitement);
    if (reduit) {
      lignesTraitement.forEach((l) => regler(l, 100));
      pistesTraitement.classList.add("est-colore");
      etat.traite = true;
      etat.max = Math.max(etat.max, 2);
      boutonVoirFiche.hidden = false;
      annoncer(`${LIVE.arret} ${LIVE.transcription}`);
      return;
    }
    lignesTraitement.forEach((l) => regler(l, 0));
    let i = 0;
    const avancer = () => {
      const l = lignesTraitement[i];
      if (!l) {
        etat.traite = true;
        tTraitement = attendre(450, () => montrerFiche({ focus }));
        return;
      }
      // Remplissage par paliers, comme une vraie jauge.
      const paliers = [18, 41, 64, 82, 100];
      let p = 0;
      const pas = () => {
        regler(l, paliers[p]);
        if (i === 1 && p === 1) pistesTraitement.classList.add("est-colore");
        p += 1;
        if (p < paliers.length) tTraitement = attendre(l.ms / paliers.length, pas);
        else {
          i += 1;
          tTraitement = attendre(120, avancer);
        }
      };
      pas();
    };
    avancer();
  }
  function regler(l, v) {
    l.valeur = v;
    l.remplissage.style.setProperty("--valeur", String(v / 100));
    l.barreP.setAttribute("aria-valuenow", String(v));
    l.pourcent.textContent = v > 0 && v < 100 ? `${v}${NB}%` : "";
    l.ligne.classList.toggle("est-finie", v >= 100);
  }

  /* ------------------------------------------------------ Fiche (2 à 5) */
  let fichePremiere = true;
  function montrerFiche({ focus = false } = {}) {
    annuler(tTraitement);
    etat.traite = true;
    lignesTraitement.forEach((l) => regler(l, 100));
    etat.phase = "fiche";
    montrerScene("fiche");
    allerSection("transcription", { etapeVoulue: 2 });
    if (fichePremiere) {
      rejouer(repliques, "d-reunion-arrivee");
      fichePremiere = false;
    }
    annoncer(LIVE.transcription);
    if (focus) focaliser(titreFiche);
  }

  /* Une étape montre son bloc de la page : on y fait défiler la fiche. */
  function allerSection(id, { etapeVoulue = null } = {}) {
    etat.onglet = id;
    const bloc = sections[id];
    page.scrollTo({ top: Math.max(0, bloc.offsetTop - 8), behavior: reduit ? "auto" : "smooth" });
    let etape = etapeVoulue;
    if (etape === null) etape = id === "transcription" ? 2 : id === "qui" ? 3 : id === "cr" ? 4 : 5;
    etat.etape = etape;
    etat.max = Math.max(etat.max, etape);
    if (id === "cr") {
      if (!etat.crVu) {
        etat.crVu = true;
        rejouer(compteRendu, "d-reunion-arrivee");
      }
      if (!etat.crAnnonce) {
        etat.crAnnonce = true;
        annoncer(LIVE.compteRendu);
      }
    }
    if (id === "questions") choisirPortee(etat.portee, { focus: false });
    majEtapes();
  }

  function allerEtape(n, { focus = false } = {}) {
    if (n === 1) return montrerProposition({ focus });
    if (n === 2 && !etat.traite) return lancerTraitement({ focus });
    if (etat.phase !== "fiche") {
      etat.phase = "fiche";
      montrerScene("fiche");
    }
    if (n === 2) {
      allerSection("transcription", { etapeVoulue: 2 });
      if (focus) focaliser(titreTranscription);
    } else if (n === 3) {
      allerSection("qui", { etapeVoulue: 3 });
      if (focus) {
        const libre = [1, 2].find((v) => !etat.noms[v] && !etat.plusTard[v]);
        focaliser(libre ? champs[libre] : titreQui);
      }
    } else if (n === 4) {
      allerSection("cr");
      if (focus) focaliser(titreCr);
    } else if (n === 5) {
      allerSection("questions");
      if (focus) focaliser(radios[etat.portee]);
    }
  }

  function suivant({ focus = false } = {}) {
    if (etat.phase === "proposition" || etat.phase === "ignore") return enregistrer({ focus });
    if (etat.phase === "enregistrement") return arreter({ focus });
    if (etat.phase === "traitement") return montrerFiche({ focus });
    if (etat.etape < 5) allerEtape(etat.etape + 1, { focus });
  }

  /* Nommer une voix : toutes ses puces changent, en cascade. */
  function nommer(v, valeur, { focus = false } = {}) {
    const nom = String(valeur || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (!nom) {
      champs[v].focus();
      return;
    }
    const ancien = nomDe(v);
    etat.noms[v] = nom;
    let rang = 0;
    region.querySelectorAll(`[data-puce="${v}"]`).forEach((p) => {
      p.textContent = nom;
      p.style.setProperty("--rang", String(rang++));
      rejouer(p, "d-reunion-renomme");
    });
    // La ligne de la voix devient une simple puce nommée.
    const li = lignesVoix[v];
    li.querySelector("form").hidden = true;
    li.classList.add("est-nommee");
    noteConnue.hidden = false;
    rejouer(noteConnue, "d-reunion-entre");
    annoncer(LIVE.voix(ancien, nom));
    if (focus) {
      const autre = [1, 2].find((x) => !etat.noms[x] && !etat.plusTard[x]);
      focaliser(autre ? champs[autre] : titreQui);
    }
  }
  function plusTard(v) {
    etat.plusTard[v] = true;
    lignesVoix[v].hidden = true;
    const autre = [1, 2].find((x) => !etat.noms[x] && !etat.plusTard[x]);
    focaliser(autre ? champs[autre] : titreQui);
  }

  /* Saut à un moment cité. */
  function allerAuMoment(t) {
    const i = LIGNES.findIndex((l) => l.t === t);
    if (i < 0) return;
    allerSection("transcription", { etapeVoulue: Math.max(2, etat.etape) });
    const ligne = noeudsLignes[i];
    const panneau = page;
    const haut = ligne.offsetTop - panneau.clientHeight / 2 + ligne.offsetHeight / 2;
    panneau.scrollTo({ top: Math.max(0, haut), behavior: reduit ? "auto" : "smooth" });
    noeudsLignes.forEach((n) => n.classList.remove("est-citee"));
    void ligne.offsetWidth;
    ligne.classList.add("est-citee");
    ligne.focus({ preventScroll: true });
    annoncer(LIVE.saut(t));
  }

  /* Questions. */
  function choisirPortee(id, { focus = false } = {}) {
    etat.portee = id;
    for (const [k, r] of Object.entries(radios)) {
      r.setAttribute("aria-checked", String(k === id));
      r.tabIndex = k === id ? 0 : -1;
    }
    questionsReunion.hidden = id !== "reunion";
    questionsToutes.hidden = id !== "toutes";
    if (focus) radios[id].focus();
  }

  let generation = 0;
  let tFrappe = null;
  function demander(question) {
    generation += 1;
    const gen = generation;
    annuler(tFrappe);
    const texte = nb(question.r.replace(/\{([12])\}/g, (_, v) => nomDe(Number(v))));
    const titreQ = el("p", { class: "d-reunion-reponse-question", text: nb(`« ${question.q} »`) });
    const attente = el("p", { class: "d-reunion-reponse-attente" }, el("span", { class: "roue", "aria-hidden": "true" }), el("span", { text: "Réponse par le modèle local…" }));
    const corps = el("p", { class: "d-reunion-reponse-texte" });
    const curseur = el("span", { class: "d-reunion-curseur", "aria-hidden": "true" });
    reponse.hidden = false;
    reponse.setAttribute("aria-busy", "true");
    reponse.replaceChildren(titreQ, attente);
    rejouer(reponse, "d-reunion-entre");

    // Jetons : les mots, avec leurs espaces.
    const jetons = (texte.match(/\S+\s*|\s+/g) || []).map((mot) => ({ mot }));
    const finir = () => {
      curseur.remove();
      reponse.removeAttribute("aria-busy");
      if (question.sources) {
        const sources = el(
          "div",
          { class: "d-reunion-sources" },
          el(
            "ul",
            { role: "list" },
            question.sources.map((s) =>
              el(
                "li",
                { class: "d-reunion-source" },
                el("span", { class: "d-reunion-source-numero", text: `[${s.n}]` }),
                el("span", { class: "d-reunion-source-reunion", text: nb(s.reunion) }),
                el("span", { class: "d-reunion-temps", text: s.t }),
              ),
            ),
          ),
        );
        reponse.append(sources);
        rejouer(sources, "d-reunion-entre");
      }
      annoncer(LIVE.reponse(question.sources?.length ?? 0));
    };
    const poser = (j) => document.createTextNode(j.mot);

    if (reduit) {
      attente.remove();
      corps.append(...jetons.map(poser));
      reponse.append(corps);
      finir();
      return;
    }
    tFrappe = attendre(650, () => {
      if (gen !== generation) return;
      attente.remove();
      reponse.append(corps);
      corps.append(curseur);
      let i = 0;
      const pas = () => {
        if (gen !== generation) return;
        const j = jetons[i++];
        const n = poser(j);
        if (j.mot) {
          const s = el("span", { class: "d-reunion-mot" });
          s.append(n);
          corps.insertBefore(s, curseur);
        } else corps.insertBefore(n, curseur);
        if (i < jetons.length) tFrappe = attendre(j.mot && !j.mot.trim() ? 0 : 90 + Math.random() * 50, pas);
        else finir();
      };
      pas();
    });
  }

  /* -------------------------------------------------- Lecture automatique */
  let tAuto = null;
  function lancerAuto() {
    if (reduit) return;
    if (etat.phase === "fiche" && etat.etape === 5) recommencer({ focus: false });
    etat.auto = true;
    majAuto();
    tAuto = attendre(1200, pasAuto);
  }
  function arreterAuto() {
    if (!etat.auto) return;
    etat.auto = false;
    annuler(tAuto);
    tAuto = null;
    majAuto();
  }
  function majAuto() {
    libelleAuto.textContent = etat.auto ? "Mettre en pause" : "Lancer la démo";
    iconeAuto.replaceChildren(svg(etat.auto ? ICONES.pause : ICONES.lecture, 14));
  }
  function pasAuto() {
    if (!etat.auto) return;
    let suite = 6000;
    if (etat.phase === "proposition" || etat.phase === "ignore") enregistrer();
    else if (etat.phase === "enregistrement") {
      if (etat.enPause) basculerPause();
      arreter();
      suite = 9000;
    } else if (etat.phase === "traitement") suite = 1000;
    else if (etat.etape === 2) {
      allerEtape(3);
      suite = 2000;
    } else if (etat.etape === 3) {
      const libre = [1, 2].find((v) => !etat.noms[v] && !etat.plusTard[v]);
      if (libre) {
        nommer(libre, champs[libre].value || NOMS_PROPOSES[libre]);
        suite = 1800;
      } else allerEtape(4);
    } else if (etat.etape === 4) {
      allerEtape(5);
      choisirPortee("reunion");
      demander(QUESTIONS[0]);
      suite = 9000;
    } else {
      arreterAuto();
      return;
    }
    tAuto = attendre(suite, pasAuto);
  }

  /* ---------------------------------------------------------- Remise à zéro */
  function recommencer({ focus = false } = {}) {
    generation += 1;
    annuler(tFrappe);
    annuler(tTraitement);
    Object.assign(etat, {
      etape: 1, max: 1, traite: false, noms: { 1: null, 2: null }, plusTard: { 1: false, 2: false },
      portee: "reunion", crAnnonce: false, crVu: false, enPause: false,
    });
    fichePremiere = true;
    for (const v of [1, 2]) {
      lignesVoix[v].hidden = false;
      lignesVoix[v].classList.remove("est-nommee");
      lignesVoix[v].querySelector("form").hidden = false;
      champs[v].value = NOMS_PROPOSES[v];
    }
    region.querySelectorAll("[data-puce]").forEach((p) => {
      const v = p.dataset.puce === "moi" ? "moi" : Number(p.dataset.puce);
      p.textContent = nomDe(v);
    });
    remplirActions();
    noteConnue.hidden = true;
    reponse.hidden = true;
    reponse.replaceChildren();
    noeudsLignes.forEach((n) => n.classList.remove("est-citee"));
    page.scrollTop = 0;
    fermerExport();
    etat.onglet = "transcription";
    montrerProposition({ focus });
  }

  /* ----------------------------------------------- Pause hors écran, caché */
  const io = new IntersectionObserver((entrees) => {
    for (const e of entrees) aLEcran = e.isIntersecting;
    // L'arc CSS de la pastille s'arrête aussi hors écran (audit L11).
    region.classList.toggle("est-hors-ecran", !aLEcran);
  });
  io.observe(region);
  ecouter(document, "visibilitychange", () => {
    ongletVisible = !document.hidden;
  });

  montrerProposition({ focus: false, annonce: false });

  return {
    destroy() {
      clearInterval(horloge);
      clearTimeout(tAnnonce);
      clearTimeout(tCarte);
      taches.clear();
      animations.clear();
      io.disconnect();
      nettoyages.forEach((f) => f());
      root.replaceChildren();
    },
  };
}

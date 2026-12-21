// Démo « dictee » : maintenir pour dicter, six modes, consigne sur la
// sélection, historique. Aucun micro, aucun son : la reconnaissance est
// simulée, les textes viennent de atelier/COPY.md.
//
// Maintien : souris, tactile, Espace ou Entrée sur le bouton, ou le raccourci
// de l’app (Ctrl+Espace, Option+Espace sur Mac) tant que le focus est dans la
// démo. Mouvement réduit : le bouton avance par étapes, le texte arrive d’un
// coup, l’onde devient une jauge fixe.

import { entreGuillemets, tr } from "../langue.js";

const APP = tr("Courrier", "Mail");
const DUREE_MIN = 500; // en dessous, on demande de maintenir plus longtemps
const PAS_ONDE = 60;
const MISE_EN_FORME = 900;
const CLOCHE = [
  3, 5.5, 7, 8.2, 9.2, 10.1, 10.8, 11.4, 11.8, 12.1, 12.3, 12.3, 12.1, 11.8,
  11.4, 10.8, 10.1, 9.2, 8.2, 7, 5.5, 3,
];
const NB = " ";

/* Les six modes livrés avec l’app, dans son ordre, avec ses noms, ses
   teintes et ses icônes (src/ui/icones/traces.ts, carré de 24). */
const MODES = [
  {
    id: "brut",
    nom: tr("Voix brute", "Raw voice"),
    teinte: "var(--teinte-gray)",
    aide: tr("Le texte reconnu est collé tel quel, sans passer par le modèle de texte. Le plus rapide.", "The recognized text is pasted as is, without going through the text model. The fastest."),
    icone: {
      traits: [
        "M9.2 5.8A2.8 2.8 0 0 1 12 3A2.8 2.8 0 0 1 14.8 5.8V10.6A2.8 2.8 0 0 1 12 13.4A2.8 2.8 0 0 1 9.2 10.6Z",
        "M6 11.4a6 6 0 0 0 12 0",
        "M12 17.4V20.6",
      ],
    },
  },
  {
    id: "nettoyage",
    nom: tr("Nettoyage", "Cleanup"),
    teinte: "var(--teinte-teal)",
    aide: tr("Ponctuation et majuscules remises, hésitations et répétitions retirées. Les mots restent les vôtres.", "Punctuation and capitals restored, hesitations and repetitions removed. The words stay yours."),
    icone: {
      traits: ["M5.2 18.8 14.4 9.6", "M6.3 16.2 7.8 17.7"],
      pleins: [
        "M18.6 2.4Q19.26 4.74 21.6 5.4Q19.26 6.06 18.6 8.4Q17.94 6.06 15.6 5.4Q17.94 4.74 18.6 2.4Z",
        "M20.3 10.1Q20.72 11.58 22.2 12Q20.72 12.42 20.3 13.9Q19.88 12.42 18.4 12Q19.88 11.58 20.3 10.1Z",
        "M4.8 4.5Q5.17 5.83 6.5 6.2Q5.17 6.57 4.8 7.9Q4.43 6.57 3.1 6.2Q4.43 5.83 4.8 4.5Z",
      ],
    },
  },
  {
    id: "message",
    nom: tr("Message", "Message"),
    teinte: "var(--teinte-blue)",
    aide: tr("Message prêt à envoyer : phrases courtes, ton gardé.", "A message ready to send: short sentences, tone kept.").replace(" :", NB + ":"),
    icone: {
      traits: [
        "M4.2 10.6c0-3.5 3.5-6.2 7.8-6.2s7.8 2.7 7.8 6.2-3.5 6.2-7.8 6.2a10 10 0 0 1-2.4-0.3L5.2 19l0.9-3.1a5.9 5.9 0 0 1-1.9-5.3Z",
      ],
      pleins: ["M8.6 9.65A0.95 0.95 0 1 1 8.6 11.55A0.95 0.95 0 1 1 8.6 9.65Z", "M12 9.65A0.95 0.95 0 1 1 12 11.55A0.95 0.95 0 1 1 12 9.65Z", "M15.4 9.65A0.95 0.95 0 1 1 15.4 11.55A0.95 0.95 0 1 1 15.4 9.65Z"],
    },
  },
  {
    id: "courriel",
    nom: tr("Courriel", "Email"),
    teinte: "var(--teinte-indigo)",
    aide: tr("Courriel : formule d’appel, corps, formule de politesse.", "An email: greeting, body, closing.").replace(" :", NB + ":"),
    icone: {
      traits: [
        "M5.4 5.6H18.6A2.2 2.2 0 0 1 20.8 7.8V16.2A2.2 2.2 0 0 1 18.6 18.4H5.4A2.2 2.2 0 0 1 3.2 16.2V7.8A2.2 2.2 0 0 1 5.4 5.6Z",
        "M3.6 6.6 12 13.2l8.4-6.6",
      ],
    },
  },
  {
    id: "note",
    nom: tr("Note", "Note"),
    teinte: "var(--teinte-orange)",
    aide: tr("Note structurée : titres, puces, décisions et actions dégagées.", "A structured note: headings, bullets, decisions and action items pulled out.").replace(" :", NB + ":"),
    icone: {
      traits: [
        "M6.6 3.4H17.4A2.2 2.2 0 0 1 19.6 5.6V18.4A2.2 2.2 0 0 1 17.4 20.6H6.6A2.2 2.2 0 0 1 4.4 18.4V5.6A2.2 2.2 0 0 1 6.6 3.4Z",
        "M8 8.6H16",
        "M8 12H16",
        "M8 15.4H13",
      ],
    },
  },
  {
    id: "consigne",
    nom: tr("Consigne", "Instruction"),
    teinte: "var(--teinte-purple)",
    aide: tr(
      `Sélectionnez un texte, dictez ce qu’il faut en faire («${NB}plus court${NB}», «${NB}en anglais${NB}»)${NB}: il est remplacé. Sans sélection, la dictée est collée telle quelle.`,
      "Select some text, say what to do with it (“shorter”, “in French”): it’s replaced. Without a selection, the dictation is pasted as is.",
    ),
    icone: {
      traits: ["M4.6 6.4H19.4", "M4.6 11H19.4", "M4.6 15.6H14", "M17.4 13.8v3.6M15.6 15.6h3.6"],
    },
  },
];

const PHRASES = [
  {
    brut: tr("euh salut Karim je voulais te dire que la maquette de la page d’accueil est prête enfin presque prête il me manque juste les photos de l’atelier tu peux euh tu peux me les envoyer avant jeudi midi", "um hi Karim I wanted to tell you the homepage mockup is ready well almost ready I’m just missing the workshop photos can you um can you send them to me before Thursday noon"),
    nettoyage: tr(
      `Salut Karim, je voulais te dire que la maquette de la page d’accueil est presque prête. Il me manque juste les photos de l’atelier${NB}: tu peux me les envoyer avant jeudi midi${NB}?`,
      "Hi Karim, I wanted to tell you the homepage mockup is almost ready. I’m just missing the workshop photos: can you send them to me before Thursday noon?",
    ),
    message: tr(
      `Salut Karim, la maquette de la page d’accueil est presque prête. Il me manque juste les photos de l’atelier${NB}: tu peux me les envoyer avant jeudi midi${NB}?`,
      "Hi Karim, the homepage mockup is almost ready. I’m just missing the workshop photos: can you send them to me before Thursday noon?",
    ),
    // Fidèle à l’invite du mode Courriel (crates/klythi-core/src/modes.rs) :
    // formule d’appel et de politesse, le tutoiement dicté gardé, rien
    // d’ajouté au fond (audit P22).
    courriel: [
      tr("Salut Karim,", "Hi Karim,"),
      tr(
        `La maquette de la page d’accueil est presque prête. Il me manque juste les photos de l’atelier${NB}: tu peux me les envoyer avant jeudi midi${NB}?`,
        "The homepage mockup is almost ready. I’m just missing the workshop photos: can you send them to me before Thursday noon?",
      ),
      tr("Bonne journée,", "Have a good day,"),
    ],
    note: [
      { titre: tr("Maquette de la page d’accueil", "Homepage mockup") },
      { puce: tr("Presque prête", "Almost ready") },
      { puce: tr(`Manque${NB}: les photos de l’atelier`, "Missing: the workshop photos") },
      { titre: tr("Action", "Action item") },
      { puce: tr(`Karim${NB}: envoyer les photos de l’atelier, avant jeudi midi`, "Karim: send the workshop photos, before Thursday noon") },
    ],
  },
  {
    brut: tr("et euh pense à prévenir Sophie pour la réunion de lundi", "and um remember to tell Sophie about Monday’s meeting"),
    nettoyage: tr("Et pense à prévenir Sophie pour la réunion de lundi.", "And remember to tell Sophie about Monday’s meeting."),
    message: tr("Pense à prévenir Sophie pour la réunion de lundi.", "Remember to tell Sophie about Monday’s meeting."),
    courriel: [tr("Bonjour,", "Hello,"), tr("Pense à prévenir Sophie pour la réunion de lundi.", "Remember to tell Sophie about Monday’s meeting."), tr("Bonne journée,", "Have a good day,")],
    note: [{ titre: tr("Action", "Action item") }, { puce: tr("Prévenir Sophie pour la réunion de lundi", "Tell Sophie about Monday’s meeting") }],
  },
];

const SELECTION = PHRASES[0].nettoyage;
const CONSIGNES = {
  court: {
    dit: tr("plus court", "shorter"),
    resultat: tr(
      `Karim, la maquette de l’accueil est presque prête. Peux-tu m’envoyer les photos de l’atelier avant jeudi midi${NB}?`,
      "Karim, the homepage mockup is almost ready. Can you send me the workshop photos before Thursday noon?",
    ),
  },
  // Vers l’autre langue que celle de la page.
  traduction: {
    dit: tr("en anglais", "in French"),
    resultat: tr(
      "Hi Karim, the homepage mockup is almost ready. I’m only missing the workshop photos: could you send them to me before Thursday noon?",
      `Salut Karim, la maquette de la page d’accueil est presque prête. Il me manque juste les photos de l’atelier${NB}: peux-tu me les envoyer avant jeudi midi${NB}?`,
    ),
    lang: tr("en", "fr"),
  },
};

const HISTORIQUE_DEPART = [
  { heure: tr("9 h 30", "9:30"), extrait: tr("Le planning du deuxième trimestre tient en trois étapes", "The second-quarter schedule comes down to three steps"), app: tr("Traitement de texte", "Word processor"), mots: 41 },
  { heure: tr("9 h 12", "9:12"), extrait: tr("Idées pour le stand du salon de printemps", "Ideas for the spring fair booth"), app: tr("Notes", "Notes"), mots: 18 },
];

const estMac = () => {
  const p =
    (navigator.userAgentData && navigator.userAgentData.platform) ||
    navigator.platform ||
    "";
  return /mac/i.test(p);
};

const el = (balise, classe, texte) => {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  if (texte != null) n.textContent = texte;
  return n;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const icone = (d, classe, cote = 16) => {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(cote));
  svg.setAttribute("height", String(cote));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  if (classe) svg.setAttribute("class", classe);
  const p = document.createElementNS(SVG_NS, "path");
  p.setAttribute("d", d);
  p.setAttribute("fill", "currentColor");
  svg.append(p);
  return svg;
};

/* Une icône de l’app : traits de 1,6 et formes pleines, carré de 24. */
const iconeApp = ({ traits = [], pleins = [] }, cote = 16) => {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(cote));
  svg.setAttribute("height", String(cote));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const d of traits) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "1.6");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    svg.append(p);
  }
  for (const d of pleins) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", "currentColor");
    svg.append(p);
  }
  return svg;
};

const MICRO =
  "M8 1.5a2.25 2.25 0 0 1 2.25 2.25v3.5a2.25 2.25 0 0 1-4.5 0v-3.5A2.25 2.25 0 0 1 8 1.5zM4 7a.75.75 0 0 1 .75.75 3.25 3.25 0 0 0 6.5 0 .75.75 0 0 1 1.5 0 4.75 4.75 0 0 1-4 4.69V14h-1.5v-1.56A4.75 4.75 0 0 1 3.25 7.75.75.75 0 0 1 4 7z";

/* Clé de comparaison d’un mot : minuscules, sans ponctuation. */
const cle = (mot) =>
  mot
    .toLowerCase()
    .replace(/[ .,:;?!«»“”]/g, "")
    .trim();

const compterMots = (texte) =>
  texte.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length;

/* Alignement mot à mot (plus longue sous-suite commune) entre le texte
   reconnu et le texte final : ce qui part, ce qui reste, ce qui arrive. */
const aligner = (avant, apres) => {
  const a = avant.map(cle);
  const b = apres.map(cle);
  const n = a.length;
  const m = b.length;
  const t = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      t[i][j] = a[i] && a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    }
  }
  const suite = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] && a[i] === b[j]) {
      suite.push({ sorte: avant[i] === apres[j] ? "reste" : "change", avant: avant[i], apres: apres[j] });
      i += 1;
      j += 1;
    } else if (j < m && (i >= n || t[i][j + 1] >= t[i + 1][j])) {
      suite.push({ sorte: "arrive", apres: apres[j] });
      j += 1;
    } else {
      suite.push({ sorte: "part", avant: avant[i] });
      i += 1;
    }
  }
  return suite;
};

export function mount(root, { reducedMotion = false } = {}) {
  const fixe = !!reducedMotion;
  const mac = estMac();
  const modif = mac ? "Option" : "Ctrl";
  const raccourci = `${modif}+${tr("Espace", "Space")}`;
  const uid = `d-dictee-${Math.random().toString(36).slice(2, 8)}`;

  /* ------------------------------------------------------------- État */
  let mode = "nettoyage";
  let phrase = 0;
  let consigne = "court";
  let selectionActive = true; // en mode consigne : le paragraphe est sélectionné
  let remplacee = false; // la sélection a été remplacée
  let dicte = false; // une phrase a été dictée : changer de mode la rejoue
  let etat = "repos"; // repos, ecoute, fin, miseEnForme, colle
  let source = null; // pointeur, touche, raccourci, clic, auto
  let debut = 0;
  let finMaintien = 0;
  let motsAttendus = [];
  let motsMontres = 0;
  // Une consigne dictée sur une sélection la remplace (sinon la dictée est collée).
  let remplaceSel = false;
  let minute = 41;
  let historique = HISTORIQUE_DEPART.slice();
  const onde = CLOCHE.map(() => 0);
  let lisse = 0.4;

  /* Minuteurs par groupe : on sait toujours quoi annuler. */
  const minuteurs = { dictee: new Set(), transfo: new Set(), annonce: new Set(), hud: new Set() };
  const plus = (groupe, fn, ms) => {
    const id = setTimeout(() => {
      minuteurs[groupe].delete(id);
      fn();
    }, ms);
    minuteurs[groupe].add(id);
    return id;
  };
  const vider = (groupe) => {
    for (const id of minuteurs[groupe]) clearTimeout(id);
    minuteurs[groupe].clear();
  };
  let intervalleOnde = 0;
  let modeAnnonce = 0;

  /* ------------------------------------------------------------- DOM */
  const cadre = el("div", "d-dictee");
  cadre.setAttribute("role", "group");
  cadre.setAttribute("aria-label", tr("Démonstration de la dictée", "Dictation demo"));
  if (fixe) cadre.classList.add("d-dictee--fixe");
  const grille = el("div", "d-dictee-grille");

  /* Panneau de contrôle */
  const panneau = el("div", "d-dictee-panneau d-dictee-panneau--modes carte-taillee");
  const commandes = el("div", "d-dictee-panneau d-dictee-panneau--commandes carte-taillee");
  if (!fixe) {
    commandes.append(
      el("p", "d-dictee-usage", tr("Maintenez le bouton ou la barre d’espace pour dicter, puis relâchez.", "Hold the button or the space bar to dictate, then release.")),
    );
  }

  const groupeModes = el("fieldset", "d-dictee-modes");
  groupeModes.setAttribute("role", "radiogroup");
  const legende = el("legend", "legende d-dictee-modes__titre", "Mode");
  legende.id = `${uid}-modes`;
  groupeModes.setAttribute("aria-labelledby", legende.id);
  groupeModes.append(legende);
  const radios = new Map();
  for (const m of MODES) {
    const ligne = el("label", "d-dictee-mode");
    const entree = el("input", "d-dictee-mode__entree");
    entree.type = "radio";
    entree.name = `${uid}-mode`;
    entree.value = m.id;
    entree.checked = m.id === mode;
    const carre = el("span", "d-dictee-mode__icone");
    carre.style.setProperty("--d-dictee-teinte", m.teinte);
    carre.setAttribute("aria-hidden", "true");
    carre.append(iconeApp(m.icone, 14));
    ligne.append(entree, carre, el("span", "d-dictee-mode__nom", m.nom));
    groupeModes.append(ligne);
    radios.set(m.id, entree);
  }
  const aide = el("p", "d-dictee-aide");
  aide.id = `${uid}-aide`;

  const blocConsigne = el("div", "d-dictee-consignes");
  blocConsigne.append(
    el("p", "d-dictee-consignes__texte", tr("Le paragraphe est sélectionné. Maintenez le bouton et choisissez la consigne à dicter.", "The paragraph is selected. Pick the instruction to dictate, then hold the button.")),
  );
  const choixConsignes = el("div", "d-dictee-consignes__choix");
  const boutonsConsigne = new Map();
  for (const [id, c] of Object.entries(CONSIGNES)) {
    const b = el("button", "d-dictee-puce", entreGuillemets(c.dit));
    b.type = "button";
    b.dataset.consigne = id;
    boutonsConsigne.set(id, b);
    choixConsignes.append(b);
  }
  blocConsigne.append(choixConsignes);

  const dicter = el("button", "bouton bouton--doux d-dictee-dicter");
  dicter.type = "button";
  const dicterTexte = el("span", "d-dictee-dicter__texte");
  const touches = el("span", "touches d-dictee-dicter__touches");
  touches.setAttribute("aria-hidden", "true");
  const toucheModif = el("span", "touche", modif);
  const toucheEspace = el("span", "touche", tr("Espace", "Space"));
  touches.append(toucheModif, el("span", "touches__plus", "+"), toucheEspace);
  dicter.append(dicterTexte, touches);

  panneau.append(groupeModes, aide);
  commandes.append(blocConsigne, dicter);
  if (!fixe) {
    const aideClavier = el("p", "d-dictee-clavier", tr("Au clavier, placez-vous sur le bouton et maintenez Espace.", "With the keyboard, focus the button and hold Space."));
    aideClavier.id = `${uid}-clavier`;
    dicter.setAttribute("aria-describedby", aideClavier.id);
    commandes.append(aideClavier);
  }

  const actions = el("div", "d-dictee-actions");
  const voirReconnu = el("button", "bouton bouton--lien bouton--compact", tr("Voir le texte reconnu", "Show the recognized text"));
  voirReconnu.type = "button";
  voirReconnu.setAttribute("aria-expanded", "false");
  voirReconnu.setAttribute("aria-controls", `${uid}-reconnu`);
  const autre = el("button", "bouton bouton--doux bouton--compact", tr("Essayer une autre phrase", "Try another sentence"));
  autre.type = "button";
  const recommencer = el("button", "bouton bouton--lien bouton--compact", tr("Recommencer", "Start over"));
  recommencer.type = "button";
  const liens = el("div", "d-dictee-liens");
  liens.append(voirReconnu, recommencer);
  actions.append(autre, liens);
  commandes.append(actions);

  /* Fausse fenêtre « Courrier » */
  const scene = el("div", "d-dictee-suite");
  const fenetre = el("div", "d-dictee-fenetre");
  const barre = el("div", "d-dictee-barre");
  const ronds = el("span", "d-dictee-ronds");
  ronds.setAttribute("aria-hidden", "true");
  ronds.append(el("span"), el("span"), el("span"));
  barre.append(ronds, el("span", "d-dictee-titre", APP));

  const interieur = el("div", "d-dictee-interieur");
  const laterale = el("div", "d-dictee-laterale");
  laterale.setAttribute("aria-hidden", "true");
  const dossiers = [
    [tr("Boîte de réception", "Inbox"), "M2 3h12v10H2zM3.5 4.5v4h2.75l.75 1.5h2l.75-1.5h2.75v-4z", false],
    [tr("Brouillons", "Drafts"), "M4 1.5h5.5L12 4v10.5H4zM5.5 3v10h5V5H8.5V3z", true],
    [tr("Envoyés", "Sent"), "M1.5 7.5 14.5 2 11 14 8 9.5zM8.8 8.6l1.9 2.9 2-7z", false],
  ];
  for (const [nom, d, actif] of dossiers) {
    const l = el("div", actif ? "d-dictee-dossier d-dictee-dossier--actif" : "d-dictee-dossier");
    l.append(icone(d, "", 16), el("span", "", nom));
    laterale.append(l);
  }

  const message = el("div", "d-dictee-message");
  const champ = (libelle, valeur) => {
    const l = el("div", "d-dictee-champ");
    l.append(el("span", "d-dictee-champ__libelle", tr(`${libelle}${NB}:`, `${libelle}:`)), el("span", "", valeur));
    return l;
  };
  const corps = el("div", "d-dictee-corps");
  corps.setAttribute("role", "textbox");
  corps.setAttribute("aria-multiline", "true");
  corps.setAttribute("aria-readonly", "true");
  corps.setAttribute("aria-label", tr("Corps du message", "Message body"));
  corps.tabIndex = 0;
  const zoneSel = el("div", "d-dictee-zone-sel");
  const zoneDictee = el("div", "d-dictee-zone-dictee");
  corps.append(zoneSel, zoneDictee);
  message.append(champ(tr("À", "To"), "Karim"), champ(tr("Objet", "Subject"), tr("Maquette de l’accueil", "Homepage mockup")), corps);
  interieur.append(laterale, message);

  /* HUD de l’app : bulle en bas au centre de la fenêtre */
  const hud = el("div", "d-dictee-hud");
  hud.setAttribute("aria-hidden", "true");
  hud.dataset.etat = "repos";
  // L’aperçu de l’app : les deux dernières lignes de ce qui est entendu.
  const hudApercu = el("p", "d-dictee-hud__apercu");
  const hudApercuTexte = el("span");
  hudApercu.append(hudApercuTexte);
  const hudLigne = el("div", "d-dictee-hud__ligne");
  const hudMicro = icone(MICRO, "d-dictee-hud__micro", 14);
  const hudOnde = el("span", "onde d-dictee-hud__onde");
  const barres = CLOCHE.map((plafond) => {
    const b = el("span");
    b.style.setProperty("--plafond", `${plafond}px`);
    b.style.setProperty("--niveau", "0");
    hudOnde.append(b);
    return b;
  });
  const hudRoue = el("span", "roue d-dictee-hud__roue");
  const hudLibelle = el("span", "d-dictee-hud__libelle");
  const hudPuce = el("span", "d-dictee-hud__puce");
  const hudDuree = el("span", "d-dictee-hud__duree");
  hudLigne.append(hudMicro, hudOnde, hudRoue, hudLibelle, el("span", "d-dictee-hud__espace"), hudPuce, hudDuree);
  const hudBarre = el("span", "d-dictee-hud__barre");
  hudBarre.append(el("span"));
  hud.append(hudApercu, hudLigne, hudBarre);

  fenetre.append(barre, interieur, hud);

  /* Texte reconnu, historique */
  const reconnu = el("div", "d-dictee-reconnu");
  reconnu.id = `${uid}-reconnu`;
  reconnu.hidden = true;
  const reconnuTexte = el("p", "d-dictee-reconnu__texte");
  reconnu.append(el("p", "legende", tr("Texte reconnu, avant mise en forme", "Recognized text, before formatting")), reconnuTexte);

  const blocHistorique = el("div", "d-dictee-historique");
  const titreHistorique = el("p", "legende", tr("Historique", "History"));
  titreHistorique.id = `${uid}-historique`;
  const listeHistorique = el("ol", "d-dictee-historique__liste");
  listeHistorique.setAttribute("role", "list");
  listeHistorique.setAttribute("aria-labelledby", titreHistorique.id);
  blocHistorique.append(titreHistorique, listeHistorique);

  scene.append(reconnu, blocHistorique);

  const annonce = el("p", "lecteur-seul");
  annonce.setAttribute("aria-live", "polite");
  annonce.setAttribute("aria-atomic", "true");

  grille.append(panneau, fenetre, commandes, scene);
  cadre.append(grille, annonce);
  root.append(cadre);

  /* ------------------------------------------------------ Aides de rendu */
  const nomMode = (id = mode) => MODES.find((m) => m.id === id).nom;

  const annoncer = (texte) => {
    vider("annonce");
    annonce.textContent = "";
    plus("annonce", () => {
      annonce.textContent = texte;
    }, 60);
  };

  const libelleBouton = () => {
    let t;
    if (fixe) {
      if (etat === "ecoute" || etat === "miseEnForme") t = tr("Étape suivante", "Next step");
      else if (etat === "colle") t = tr("Dicter à nouveau", "Dictate again");
      else t = tr("Dicter", "Dictate");
    } else if (etat === "ecoute") t = tr("Relâchez pour écrire", "Release to type");
    else if (etat === "repos" && !dicte && !remplacee) t = tr("Maintenir pour dicter", "Hold to dictate");
    else t = tr("Dicter à nouveau", "Dictate again");
    dicterTexte.textContent = t;
    const occupe = !fixe && (etat === "fin" || etat === "miseEnForme");
    if (occupe) dicter.setAttribute("aria-disabled", "true");
    else dicter.removeAttribute("aria-disabled");
    const enfonce = etat === "ecoute";
    toucheModif.classList.toggle("est-enfoncee", enfonce);
    toucheEspace.classList.toggle("est-enfoncee", enfonce);
    dicter.classList.toggle("d-dictee-dicter--ecoute", enfonce);
  };

  const majPanneau = () => {
    const m = MODES.find((x) => x.id === mode);
    aide.textContent = m.aide;
    blocConsigne.hidden = mode !== "consigne";
    for (const [id, b] of boutonsConsigne) {
      b.setAttribute("aria-pressed", String(id === consigne && mode === "consigne"));
    }
    hudPuce.textContent = m.nom;
    for (const [id, r] of radios) r.checked = id === mode;
  };

  const poserOnde = () => {
    barres.forEach((b, i) => b.style.setProperty("--niveau", onde[i].toFixed(3)));
  };

  const hudEtat = (e, details = {}) => {
    vider("hud");
    hud.dataset.etat = e;
    hudApercuTexte.textContent = "";
    hudApercu.hidden = true;
    hudDuree.textContent = "";
    if (e === "repos") {
      hudLibelle.textContent = raccourci;
    } else if (e === "ecoute") {
      // Comme l’app : le micro, la jauge, le mode et la durée, sans libellé.
      hudLibelle.textContent = "";
      hudDuree.textContent = "0:00";
    } else if (e === "miseEnForme") {
      // Le nom du mode suivi de « … », comme dans l’app.
      hudLibelle.textContent = `${hudPuce.textContent}…`;
    } else if (e === "colle") {
      hudLibelle.textContent = tr("Collé", "Pasted");
      hudDuree.textContent = tr(`${details.mots} mots`, `${details.mots} words`);
    }
  };

  const demarrerOnde = () => {
    arreterOnde();
    onde.fill(0);
    lisse = 0.4;
    if (fixe) {
      // Jauge fixe : barres allumées jusqu’au niveau, les autres éteintes.
      const allumees = Math.round(0.7 * CLOCHE.length);
      barres.forEach((b, i) => b.classList.toggle("d-dictee-eteinte", i >= allumees));
      return;
    }
    poserOnde();
    intervalleOnde = setInterval(() => {
      const parle = motsMontres < motsAttendus.length && Math.random() > 0.1;
      const cible = parle ? 0.35 + Math.random() * 0.65 : 0.05 + Math.random() * 0.1;
      lisse += (cible - lisse) * 0.55;
      onde.shift();
      onde.push(lisse);
      poserOnde();
      const s = Math.floor((performance.now() - debut) / 1000);
      hudDuree.textContent = `0:${String(s).padStart(2, "0")}`;
    }, PAS_ONDE);
  };
  const arreterOnde = () => {
    if (intervalleOnde) clearInterval(intervalleOnde);
    intervalleOnde = 0;
    onde.fill(0);
    poserOnde();
  };

  /* ------------------------------------------------------- Corps du message */
  const motSpan = (texte, classe = "") => {
    const s = el("span", `d-dictee-mot ${classe}`.trim(), texte);
    s.style.setProperty("--l", String(texte.length));
    return s;
  };

  const paragrapheMots = (mots, classe) => {
    const p = el("p", classe);
    for (const m of mots) p.append(motSpan(m));
    return p;
  };

  const rendreFinal = (cible, conteneur, anime) => {
    conteneur.textContent = "";
    if (cible.paragraphes) {
      cible.paragraphes.forEach((texte, rang) => {
        const p = el("p", "d-dictee-texte d-dictee-courriel", texte);
        if (anime) {
          p.classList.add("d-dictee-entre");
          p.style.setProperty("--rang", String(rang));
        }
        conteneur.append(p);
      });
      return;
    }
    if (cible.lignes) {
      let liste = null;
      cible.lignes.forEach((l, rang) => {
        if (l.titre) {
          liste = null;
          const t = el("p", "d-dictee-note__titre", l.titre);
          if (anime) {
            t.classList.add("d-dictee-entre");
            t.style.setProperty("--rang", String(rang));
          }
          conteneur.append(t);
        } else {
          if (!liste) {
            liste = el("ul", "d-dictee-note__liste");
            conteneur.append(liste);
          }
          const li = el("li", "", l.puce);
          if (anime) {
            li.classList.add("d-dictee-entre", "d-dictee-entre--puce");
            li.style.setProperty("--rang", String(rang));
          }
          liste.append(li);
        }
      });
      return;
    }
    const p = paragrapheMots(cible.texte.split(" "), "d-dictee-texte");
    if (anime) p.classList.add("d-dictee-entre");
    conteneur.append(p);
  };

  const cibleDe = (m, ph) => {
    const P = PHRASES[ph];
    if (m === "note") return { lignes: P.note };
    if (m === "nettoyage") return { texte: P.nettoyage };
    if (m === "message") return { texte: P.message };
    if (m === "courriel") return { paragraphes: P.courriel };
    return { texte: P.brut };
  };

  /* Du texte reconnu (gris) au texte du mode : les mots en trop partent,
     la ponctuation et les majuscules arrivent, ou la note se met en puces. */
  const transformer = (cible, conteneur, anime) => {
    vider("transfo");
    if (!anime || fixe) {
      rendreFinal(cible, conteneur, false);
      return;
    }
    const p = conteneur.querySelector(".d-dictee-texte");
    const avant = PHRASES[phrase].brut.split(" ");
    if (cible.lignes || cible.paragraphes) {
      if (p) p.classList.add("d-dictee-part");
      plus("transfo", () => rendreFinal(cible, conteneur, true), 200);
      return;
    }
    const suite = aligner(avant, cible.texte.split(" "));
    const nouveau = el("p", "d-dictee-texte d-dictee-texte--transfo");
    const aChanger = [];
    for (const s of suite) {
      if (s.sorte === "part") {
        nouveau.append(motSpan(s.avant, "d-dictee-mot--part"));
      } else if (s.sorte === "arrive") {
        nouveau.append(motSpan(s.apres, "d-dictee-mot--arrive"));
      } else if (s.sorte === "change") {
        const span = motSpan(s.avant, "d-dictee-mot--avant");
        aChanger.push([span, s.apres]);
        nouveau.append(span);
      } else {
        nouveau.append(motSpan(s.apres));
      }
    }
    conteneur.textContent = "";
    conteneur.append(nouveau);
    // Le gris passe au blanc tout de suite ; puis les mots changent.
    requestAnimationFrame(() => nouveau.classList.add("d-dictee-texte--pose"));
    plus("transfo", () => {
      for (const [span, texte] of aChanger) {
        span.textContent = texte;
        span.style.setProperty("--l", String(texte.length));
        span.classList.remove("d-dictee-mot--avant");
        span.classList.add("d-dictee-mot--change");
      }
    }, 450);
    plus("transfo", () => {
      // Fin : on retire ce qui est parti, le texte devient un texte simple.
      rendreFinal(cible, conteneur, false);
    }, 1900);
  };

  const rendreSelection = (anime) => {
    zoneSel.textContent = "";
    zoneSel.append(el("p", "legende d-dictee-zone-sel__legende", tr("Sélection", "Selection")));
    const p = el("p", "d-dictee-texte-simple");
    const s = el("span", "d-dictee-selection", SELECTION);
    p.append(s);
    if (anime && !fixe) p.classList.add("d-dictee-entre");
    zoneSel.append(p);
  };

  const rendreRemplace = (anime) => {
    const c = CONSIGNES[consigne];
    zoneSel.textContent = "";
    zoneSel.append(el("p", "legende d-dictee-zone-sel__legende", tr("Remplacé par", "Replaced with")));
    const p = el("p", "d-dictee-texte-simple", c.resultat);
    if (c.lang) p.lang = c.lang;
    if (anime && !fixe) p.classList.add("d-dictee-entre", "d-dictee-remplace");
    zoneSel.append(p);
  };

  /* Le corps tel qu’il doit être au repos, sans animation. */
  const rendrePose = () => {
    vider("transfo");
    zoneDictee.textContent = "";
    zoneSel.textContent = "";
    if (mode === "consigne") {
      if (selectionActive) rendreSelection(false);
      else if (remplacee) rendreRemplace(false);
      if (dicte && !selectionActive) rendreFinal({ texte: PHRASES[phrase].brut }, zoneDictee, false);
      return;
    }
    if (dicte) rendreFinal(cibleDe(mode, phrase), zoneDictee, false);
  };

  const majReconnu = () => {
    reconnuTexte.textContent = PHRASES[phrase].brut;
  };

  const rendreHistorique = (nouvelle) => {
    listeHistorique.textContent = "";
    historique.slice(0, 5).forEach((h, i) => {
      const li = el("li", "d-dictee-historique__ligne");
      if (i === 0 && nouvelle && !fixe) li.classList.add("d-dictee-historique__ligne--neuve");
      const heure = el("span", "d-dictee-historique__heure", h.heure);
      const extrait = el("span", "d-dictee-historique__extrait", h.extrait);
      const app = el("span", "d-dictee-historique__app", `${h.app}, ${h.mots} ${tr("mots", "words")}`);
      li.append(heure, extrait, app);
      listeHistorique.append(li);
    });
  };

  /* --------------------------------------------------------- La dictée */
  const montrerMot = () => {
    motsMontres += 1;
    // Rien n’est écrit dans l’app pendant l’écoute : l’aperçu reste dans le
    // HUD, le texte est collé d’un bloc à la fin (src/fenetres/hud/Hud.tsx).
    hudApercu.hidden = false;
    hudApercuTexte.textContent = motsAttendus.slice(0, motsMontres).join(" ");
  };

  const planifierMots = () => {
    let t = 220;
    for (let k = 0; k < motsAttendus.length; k += 1) {
      plus("dictee", () => {
        if (etat === "ecoute") montrerMot();
      }, t);
      t += 90 + Math.random() * 50;
    }
    return t;
  };

  const demarrer = (src) => {
    if (etat === "ecoute" || etat === "fin" || etat === "miseEnForme") return;
    clearTimeout(modeAnnonce);
    vider("dictee");
    vider("transfo");
    vider("hud");
    etat = "ecoute";
    source = src;
    debut = performance.now();
    motsMontres = 0;
    remplaceSel = mode === "consigne" && selectionActive;
    motsAttendus = (remplaceSel ? CONSIGNES[consigne].dit : PHRASES[phrase].brut).split(" ");
    if (!remplaceSel) {
      zoneDictee.textContent = "";
      if (mode !== "consigne") zoneSel.textContent = "";
    }
    hudEtat("ecoute");
    demarrerOnde();
    libelleBouton();
    annoncer(fixe ? tr("Écoute.", "Listening.") : tr("Écoute. Relâchez pour écrire.", "Listening. Release to type."));
    if (fixe) {
      // Le texte reconnu arrive d’un coup.
      while (motsMontres < motsAttendus.length) montrerMot();
      return;
    }
    return planifierMots();
  };

  const coller = () => {
    vider("dictee");
    etat = "colle";
    let texteColle;
    let fin;
    if (remplaceSel) {
      rendreRemplace(true);
      selectionActive = false;
      remplacee = true;
      texteColle = CONSIGNES[consigne].resultat;
      fin = `${tr("Sélection remplacée, consigne", "Selection replaced, instruction")} ${entreGuillemets(CONSIGNES[consigne].dit)}.`;
    } else if (mode === "consigne") {
      rendreFinal({ texte: PHRASES[phrase].brut }, zoneDictee, !fixe);
      texteColle = PHRASES[phrase].brut;
      dicte = true;
    } else {
      const cible = cibleDe(mode, phrase);
      // Collé d’un bloc, déjà mis en forme.
      rendreFinal(cible, zoneDictee, !fixe);
      corps.scrollTop = corps.scrollHeight;
      texteColle = cible.lignes
        ? cible.lignes.map((l) => l.titre || l.puce).join(" ")
        : cible.paragraphes
          ? cible.paragraphes.join(" ")
          : cible.texte;
      if (mode !== "brut") fin = tr(`Texte collé dans ${APP}, mode ${nomMode()}.`, `Text pasted into ${APP}, ${nomMode()} mode.`);
      dicte = true;
    }
    const mots = compterMots(texteColle);
    hudEtat("colle", { mots });
    arreterOnde();
    const extrait = texteColle.length > 60 ? `${texteColle.slice(0, 58).trimEnd()}…` : texteColle;
    historique.unshift({ heure: tr(`9 h ${Math.min(minute, 59)}`, `9:${Math.min(minute, 59)}`), extrait, app: APP, mots });
    minute += 1;
    rendreHistorique(true);
    majReconnu();
    libelleBouton();
    if (fin) annoncer(fin);
  };

  const traiter = () => {
    arreterOnde();
    if (mode === "brut" || (mode === "consigne" && !remplaceSel)) {
      annoncer(
        mode === "brut"
          ? tr(`Texte collé dans ${APP}, sans mise en forme.`, `Text pasted into ${APP}, no formatting.`)
          : tr(`Aucune sélection${NB}: la dictée est collée telle quelle.`, "No selection: the dictation is pasted as is."),
      );
      if (fixe) coller();
      else plus("dictee", coller, 250);
      return;
    }
    etat = "miseEnForme";
    hudEtat("miseEnForme");
    libelleBouton();
    annoncer(tr("Mise en forme par le modèle local.", "Formatting with the local model."));
    if (!fixe) plus("dictee", coller, MISE_EN_FORME);
  };

  const relacher = () => {
    if (etat !== "ecoute") return;
    finMaintien = performance.now();
    const duree = finMaintien - debut;
    if (!fixe && duree < DUREE_MIN && source !== "auto") {
      // Trop court : rien n’est écrit, on dit de maintenir plus longtemps.
      vider("dictee");
      etat = "repos";
      arreterOnde();
      rendrePose();
      hudEtat("repos");
      libelleBouton();
      annoncer(tr("Maintenez un peu plus longtemps pour dicter.", "Hold a little longer to dictate."));
      return;
    }
    // Relâché avant la fin de la phrase : la reconnaissance se termine vite.
    etat = "fin";
    libelleBouton();
    vider("dictee");
    const finir = () => {
      if (motsMontres < motsAttendus.length) {
        montrerMot();
        plus("dictee", finir, 30);
      } else {
        traiter();
      }
    };
    if (fixe) {
      while (motsMontres < motsAttendus.length) montrerMot();
      traiter();
    } else {
      finir();
    }
  };

  /* Mouvement réduit : un clic par étape. */
  const etapeSuivante = () => {
    if (etat === "repos" || etat === "colle") demarrer("clic");
    else if (etat === "ecoute") relacher();
    else if (etat === "miseEnForme") coller();
  };

  /* Activation sans maintien (lecteur d’écran, commande vocale) : la
     dictée se fait toute seule, comme si le bouton était tenu. */
  const dicteeAuto = () => {
    const duree = demarrer("auto");
    if (duree) plus("dictee", relacher, duree + 300);
  };

  /* ----------------------------------------------------------- Modes */
  const choisirMode = (id) => {
    if (id === mode) return;
    if (etat === "ecoute" || etat === "fin" || etat === "miseEnForme") {
      majPanneau(); // pas de changement pendant une dictée
      return;
    }
    const ancien = mode;
    mode = id;
    etat = "repos";
    hudEtat("repos");
    majPanneau();
    libelleBouton();
    clearTimeout(modeAnnonce);
    modeAnnonce = setTimeout(() => annoncer(tr(`Mode ${nomMode()} choisi.`, `${nomMode()} mode selected.`)), 350);

    vider("transfo");
    if (mode === "consigne") {
      selectionActive = true;
      remplacee = false;
      zoneDictee.textContent = "";
      rendreSelection(true);
      return;
    }
    zoneSel.textContent = "";
    if (!dicte) {
      zoneDictee.textContent = "";
      return;
    }
    // Rejouer sur le même texte reconnu : il revient en gris, puis se met
    // en forme selon le nouveau mode.
    if (fixe) {
      rendreFinal(cibleDe(mode, phrase), zoneDictee, false);
      return;
    }
    zoneDictee.textContent = "";
    const p = paragrapheMots(PHRASES[phrase].brut.split(" "), "d-dictee-texte d-dictee-texte--apercu");
    if (ancien !== "brut") p.classList.add("d-dictee-entre");
    zoneDictee.append(p);
    plus("transfo", () => transformer(cibleDe(mode, phrase), zoneDictee, true), 380);
  };

  const choisirConsigne = (id) => {
    if (etat === "ecoute" || etat === "fin" || etat === "miseEnForme") return;
    consigne = id;
    selectionActive = true;
    remplacee = false;
    etat = "repos";
    hudEtat("repos");
    zoneDictee.textContent = "";
    rendreSelection(true);
    majPanneau();
    libelleBouton();
  };

  const remettre = () => {
    vider("dictee");
    vider("transfo");
    vider("hud");
    clearTimeout(modeAnnonce);
    arreterOnde();
    mode = "nettoyage";
    phrase = 0;
    consigne = "court";
    selectionActive = true;
    remplacee = false;
    dicte = false;
    etat = "repos";
    source = null;
    minute = 41;
    historique = HISTORIQUE_DEPART.slice();
    reconnu.hidden = true;
    voirReconnu.setAttribute("aria-expanded", "false");
    voirReconnu.textContent = tr("Voir le texte reconnu", "Show the recognized text");
    zoneSel.textContent = "";
    zoneDictee.textContent = "";
    hudEtat("repos");
    majPanneau();
    majReconnu();
    rendreHistorique(false);
    libelleBouton();
  };

  /* ------------------------------------------------------- Écouteurs */
  const occupe = () => etat === "fin" || etat === "miseEnForme";
  let pointeurActif = null;

  const surPointeurBas = (e) => {
    if (fixe || e.button !== 0 || occupe()) return;
    pointeurActif = e.pointerId;
    try {
      dicter.setPointerCapture(e.pointerId);
    } catch {
      /* capture impossible : pointerup suffira */
    }
    demarrer("pointeur");
  };
  const surPointeurHaut = (e) => {
    if (pointeurActif == null || e.pointerId !== pointeurActif) return;
    pointeurActif = null;
    if (source === "pointeur") relacher();
  };
  const surClic = () => {
    if (fixe) {
      etapeSuivante();
      return;
    }
    // Un clic qui ne suit pas un maintien : activation sans pointeur.
    if (performance.now() - finMaintien < 400 || pointeurActif != null) return;
    if (etat === "repos" || etat === "colle") dicteeAuto();
  };
  const surMenu = (e) => e.preventDefault();

  const estEspace = (e) => e.code === "Space" || e.key === " " || e.key === "Spacebar";
  const toucheModifEnfoncee = (e) => (mac ? e.altKey : e.ctrlKey);

  const surToucheBouton = (e) => {
    if (fixe) return; // le clic natif fait l’étape
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (!estEspace(e) && e.key !== "Enter") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || occupe()) return;
    demarrer(estEspace(e) ? "espace" : "entree");
  };
  const surToucheBoutonHaut = (e) => {
    if (fixe) return;
    if ((estEspace(e) && source === "espace") || (e.key === "Enter" && source === "entree")) {
      e.preventDefault();
      relacher();
    } else if (estEspace(e) || e.key === "Enter") {
      e.preventDefault();
    }
  };

  /* Raccourci de l’app, seulement quand le focus est dans la démo :
     l’écouteur est posé sur la démo, jamais sur la page. */
  const surToucheDemo = (e) => {
    if (!estEspace(e) || !toucheModifEnfoncee(e) || e.metaKey) return;
    e.preventDefault();
    if (e.repeat) return;
    if (fixe) {
      etapeSuivante();
      return;
    }
    if (!occupe()) demarrer("raccourci");
  };
  const surToucheDemoHaut = (e) => {
    if (source !== "raccourci" || etat !== "ecoute") return;
    const modifLache = mac ? e.key === "Alt" : e.key === "Control";
    if (estEspace(e) || modifLache) {
      e.preventDefault();
      relacher();
    }
  };
  const surSortieFocus = (e) => {
    if (e.relatedTarget && cadre.contains(e.relatedTarget)) return;
    if (source === "raccourci" || source === "espace" || source === "entree") relacher();
  };
  const surFlou = () => {
    if (source !== "auto" && source !== "clic") relacher();
  };
  const surVisibilite = () => {
    if (document.hidden) surFlou();
  };

  const surChangeMode = (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.type === "radio" && t.checked) choisirMode(t.value);
  };
  const surConsigne = (e) => {
    const b = e.target instanceof Element ? e.target.closest("[data-consigne]") : null;
    if (b) choisirConsigne(b.dataset.consigne);
  };
  const surVoirReconnu = () => {
    const ouvert = reconnu.hidden;
    reconnu.hidden = !ouvert;
    voirReconnu.setAttribute("aria-expanded", String(ouvert));
    voirReconnu.textContent = ouvert ? tr("Masquer le texte reconnu", "Hide the recognized text") : tr("Voir le texte reconnu", "Show the recognized text");
  };
  const surAutre = () => {
    if (occupe() || etat === "ecoute") return;
    phrase = phrase === 0 ? 1 : 0;
    dicte = false;
    etat = "repos";
    hudEtat("repos");
    if (mode === "consigne" && !selectionActive) zoneDictee.textContent = "";
    else rendrePose();
    majReconnu();
    libelleBouton();
  };
  const surRecommencer = () => {
    remettre();
    annoncer(tr("Démonstration remise à zéro.", "Demo reset."));
  };

  dicter.addEventListener("pointerdown", surPointeurBas);
  dicter.addEventListener("pointerup", surPointeurHaut);
  dicter.addEventListener("pointercancel", surPointeurHaut);
  dicter.addEventListener("lostpointercapture", surPointeurHaut);
  dicter.addEventListener("click", surClic);
  dicter.addEventListener("contextmenu", surMenu);
  dicter.addEventListener("keydown", surToucheBouton);
  dicter.addEventListener("keyup", surToucheBoutonHaut);
  cadre.addEventListener("keydown", surToucheDemo);
  cadre.addEventListener("keyup", surToucheDemoHaut);
  cadre.addEventListener("focusout", surSortieFocus);
  groupeModes.addEventListener("change", surChangeMode);
  choixConsignes.addEventListener("click", surConsigne);
  voirReconnu.addEventListener("click", surVoirReconnu);
  autre.addEventListener("click", surAutre);
  recommencer.addEventListener("click", surRecommencer);
  window.addEventListener("blur", surFlou);
  document.addEventListener("visibilitychange", surVisibilite);

  remettre();

  return {
    destroy() {
      for (const g of Object.keys(minuteurs)) vider(g);
      clearTimeout(modeAnnonce);
      if (intervalleOnde) clearInterval(intervalleOnde);
      dicter.removeEventListener("pointerdown", surPointeurBas);
      dicter.removeEventListener("pointerup", surPointeurHaut);
      dicter.removeEventListener("pointercancel", surPointeurHaut);
      dicter.removeEventListener("lostpointercapture", surPointeurHaut);
      dicter.removeEventListener("click", surClic);
      dicter.removeEventListener("contextmenu", surMenu);
      dicter.removeEventListener("keydown", surToucheBouton);
      dicter.removeEventListener("keyup", surToucheBoutonHaut);
      cadre.removeEventListener("keydown", surToucheDemo);
      cadre.removeEventListener("keyup", surToucheDemoHaut);
      cadre.removeEventListener("focusout", surSortieFocus);
      groupeModes.removeEventListener("change", surChangeMode);
      choixConsignes.removeEventListener("click", surConsigne);
      voirReconnu.removeEventListener("click", surVoirReconnu);
      autre.removeEventListener("click", surAutre);
      recommencer.removeEventListener("click", surRecommencer);
      window.removeEventListener("blur", surFlou);
      document.removeEventListener("visibilitychange", surVisibilite);
      cadre.remove();
    },
  };
}

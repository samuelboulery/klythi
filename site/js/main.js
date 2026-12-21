// Klythi, site web : navigation, en-tête, apparitions au défilement,
// section courante, copie des commandes et montage des démos.
// Sans JS, la page reste entière : tout est visible, la nav s’affiche à plat.

import { tr } from "./langue.js";

const racine = document.documentElement;
racine.classList.add("js");

const mqReduit = window.matchMedia("(prefers-reduced-motion: reduce)");
const avecObservateur = "IntersectionObserver" in window;

/* ------------------------------------------------------------------ macOS */
// Le raccourci du héros devient Option+Espace sur Mac.
function surMac() {
  const plateforme =
    navigator.userAgentData?.platform || navigator.platform || "";
  return /mac/i.test(plateforme);
}
if (surMac()) {
  document.querySelectorAll("[data-touche-mod]").forEach((touche) => {
    touche.textContent = "Option";
  });
}

/* ----------------------------------------------- Bouton de téléchargement */
// Sans JS, Mac et Windows x64 sont tous deux pleins. Quand le système est
// reconnu, seul le sien le reste : l’autre passe en bouton doux. Sur un
// téléphone ou une tablette, les deux passent en doux : Klythi s’installe
// sur un ordinateur.
const agent = navigator.userAgent || "";
function surMobile() {
  if (navigator.userAgentData?.mobile) return true;
  if (/Android|iPhone|iPad|iPod/i.test(agent)) return true;
  // Un iPad se présente comme un Mac, mais tactile.
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}
function systemeDuVisiteur() {
  if (surMobile()) return "mobile";
  const plateforme =
    navigator.userAgentData?.platform || navigator.platform || "";
  if (/mac/i.test(plateforme)) return "mac";
  if (/win/i.test(plateforme)) return "windows";
  return null;
}

function mettreEnAvant(systeme) {
  document.querySelectorAll("[data-telecharger]").forEach((bouton) => {
    const sien = bouton.dataset.telecharger === systeme;
    bouton.classList.toggle("bouton--plein", sien);
    bouton.classList.toggle("bouton--doux", !sien);
  });
}

// Le .dmg ne contient que la version pour puce Apple.
function signalerMacIntel() {
  const bouton = document.querySelector("[data-telecharger='mac']");
  if (!bouton || bouton.parentElement.querySelector("[data-mac-intel]")) return;
  bouton.classList.replace("bouton--plein", "bouton--doux");
  const mention = document.createElement("p");
  mention.className = "plateforme__variante";
  mention.dataset.macIntel = "";
  mention.textContent = tr("Mac à puce Apple seulement, pas de version pour les Mac Intel.", "Apple silicon Macs only, there is no version for Intel Macs.");
  bouton.after(mention);
}

// Remplace le libellé d’un lien, sans toucher à son icône ni à son poids :
// le premier texte non vide qu’il contient.
function changerLibelle(element, texte) {
  const parcours = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let noeud = parcours.nextNode(); noeud; noeud = parcours.nextNode()) {
    if (noeud.textContent.trim()) {
      noeud.textContent = texte;
      return;
    }
  }
}

// Le bouton plein mène à la version ARM64, le lien de dessous à la x64.
function proposerArm() {
  const bouton = document.querySelector("[data-telecharger='windows']");
  const variante = bouton?.parentElement.querySelector(".plateforme__variante");
  const lien = variante?.querySelector("a");
  if (!bouton || !lien || "arm" in bouton.dataset) return;
  bouton.dataset.arm = "";
  const x64 = bouton.getAttribute("href");
  bouton.setAttribute("href", lien.getAttribute("href"));
  lien.setAttribute("href", x64);
  const poids = bouton.querySelector("[data-poids]");
  const poidsArm = lien.querySelector("[data-poids]");
  if (poids && poidsArm) {
    [poids.textContent, poidsArm.textContent] = [poidsArm.textContent, poids.textContent];
  }
  changerLibelle(bouton, tr("Télécharger pour PC ARM ", "Download for ARM PC "));
  changerLibelle(lien, tr("version x64 ", "x64 version "));
  changerLibelle(variante, tr("PC Intel ou AMD : ", "Intel or AMD PC: "));
}

// Sur téléphone : une ligne pour dire où installer, et de quoi s’envoyer le lien.
function signalerMobile() {
  const cartes = document.querySelector(".telecharger .plateformes");
  if (!cartes || document.querySelector("[data-sur-mobile]")) return;
  const ligne = document.createElement("p");
  ligne.className = "note";
  ligne.dataset.surMobile = "";
  ligne.textContent = tr("Klythi s’installe sur un Mac ou un PC Windows.", "Klythi installs on a Mac or a Windows PC.");
  if (navigator.share) {
    const partage = document.createElement("button");
    partage.type = "button";
    partage.className = "bouton bouton--doux bouton--compact";
    partage.textContent = tr("M’envoyer le lien", "Send myself the link");
    partage.addEventListener("click", () => {
      navigator
        .share({ title: "Klythi", text: ligne.firstChild.textContent, url: tr("https://klythi.app/#telecharger", "https://klythi.app/en/#telecharger") })
        .catch(() => {});
    });
    ligne.append(" ", partage);
  }
  cartes.before(ligne);
}

const systeme = systemeDuVisiteur();
if (systeme) mettreEnAvant(systeme);
if (systeme === "mobile") signalerMobile();
// Le lien ms-windows-store:// n’ouvre rien hors de Windows.
if (systeme !== "windows") {
  document.querySelectorAll("[data-store-link]").forEach((el) => {
    el.hidden = true;
  });
}
if (systeme === "windows" && /ARM64|aarch64/i.test(agent)) proposerArm();
// Chrome et Edge disent l’architecture du processeur, sur demande.
if ((systeme === "mac" || systeme === "windows") && navigator.userAgentData?.getHighEntropyValues) {
  navigator.userAgentData
    .getHighEntropyValues(["architecture"])
    .then(({ architecture }) => {
      if (systeme === "mac" && architecture === "x86") signalerMacIntel();
      if (systeme === "windows" && architecture === "arm") proposerArm();
    })
    .catch(() => {});
}

/* -------------------------------------------------------- Onglet caché */
document.addEventListener("visibilitychange", () => {
  racine.classList.toggle("onglet-cache", document.hidden);
});

/* ------------------------------------------------------------ Nav mobile */
function initialiserNav() {
  const bouton = document.querySelector(".nav__bouton");
  const panneau = document.getElementById("nav-panneau");
  const nav = document.querySelector(".nav");
  if (!bouton || !panneau || !nav) return;

  bouton.hidden = false;
  const estOuvert = () => bouton.getAttribute("aria-expanded") === "true";

  function basculer(ouvrir, rendreFocus = false) {
    bouton.setAttribute("aria-expanded", String(ouvrir));
    bouton.setAttribute("aria-label", ouvrir ? tr("Fermer le menu", "Close the menu") : tr("Ouvrir le menu", "Open the menu"));
    panneau.classList.toggle("est-ouvert", ouvrir);
    if (!ouvrir && rendreFocus) bouton.focus();
  }

  bouton.addEventListener("click", () => basculer(!estOuvert()));
  panneau.addEventListener("click", (evenement) => {
    if (evenement.target.closest("a")) basculer(false);
  });
  document.addEventListener("keydown", (evenement) => {
    if (evenement.key === "Escape" && estOuvert()) basculer(false, true);
  });
  document.addEventListener("click", (evenement) => {
    if (estOuvert() && !nav.contains(evenement.target)) basculer(false);
  });
  // Le focus quitte le menu (Tab après le dernier lien) : on le referme.
  nav.addEventListener("focusout", (evenement) => {
    if (estOuvert() && evenement.relatedTarget && !nav.contains(evenement.relatedTarget)) {
      basculer(false);
    }
  });
  window.matchMedia("(min-width: 860px)").addEventListener("change", () => basculer(false));
}

/* -------------------------------------------------- En-tête compacté */
function initialiserEntete() {
  const entete = document.getElementById("entete");
  if (!entete) return;
  let enAttente = false;
  const mettreAJour = () => {
    entete.classList.toggle("est-defile", window.scrollY > 8);
    enAttente = false;
  };
  window.addEventListener(
    "scroll",
    () => {
      if (!enAttente) {
        enAttente = true;
        window.requestAnimationFrame(mettreAJour);
      }
    },
    { passive: true },
  );
  mettreAJour();

  // Le navigateur ne fait pas défiler un élément déjà à l’écran, même s’il
  // est sous l’en-tête collant : on le dégage pour que le focus reste visible.
  document.addEventListener("focusin", (evenement) => {
    const cible = evenement.target;
    if (!(cible instanceof Element) || entete.contains(cible)) return;
    const bas = entete.getBoundingClientRect().bottom;
    const haut = cible.getBoundingClientRect().top - 8;
    if (haut < bas && cible.getBoundingClientRect().bottom > 0) {
      window.scrollBy({ top: haut - bas, behavior: "auto" });
    }
  });
}

/* --------------------------------------------- Apparitions au défilement */
function initialiserApparitions() {
  const elements = document.querySelectorAll(".apparait");
  if (!avecObservateur) {
    elements.forEach((element) => element.classList.add("est-visible"));
    return;
  }
  const observateur = new IntersectionObserver(
    (entrees) => {
      for (const entree of entrees) {
        if (entree.isIntersecting) {
          entree.target.classList.add("est-visible");
          observateur.unobserve(entree.target);
        }
      }
    },
    // Seuil à 0 : un bloc plus haut que l’écran (zoom à 400 %) doit apparaître
    // dès qu’il entre, sinon il reste invisible.
    { rootMargin: "0px 0px -12% 0px", threshold: 0 },
  );
  elements.forEach((element) => observateur.observe(element));
}

/* ---------------------------------------------- Section courante (nav) */
function initialiserSectionCourante() {
  if (!avecObservateur) return;
  const liens = new Map();
  document.querySelectorAll(".nav__lien[href^='#']").forEach((lien) => {
    liens.set(lien.getAttribute("href").slice(1), lien);
  });
  const sections = document.querySelectorAll("main section[id]");
  const visibles = new Set();

  const appliquer = () => {
    // La dernière section, dans l’ordre du document, qui touche la bande.
    let courante = null;
    sections.forEach((section) => {
      if (visibles.has(section.id)) courante = section.id;
    });
    liens.forEach((lien, id) => {
      if (id === courante) lien.setAttribute("aria-current", "true");
      else lien.removeAttribute("aria-current");
    });
  };

  const observateur = new IntersectionObserver(
    (entrees) => {
      for (const entree of entrees) {
        if (entree.isIntersecting) visibles.add(entree.target.id);
        else visibles.delete(entree.target.id);
      }
      appliquer();
    },
    { rootMargin: "-40% 0px -55% 0px" },
  );
  sections.forEach((section) => observateur.observe(section));
}

/* ------------------------------------------------ Schéma : en vue ou non */
function initialiserSchema() {
  const schema = document.querySelector(".schema");
  if (!schema) return;
  if (!avecObservateur) {
    schema.classList.add("en-vue");
    return;
  }
  new IntersectionObserver((entrees) => {
    for (const entree of entrees) {
      schema.classList.toggle("en-vue", entree.isIntersecting);
    }
  }).observe(schema);
}

/* -------------------------------------------------- Copier les commandes */
function initialiserCopie() {
  if (!navigator.clipboard?.writeText) return;
  const annonce = document.getElementById("annonce-copie");
  document.querySelectorAll("[data-copier]").forEach((bouton) => {
    const cible = document.getElementById(bouton.dataset.copier);
    if (!cible) return;
    const libelle = bouton.textContent;
    let minuteur = 0;
    bouton.hidden = false;
    bouton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(cible.textContent.trim());
        bouton.textContent = tr("Commandes copiées", "Commands copied");
        if (annonce) {
          annonce.textContent = "";
          window.setTimeout(() => {
            annonce.textContent = tr("Commandes copiées", "Commands copied");
          }, 50);
        }
        window.clearTimeout(minuteur);
        minuteur = window.setTimeout(() => {
          bouton.textContent = libelle;
        }, 2400);
      } catch (erreur) {
        console.warn("Copie impossible.", erreur);
      }
    });
  });
}

/* ------------------------------------------------------------ Démos
   Contrat : js/demos/<nom>.js exporte mount(root, { reducedMotion })
   et renvoie { destroy() }. Monté quand le conteneur approche ; démonté
   puis remonté quand prefers-reduced-motion change. */
const demosMontees = new Map(); // root -> { module, instance }
const demosEnCours = new WeakMap(); // root -> promesse du montage

function signalerEchec(root, nom, erreur) {
  console.warn(`Démo « ${nom} » indisponible : le contenu de repli reste affiché.`, erreur);
  root.replaceChildren();
  root.closest(".demo-cadre")?.classList.add("est-en-echec");
}

function lancer(root, module) {
  const nom = root.dataset.demo;
  try {
    if (typeof module.mount !== "function") throw new Error("mount() absent");
    const instance = module.mount(root, { reducedMotion: mqReduit.matches });
    demosMontees.set(root, { module, instance });
    const cadre = root.closest(".demo-cadre");
    cadre?.classList.remove("est-en-echec");
    cadre?.classList.add("est-montee");
  } catch (erreur) {
    demosMontees.delete(root);
    signalerEchec(root, nom, erreur);
  }
}

/* La feuille d’une démo arrive avec elle, pas dans le <head> : seule celle
   du héros bloque le premier rendu (audit L20). Déjà là, elle n’est pas
   rechargée. */
function chargerFeuille(nom) {
  const href = new URL(`../css/demos/${nom}.css`, import.meta.url).href;
  const presente = [...document.querySelectorAll("link[rel=stylesheet]")].find((l) => l.href === href);
  if (presente) return Promise.resolve();
  return new Promise((fini, echec) => {
    const lien = document.createElement("link");
    lien.rel = "stylesheet";
    lien.href = href;
    lien.addEventListener("load", () => fini());
    lien.addEventListener("error", () => echec(new Error(`feuille ${nom}.css absente`)));
    document.head.append(lien);
  });
}

function monter(root) {
  if (demosMontees.has(root)) return Promise.resolve();
  if (demosEnCours.has(root)) return demosEnCours.get(root);
  const nom = root.dataset.demo;
  if (!/^[a-z0-9-]+$/.test(nom || "")) return Promise.resolve();
  const promesse = Promise.all([import(`./demos/${nom}.js`), chargerFeuille(nom)])
    .then(([module]) => lancer(root, module))
    .catch((erreur) => signalerEchec(root, nom, erreur))
    .finally(() => demosEnCours.delete(root));
  demosEnCours.set(root, promesse);
  return promesse;
}

function remonterTout() {
  for (const [root, { module, instance }] of [...demosMontees]) {
    try {
      instance?.destroy?.();
    } catch (erreur) {
      console.warn(`Démo « ${root.dataset.demo} » : destroy() a échoué.`, erreur);
    }
    demosMontees.delete(root);
    root.replaceChildren();
    lancer(root, module);
  }
}

function initialiserDemos() {
  const conteneurs = document.querySelectorAll(".demo[data-demo]");
  if (!avecObservateur) {
    conteneurs.forEach((root) => monter(root));
  } else {
    const observateur = new IntersectionObserver(
      (entrees) => {
        for (const entree of entrees) {
          if (entree.isIntersecting) {
            observateur.unobserve(entree.target);
            monter(entree.target);
          }
        }
      },
      { rootMargin: "200px 0px" },
    );
    conteneurs.forEach((root) => observateur.observe(root));
  }
  // Au clavier, le focus saute d’un élément à l’autre sans faire défiler
  // devant les démos : à la première tabulation, on les monte toutes pour
  // qu’aucune ne soit sautée.
  const toutMonter = (evenement) => {
    if (evenement.key !== "Tab") return;
    document.removeEventListener("keydown", toutMonter);
    conteneurs.forEach((root) => monter(root));
  };
  document.addEventListener("keydown", toutMonter);
  mqReduit.addEventListener("change", remonterTout);
}

/* ------------------------------------------------------ Liens internes
   Une démo se monte quand on l’approche, et elle est plus haute que sa
   place réservée. Pendant le défilement vers une ancre, celles qu’on
   traverse grandissent et la cible s’éloigne. On monte donc d’abord les
   démos placées avant la cible, puis on y va. */
const attenteMax = 1500;

function demosAvant(cible) {
  return [...document.querySelectorAll(".demo[data-demo]")].filter(
    (root) =>
      !demosMontees.has(root) &&
      root.compareDocumentPosition(cible) & Node.DOCUMENT_POSITION_FOLLOWING &&
      !root.contains(cible),
  );
}

async function monterAvant(cible) {
  const demos = demosAvant(cible);
  if (!demos.length) return false;
  await Promise.race([
    Promise.all(demos.map((root) => monter(root))),
    new Promise((fini) => window.setTimeout(fini, attenteMax)),
  ]);
  // Deux images : la mise en page des démos montées est faite.
  await new Promise((fini) => window.requestAnimationFrame(() => window.requestAnimationFrame(fini)));
  return true;
}

function cibleDe(hash) {
  // Une ancre mal encodée (/#%E0) ne vise rien et n’arrête pas la page.
  let id;
  try {
    id = decodeURIComponent((hash || "").slice(1));
  } catch {
    return null;
  }
  return id ? document.getElementById(id) : null;
}

function initialiserLiensInternes() {
  document.addEventListener("click", (evenement) => {
    if (evenement.defaultPrevented || evenement.button !== 0) return;
    if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.altKey) return;
    const lien = evenement.target instanceof Element ? evenement.target.closest("a[href^='#']") : null;
    const cible = lien ? cibleDe(lien.hash) : null;
    if (!cible || !demosAvant(cible).length) return;
    evenement.preventDefault();
    monterAvant(cible).then(() => {
      if (location.hash === lien.hash) {
        cible.scrollIntoView({ behavior: mqReduit.matches ? "auto" : "smooth" });
      } else {
        location.hash = lien.hash;
      }
    });
  });

  // Arrivée sur klythi.app/#telecharger : le navigateur a sauté à l’ancre
  // avant que les démos du dessus soient montées. On recale une fois.
  const navigation = performance.getEntriesByType?.("navigation")[0];
  const cible = cibleDe(location.hash);
  if (cible && (!navigation || navigation.type === "navigate")) {
    let touche = false;
    const arreter = () => {
      touche = true;
    };
    for (const type of ["wheel", "touchstart", "keydown"]) {
      window.addEventListener(type, arreter, { once: true, passive: true });
    }
    monterAvant(cible).then((monte) => {
      if (monte && !touche) cible.scrollIntoView({ behavior: "auto" });
    });
  }
}

/* Demande d’accès à la bêta Windows : envoi sans recharger la page. Sans
   JS, le formulaire part quand même et le serveur renvoie vers un message. */
function initialiserBeta() {
  const form = document.querySelector(".beta__formulaire");
  if (!form || !window.fetch) return;
  const email = form.querySelector("#beta-email");
  const erreur = form.querySelector("#beta-email-erreur");
  const etat = form.querySelector("#beta-etat");
  const bouton = form.querySelector("button[type=submit]");
  // La même règle que le serveur (EMAIL dans _worker.js), qui met l’adresse
  // en minuscules : ce qu’il refuserait l’est ici, avec la raison.
  const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})*\.[a-z]{2,40}$/;
  const valide = (v) => EMAIL.test(v.toLowerCase());
  const messageFormat = erreur.textContent;
  const raison = (v) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)
      ? tr("Cette adresse contient un accent ou un caractère que la bêta n’accepte pas. Vérifiez celle de votre compte Microsoft.", "This address has an accent or a character the beta doesn’t accept. Check the one on your Microsoft account.")
      : messageFormat;
  // Une fois affiché, le message d’erreur garde sa place jusqu’à l’envoi :
  // s’il disparaissait au blur, le bouton remonterait sous le curseur et le
  // clic sur « Demander l’accès » tomberait à côté.
  // Le message d’erreur ne décrit le champ que pendant l’erreur : une
  // référence directe est lue même quand il est masqué.
  const marquer = (ok) => {
    email.setAttribute("aria-invalid", ok ? "false" : "true");
    email.setAttribute("aria-describedby", ok ? "beta-email-aide" : "beta-email-aide beta-email-erreur");
    if (!ok) {
      erreur.textContent = raison(email.value.trim());
      erreur.hidden = false;
      erreur.classList.remove("est-efface");
    } else if (!erreur.hidden) {
      erreur.classList.add("est-efface");
    }
  };
  email.addEventListener("blur", () => {
    if (email.value.trim()) marquer(valide(email.value.trim()));
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    // aria-disabled plutôt que disabled : un bouton désactivé perd le focus,
    // qui retomberait sur <body> après un échec (audit L15).
    if (bouton.getAttribute("aria-disabled") === "true") return;
    const adresse = email.value.trim();
    if (!valide(adresse)) {
      marquer(false);
      email.focus();
      return;
    }
    marquer(true);
    bouton.setAttribute("aria-disabled", "true");
    etat.textContent = tr("Envoi…", "Sending…");
    try {
      const rep = await fetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new URLSearchParams(new FormData(form)),
      });
      if (!rep.ok) throw new Error(String(rep.status), { cause: rep.status });
      form.classList.add("est-envoye");
      erreur.hidden = true;
      etat.textContent = form.querySelector("#beta-merci").textContent;
      etat.setAttribute("tabindex", "-1");
      etat.focus();
    } catch (err) {
      console.warn("Demande d’accès non envoyée.", err);
      // L’adresse a passé la même règle que le serveur : un refus ici est une
      // panne, ou trop de demandes depuis la même connexion.
      etat.textContent =
        err?.cause === 429
          ? tr("Trop de demandes depuis cette connexion. Réessayez dans dix minutes.", "Too many requests from this connection. Try again in ten minutes.")
          : form.querySelector("#beta-erreur").textContent;
      bouton.removeAttribute("aria-disabled");
    }
  });
}

initialiserNav();
initialiserEntete();
initialiserApparitions();
initialiserSectionCourante();
initialiserSchema();
initialiserCopie();
initialiserDemos();
initialiserLiensInternes();
initialiserBeta();

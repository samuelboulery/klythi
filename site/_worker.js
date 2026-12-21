// Cloudflare Pages, mode avancé : ce fichier n’est pas servi comme ressource.
// Il écrit dans la page la version de la dernière release GitHub, côté
// serveur, pour que klythi.app la montre sans retouche ni requête du
// navigateur vers un autre domaine (la CSP reste à 'self').
//
// Les éléments [data-version="court"] et [data-version="long"] reçoivent le
// texte ; sans réponse de GitHub, ils gardent leur texte de repli.
//
// Il reçoit aussi les demandes d’accès à la bêta Windows du Store
// (POST /api/acces-beta) et les écrit dans Neon par son API HTTP.
// Variables de l’environnement Cloudflare Pages (jamais dans le dépôt) :
//   DATABASE_URL  chaîne de connexion Neon (projet klythi-tests)
//   ADMIN_KEY     mot de passe de GET /api/acces-beta, la liste des adresses
//                 (authentification HTTP Basic : le navigateur le demande,
//                 nom d’utilisateur indifférent ; jamais dans l’URL)
//   STORE_URL     lien de la fiche Store ; vide, les boutons Store restent cachés
//   VISITES       liaison Analytics Engine (jeu de données klythi_visites) :
//                 les pages vues et les téléchargements, comptés ici côté
//                 serveur, sans cookie ni script ; absente, rien n'est compté
//   CF_ACCOUNT_ID et CF_API_TOKEN (droit Account Analytics Read) : GET
//                 /api/stats les lit pour montrer les chiffres à Sam
// Les limites par adresse IP ci-dessous valent par instance du worker : une
// règle « Rate limiting » de Cloudflare sur /api/acces-beta (tableau de bord,
// Security > WAF) les rend globales.

const DEPOT = "samuelboulery/klythi";
const JEU_VISITES = "klythi_visites";
const CACHE_SECONDES = 600;
// GitHub lent ou en panne (audit SW9) : la page n’attend pas plus de deux
// secondes, et l’échec est gardé quelques minutes pour ne pas refaire
// l’appel à chaque page vue pendant une limite de débit.
const GITHUB_DELAI_MS = 2000;
const ECHEC_SECONDES = 300;

const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

/* v1.0.0-beta.15 → « 1.0.0 bêta 15 » ; v1.0.0-test.9 → « 1.0.0 test 9 ». */
export function libelleVersion(tag) {
  const m = /^v?(\d+\.\d+\.\d+)(?:-([a-z]+)\.?(\d+)?)?$/i.exec(tag || "");
  if (!m) return null;
  const [, base, canal, numero] = m;
  if (!canal) return base;
  const nom = canal.toLowerCase() === "beta" ? "bêta" : canal.toLowerCase();
  return numero ? `${base} ${nom} ${numero}` : `${base} ${nom}`;
}

/* « 1.0.0 bêta 15 » s’écrit “1.0.0 beta 15” sur la page anglaise. */
const versionEn = (version) => version.replace("bêta", "beta");

/* “December 21, 2026”, au jour de Paris comme dateFr. */
export function dateEn(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric",
  }).format(d);
}

export function dateFr(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  // Date de Paris : la publication du soir ne bascule pas au lendemain UTC.
  const p = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", day: "numeric", month: "numeric", year: "numeric",
  }).formatToParts(d);
  const v = (t) => Number(p.find((x) => x.type === t)?.value);
  const jour = v("day");
  return `${jour === 1 ? "1er" : jour} ${MOIS[v("month") - 1]} ${v("year")}`;
}

async function derniereVersion(ctx) {
  const url = `https://api.github.com/repos/${DEPOT}/releases/latest`;
  const cache = caches.default;
  const cle = new Request(url);
  let rep = await cache.match(cle);
  if (!rep) {
    try {
      rep = await fetch(url, {
        headers: { "User-Agent": "klythi.app", Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(GITHUB_DELAI_MS),
      });
    } catch {
      rep = null;
    }
    if (rep && rep.ok) {
      rep = new Response(rep.body, rep);
      rep.headers.set("Cache-Control", `public, max-age=${CACHE_SECONDES}`);
    } else {
      // Une réponse vide, gardée moins longtemps : le texte de repli reste.
      rep = new Response("{}", {
        headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ECHEC_SECONDES}` },
      });
    }
    ctx.waitUntil(cache.put(cle, rep.clone()));
  }
  const data = await rep.json();
  const version = libelleVersion(data.tag_name);
  if (!version) return null;
  return { version, date: dateFr(data.published_at), dateEn: dateEn(data.published_at), jour: String(data.published_at || "").slice(0, 10) };
}

/* Une note des nouveautés (audit L9) ne paraît qu’avec la release qui la
   contient : datée après la dernière release publiée, elle attend. */
export function notePubliee(dateNote, jourRelease) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jourRelease || "")) return true;
  return !dateNote || dateNote <= jourRelease;
}

/* ------------------------------------------------ Demandes d’accès bêta */
// Une adresse ordinaire : pas de ; , < > ni de caractère de contrôle, qui
// casseraient la liste à coller dans Partner Center.
const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})*\.[a-z]{2,40}$/;
// Un formulaire de deux champs tient en bien moins.
const CORPS_MAX = 4096;
// Par adresse IP et par instance du worker : une limite grossière, que la
// règle de limitation de débit de Cloudflare complète (BUILD.md).
const FENETRE_MS = 10 * 60 * 1000;
const DEMANDES_MAX = 5;
const ESSAIS_ADMIN_MAX = 5;
const compteurs = new Map();

/* Le compteur de `ip` dans `espace`, remis à zéro après la fenêtre. */
function compteur(espace, ip) {
  const cle = `${espace}:${ip}`;
  const maintenant = Date.now();
  let c = compteurs.get(cle);
  if (!c || maintenant - c.debut > FENETRE_MS) {
    if (compteurs.size > 10000) compteurs.clear();
    c = { debut: maintenant, n: 0 };
    compteurs.set(cle, c);
  }
  return c;
}

/* Compte un passage ; vrai tant que `ip` n’a pas dépassé `max`. */
function sousLaLimite(espace, ip, max) {
  const c = compteur(espace, ip);
  c.n += 1;
  return c.n <= max;
}

function ipDe(request) {
  return request.headers.get("CF-Connecting-IP") || "inconnue";
}

/* Comparaison en temps constant : les deux empreintes ont la même taille. */
async function egalSecret(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(ha, hb);
}

/* Une requête SQL par l’API HTTP de Neon, celle du pilote serverless :
   https://api.<région>/sql, la chaîne de connexion en en-tête. */
async function sql(env, query, params = []) {
  const url = new URL(env.DATABASE_URL);
  const hote = url.hostname.replace(/^[^.]+\./, "api.");
  const rep = await fetch(`https://${hote}/sql`, {
    method: "POST",
    headers: { "Neon-Connection-String": env.DATABASE_URL, "Content-Type": "application/json" },
    body: JSON.stringify({ query, params }),
  });
  if (!rep.ok) throw new Error(`neon ${rep.status}`);
  return (await rep.json()).rows || [];
}

function reponseDemande(request, ok, statut = 400, accueil = "/") {
  const veutJson = (request.headers.get("Accept") || "").includes("application/json");
  if (veutJson) {
    return new Response(JSON.stringify({ ok }), {
      status: ok ? 200 : statut,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  // Sans JS : retour à la page, au message qui convient.
  const cible = new URL(`${accueil}${ok ? "#beta-merci" : "#beta-erreur"}`, request.url);
  return Response.redirect(cible.toString(), 303);
}

/* Le corps en texte, ou null au-delà de `max` octets. Lu en flux et coupé
   au premier octet de trop (audit SW10) : un corps envoyé sans
   Content-Length n'est pas gardé en entier en mémoire. */
export async function corpsBorne(request, max) {
  const annonce = Number(request.headers.get("Content-Length") || "0");
  if (annonce > max) return null;
  if (!request.body) return "";
  const lecteur = request.body.getReader();
  const morceaux = [];
  let taille = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    taille += value.byteLength;
    if (taille > max) {
      await lecteur.cancel().catch(() => {});
      return null;
    }
    morceaux.push(value);
  }
  const tout = new Uint8Array(taille);
  let i = 0;
  for (const m of morceaux) {
    tout.set(m, i);
    i += m.byteLength;
  }
  return new TextDecoder().decode(tout);
}

/* Le corps, refusé au-delà de CORPS_MAX octets, lu en champs de formulaire
   (ce que la page envoie, avec ou sans JS). */
async function champsDe(request) {
  const texte = await corpsBorne(request, CORPS_MAX);
  if (texte === null) return null;
  return Object.fromEntries(new URLSearchParams(texte));
}

async function demandeBeta(request, env) {
  if (!sousLaLimite("demande", ipDe(request), DEMANDES_MAX)) {
    return reponseDemande(request, false, 429);
  }
  let champs;
  try {
    champs = await champsDe(request);
  } catch {
    champs = null;
  }
  if (!champs) return reponseDemande(request, false);
  // La page anglaise envoie langue=en : sans JS, on revient à elle.
  const accueil = champs.langue === "en" ? "/en/" : "/";
  if (champs.site) return reponseDemande(request, true, 200, accueil); // champ piège
  const email = String(champs.email || "").trim().toLowerCase().slice(0, 200);
  const prenom =
    String(champs.prenom || "")
      .replace(/[\p{Cc}\p{Cf}]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || null;
  if (!EMAIL.test(email) || !env.DATABASE_URL) return reponseDemande(request, false, 400, accueil);
  try {
    await sql(
      env,
      "insert into demandes_beta (email, prenom) values ($1, $2) on conflict ((lower(email))) do nothing",
      [email, prenom],
    );
  } catch (e) {
    console.error("demande bêta", e && e.message);
    return reponseDemande(request, false, 400, accueil);
  }
  return reponseDemande(request, true, 200, accueil);
}

/* Le mot de passe d’une en-tête Authorization: Basic, ou "". */
function motDePasseBasic(request) {
  const entete = request.headers.get("Authorization") || "";
  const m = /^Basic\s+([A-Za-z0-9+/=]+)$/.exec(entete);
  if (!m) return "";
  try {
    const decode = atob(m[1]);
    const i = decode.indexOf(":");
    return i < 0 ? "" : decode.slice(i + 1);
  } catch {
    return "";
  }
}

function demanderIdentification() {
  return new Response("Identification requise", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="klythi-admin", charset="UTF-8"',
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

/* Null si la clé admin est donnée, sinon la réponse à renvoyer.
   Seuls les essais ratés comptent ; au-delà, même le bon est refusé. */
async function refusAdmin(request, env) {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 16) {
    return new Response("Interdit", { status: 403 });
  }
  const echecs = compteur("admin", ipDe(request));
  if (echecs.n >= ESSAIS_ADMIN_MAX) {
    return new Response("Trop d’essais, réessayez dans dix minutes", { status: 429 });
  }
  const essai = motDePasseBasic(request);
  if (!essai) return demanderIdentification();
  if (!(await egalSecret(essai, env.ADMIN_KEY))) {
    echecs.n += 1;
    return demanderIdentification();
  }
  return null;
}

/* Pour Sam : les adresses en attente, une par ligne, à coller dans le
   groupe de la bêta privée dans Partner Center. */
async function listeBeta(request, env) {
  const refus = await refusAdmin(request, env);
  if (refus) return refus;
  const rows = await sql(
    env,
    "select email, prenom, statut, to_char(cree at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') as cree from demandes_beta order by cree",
  );
  const attente = rows.filter((r) => r.statut === "nouveau").map((r) => r.email);
  const corps = [
    `En attente (${attente.length}), à coller dans Partner Center :`,
    attente.join("; "),
    "",
    "Toutes les demandes :",
    ...rows.map((r) => `${r.cree}  ${r.statut.padEnd(7)}  ${r.email}${r.prenom ? `  (${r.prenom})` : ""}`),
  ].join("\n");
  return new Response(corps, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

/* ------------------------------------------------ Mesure d'audience */
// Compté ici, côté serveur : la page ne charge aucun script de mesure, ne
// pose aucun cookie et ne parle à aucun autre domaine. Chaque page vue et
// chaque téléchargement devient un point dans Analytics Engine :
//   index1  "vue" ou "telechargement"
//   blob1   le même type
//   blob2   la page (/, /nouveautes/, ...) ou le fichier (mac, windows-x64, ...)
//   blob3   le site d'où vient le visiteur ("" s'il arrive directement)
//   blob4   une empreinte du jour : SHA-256 de l'adresse IP, du navigateur,
//           de la date et d'un secret, tronquée. Elle change chaque jour et
//           ne se recalcule pas sans le secret : elle compte les visiteurs
//           d'un jour sans les suivre d'un jour à l'autre. L'adresse IP
//           n'est jamais écrite.
//   blob5   le pays, tel que Cloudflare le déduit
// Analytics Engine garde trois mois de données.

const TELECHARGEMENTS = {
  mac: "Klythi-macOS.dmg",
  "windows-x64": "Klythi-Windows-x64.exe",
  "windows-arm64": "Klythi-Windows-ARM64.exe",
};
// Adresses devinées ou tronquées (audit LT7) : renvoyées vers la bonne.
const ALIAS_TELECHARGEMENTS = { windows: "windows-x64" };

// Robots, aperçus de liens et outils : leurs passages ne sont pas des visites.
const ROBOT =
  /bot|crawl|spider|slurp|preview|fetch|monitor|uptime|scan|curl|wget|python|httpx|okhttp|axios|go-http|java\/|node|headless|lighthouse|pingdom|facebookexternalhit|embedly|quora|whatsapp|telegram|discord|slack/i;

export function estRobot(ua) {
  return !ua || ROBOT.test(ua);
}

/* Le chemin d'une page, sans index.html ni paramètres. */
export function pageDe(pathname) {
  const p = pathname.replace(/index\.html$/, "");
  return p.length > 80 ? p.slice(0, 80) : p;
}

/* Le site d'où l'on vient, sans « www. » ; "" si l'on vient de klythi.app
   lui-même, d'un lien direct ou d'un referer illisible. */
export function sourceDe(referer, hoteSite) {
  if (!referer) return "";
  let hote;
  try {
    hote = new URL(referer).hostname.toLowerCase();
  } catch {
    return "";
  }
  const nu = (h) => h.replace(/^www\./, "");
  if (nu(hote) === nu(hoteSite.toLowerCase()) || /(^|\.)klythi\.(app|pages\.dev)$/.test(hote)) {
    return "";
  }
  return nu(hote).slice(0, 80);
}

/* AAAA-MM-JJ à Paris. */
export function jourParis(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

async function empreinteDuJour(request, env) {
  if (!env.ADMIN_KEY) return "";
  const brut = [
    env.ADMIN_KEY,
    jourParis(),
    ipDe(request),
    request.headers.get("User-Agent") || "",
  ].join("|");
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(brut));
  return [...new Uint8Array(h).slice(0, 8)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

/* Un passage à compter : ni robot, ni préchargement du navigateur. */
function aCompter(request) {
  if (request.method !== "GET") return false;
  if (estRobot(request.headers.get("User-Agent") || "")) return false;
  const but = `${request.headers.get("Sec-Purpose") || ""} ${request.headers.get("Purpose") || ""}`;
  return !/prefetch|prerender/i.test(but);
}

async function mesurer(request, env, type, objet) {
  if (!env.VISITES || !aCompter(request)) return;
  try {
    const url = new URL(request.url);
    env.VISITES.writeDataPoint({
      indexes: [type],
      blobs: [
        type,
        objet,
        sourceDe(request.headers.get("Referer") || "", url.hostname),
        await empreinteDuJour(request, env),
        String((request.cf && request.cf.country) || ""),
      ],
      doubles: [1],
    });
  } catch (e) {
    console.error("mesure", e && e.message);
  }
}

/* La page 404 du site, avec son statut (audit LT7) : Pages la sert pour
   toute adresse sans fichier, comme /telecharger seul. Sinon, un texte court. */
async function pageIntrouvable(request, env) {
  try {
    const page = await env.ASSETS.fetch(request);
    if (page.status === 404 && (page.headers.get("Content-Type") || "").includes("text/html")) return page;
  } catch {
    // Le texte court ci-dessous.
  }
  return new Response("Introuvable", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

/* /telecharger/mac → la dernière release sur GitHub, une fois compté. */
async function telecharger(request, env, cle) {
  if (Object.hasOwn(ALIAS_TELECHARGEMENTS, cle)) {
    return new Response(null, {
      status: 301,
      headers: { Location: new URL(`/telecharger/${ALIAS_TELECHARGEMENTS[cle]}`, request.url).toString() },
    });
  }
  const fichier = Object.hasOwn(TELECHARGEMENTS, cle) ? TELECHARGEMENTS[cle] : null;
  if (!fichier) return pageIntrouvable(request, env);
  await mesurer(request, env, "telechargement", cle);
  return new Response(null, {
    status: 302,
    headers: {
      Location: `https://github.com/${DEPOT}/releases/latest/download/${fichier}`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

/* ------------------------------------------------ Chiffres pour Sam */

async function requeteVisites(env, query) {
  const rep = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${env.CF_API_TOKEN}` },
      body: `${query} FORMAT JSON`,
    },
  );
  if (!rep.ok) throw new Error(`analytics ${rep.status}`);
  return (await rep.json()).data || [];
}

/* Les téléchargements comptés par GitHub, toutes releases encore en ligne,
   y compris ceux qui ne passent pas par le site. */
async function telechargementsGithub() {
  const rep = await fetch(`https://api.github.com/repos/${DEPOT}/releases?per_page=100`, {
    headers: { "User-Agent": "klythi.app", Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(5000),
  });
  if (!rep.ok) throw new Error(`github ${rep.status}`);
  const totaux = Object.fromEntries(Object.keys(TELECHARGEMENTS).map((c) => [c, 0]));
  for (const release of await rep.json()) {
    for (const a of release.assets || []) {
      for (const [cle, nom] of Object.entries(TELECHARGEMENTS)) {
        if (a.name === nom) totaux[cle] += a.download_count || 0;
      }
    }
  }
  return totaux;
}

const ech = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const nb = (v) => Number(v || 0).toLocaleString("fr-FR");
const NOMS_FICHIERS = { mac: "Mac", "windows-x64": "Windows x64", "windows-arm64": "Windows ARM64" };

function tableau(titre, entetes, lignes) {
  const corps = lignes.length
    ? lignes.map((l) => `<tr>${l.map((c, i) => `<td${i ? ' class="n"' : ""}>${ech(c)}</td>`).join("")}</tr>`).join("")
    : `<tr><td colspan="${entetes.length}" class="vide">Rien pour l'instant</td></tr>`;
  return `<h2>${ech(titre)}</h2><table><thead><tr>${entetes.map((e, i) => `<th${i ? ' class="n"' : ""}>${ech(e)}</th>`).join("")}</tr></thead><tbody>${corps}</tbody></table>`;
}

export function pageStats({ jours, telechargements, pages, sources, pays, github, erreurs }) {
  const parJour = new Map();
  for (const j of jours) parJour.set(j.jour, { vues: j.vues, visiteurs: j.visiteurs, t: {} });
  for (const t of telechargements) {
    if (!parJour.has(t.jour)) parJour.set(t.jour, { vues: 0, visiteurs: 0, t: {} });
    parJour.get(t.jour).t[t.fichier] = Number(t.n || 0);
  }
  const cles = Object.keys(TELECHARGEMENTS);
  const lignesJours = [...parJour.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([jour, v]) => [jour, nb(v.visiteurs), nb(v.vues), ...cles.map((c) => nb(v.t[c]))]);
  const somme = (f) => [...parJour.values()].reduce((s, v) => s + Number(f(v) || 0), 0);
  const resume = [
    ["Visiteurs (somme des jours)", nb(somme((v) => v.visiteurs))],
    ["Pages vues", nb(somme((v) => v.vues))],
    ...cles.map((c) => [`Téléchargements ${NOMS_FICHIERS[c]} depuis le site`, nb(somme((v) => v.t[c]))]),
  ];
  const blocs = [
    tableau("30 derniers jours", ["", "Total"], resume),
    tableau("Par jour (heure de Paris)", ["Jour", "Visiteurs", "Pages vues", ...cles.map((c) => NOMS_FICHIERS[c])], lignesJours),
    tableau("Pages", ["Page", "Visiteurs", "Vues"], pages.map((p) => [p.page, nb(p.visiteurs), nb(p.vues)])),
    tableau("D'où viennent les visiteurs", ["Site", "Visiteurs"], sources.map((s) => [s.source || "Accès direct ou inconnu", nb(s.visiteurs)])),
    tableau("Pays", ["Pays", "Visiteurs"], pays.map((p) => [p.pays || "Inconnu", nb(p.visiteurs)])),
  ];
  if (github) {
    blocs.push(
      tableau(
        "Téléchargements comptés par GitHub (depuis toujours, toutes provenances)",
        ["Fichier", "Total"],
        cles.map((c) => [NOMS_FICHIERS[c], nb(github[c])]),
      ),
    );
  }
  const alertes = erreurs.map((e) => `<p class="alerte">${ech(e)}</p>`).join("");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Klythi, audience</title><style>
body{font:15px/1.5 system-ui,sans-serif;background:#0a0c0f;color:#e8e6e1;max-width:860px;margin:0 auto;padding:32px 20px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:32px 0 8px;color:#a9a59c}p{margin:0;color:#a9a59c}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #23262b}
th{font-weight:600;color:#a9a59c}.n{text-align:right;font-variant-numeric:tabular-nums}.vide{color:#6f6b64}
.alerte{margin-top:16px;padding:10px 12px;border:1px solid #5a4a20;border-radius:6px;color:#e8d9a8}
</style></head><body><h1>Audience de klythi.app</h1><p>30 derniers jours. Robots exclus, sans cookie. Un visiteur revenu le lendemain compte deux fois.</p>${alertes}${blocs.join("")}</body></html>`;
}

async function stats(request, env) {
  const refus = await refusAdmin(request, env);
  if (refus) return refus;
  const erreurs = [];
  const donnees = { jours: [], telechargements: [], pages: [], sources: [], pays: [], github: null, erreurs };
  if (env.CF_ACCOUNT_ID && env.CF_API_TOKEN) {
    const depuis = `FROM ${JEU_VISITES} WHERE timestamp > NOW() - INTERVAL '30' DAY`;
    const jour = "formatDateTime(timestamp, '%Y-%m-%d', 'Europe/Paris')";
    try {
      [donnees.jours, donnees.telechargements, donnees.pages, donnees.sources, donnees.pays] =
        await Promise.all([
          requeteVisites(env, `SELECT ${jour} AS jour, SUM(_sample_interval) AS vues, COUNT(DISTINCT blob4) AS visiteurs ${depuis} AND blob1 = 'vue' GROUP BY jour ORDER BY jour DESC`),
          requeteVisites(env, `SELECT ${jour} AS jour, blob2 AS fichier, SUM(_sample_interval) AS n ${depuis} AND blob1 = 'telechargement' GROUP BY jour, fichier`),
          requeteVisites(env, `SELECT blob2 AS page, SUM(_sample_interval) AS vues, COUNT(DISTINCT blob4) AS visiteurs ${depuis} AND blob1 = 'vue' GROUP BY page ORDER BY vues DESC LIMIT 20`),
          requeteVisites(env, `SELECT blob3 AS source, COUNT(DISTINCT blob4) AS visiteurs ${depuis} AND blob1 = 'vue' GROUP BY source ORDER BY visiteurs DESC LIMIT 20`),
          requeteVisites(env, `SELECT blob5 AS pays, COUNT(DISTINCT blob4) AS visiteurs ${depuis} AND blob1 = 'vue' GROUP BY pays ORDER BY visiteurs DESC LIMIT 15`),
        ]);
    } catch (e) {
      erreurs.push(`Analytics Engine ne répond pas (${e && e.message}).`);
    }
  } else {
    erreurs.push("CF_ACCOUNT_ID ou CF_API_TOKEN manque dans les variables du projet Pages : les visites ne peuvent pas être lues.");
  }
  try {
    donnees.github = await telechargementsGithub();
  } catch (e) {
    erreurs.push(`GitHub ne répond pas (${e && e.message}).`);
  }
  return new Response(pageStats(donnees), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}

/* Lien Store : actif seulement si STORE_URL est une adresse du Store. */
function lienStore(env) {
  const u = String(env.STORE_URL || "").trim();
  return /^https:\/\/(apps\.microsoft\.com|www\.microsoft\.com)\//.test(u) ? u : null;
}

class Store {
  constructor(url) {
    this.url = url;
  }
  element(el) {
    if (el.tagName === "a") el.setAttribute("href", this.url);
    el.removeAttribute("hidden");
  }
}

class NoteAVenir {
  constructor(v) {
    this.v = v;
  }
  element(el) {
    if (!notePubliee(el.getAttribute("data-note"), this.v.jour)) el.remove();
  }
}

/* La version et sa date, dans la langue de la page. */
export function texteVersion(genre, v, anglais) {
  if (anglais) {
    const version = `Version ${versionEn(v.version)}`.replaceAll(" ", "\u00a0");
    if (genre === "court") return `Free and open source. ${version}`;
    if (genre === "long") return v.dateEn ? `${version}, released on ${v.dateEn}` : version;
    return null;
  }
  // « Version 1.0.0 bêta 15 » ne se coupe pas en fin de ligne.
  const version = `Version ${v.version}`.replaceAll(" ", "\u00a0");
  if (genre === "court") return `Gratuit et open source. ${version}`;
  if (genre === "long") return v.date ? `${version}, publiée le ${v.date}` : version;
  return null;
}

class Texte {
  constructor(v, anglais) {
    this.v = v;
    this.anglais = anglais;
  }
  element(el) {
    const texte = texteVersion(el.getAttribute("data-version"), this.v, this.anglais);
    if (texte) el.setInnerContent(texte);
  }
}

/* ------------------------------------------------ En-têtes de sécurité */
// Posés sur chaque réponse, pages, fichiers, redirections et API compris
// (audit S11) : la CSP en <meta> des pages ne peut pas interdire d'être
// affichée dans un cadre, et les fichiers servis tels quels n'en ont pas.
// La CSP d'en-tête ne porte que frame-ancestors : elle s'ajoute à celle de
// la page sans rien ouvrir. HSTS sans includeSubDomains ni preload : un
// sous-domaine en HTTP seul resterait joignable.
// Permissions-Policy et COOP (audit SW7) : le site n'a besoin d'aucun
// capteur, ni du micro (les démos sont simulées), ni d'une autre fenêtre.
export const ENTETES_SECURITE = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy":
    "accelerometer=(), browsing-topics=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), hid=(), magnetometer=(), microphone=(), midi=(), payment=(), serial=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};
const CSP_CADRES = "frame-ancestors 'none'";

/* Les packs de vocabulaire (catalogue.json, *.klythipack) restent lisibles
   d'ailleurs, CORS * compris ; le reste du site est réservé à klythi.app. */
export const estPartage = (pathname) => pathname.startsWith("/packs/");

/* La réponse avec les en-têtes de sécurité ; une CSP déjà posée reste. */
export function securiser(reponse, pathname = "/") {
  // Copie : les en-têtes d'une redirection ou d'un fichier sont figés.
  const sortie = new Response(reponse.body, reponse);
  for (const [nom, valeur] of Object.entries(ENTETES_SECURITE)) sortie.headers.set(nom, valeur);
  if (!sortie.headers.has("Content-Security-Policy")) {
    sortie.headers.set("Content-Security-Policy", CSP_CADRES);
  }
  if (estPartage(pathname)) {
    sortie.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
  } else {
    sortie.headers.set("Cross-Origin-Resource-Policy", "same-origin");
    sortie.headers.delete("Access-Control-Allow-Origin");
  }
  return sortie;
}

// Les hôtes du site ; les autres (klythi.pages.dev et ses prévisualisations)
// restent utilisables mais hors des moteurs de recherche (audit M4).
const HOTE = "klythi.app";
const HOTE_WWW = "www.klythi.app";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Un seul hôte pour les liens et la mesure d'audience (audit M3).
    if (url.hostname === HOTE_WWW) {
      return securiser(Response.redirect(`https://${HOTE}${url.pathname}${url.search}`, 301), url.pathname);
    }
    const sortie = securiser(await repondre(request, env, ctx), url.pathname);
    if (url.hostname !== HOTE) sortie.headers.set("X-Robots-Tag", "noindex");
    return sortie;
  },
};

// La police et les images changent rarement et gardent leur nom : une
// semaine de cache (audit M15). Scripts et styles restent revalidés, leurs
// imports n'étant pas tous versionnés.
const FICHIERS_STABLES = /\.(woff2|png|webp|jpg|jpeg|svg|ico)$/;
const CACHE_STABLE = "public, max-age=604800";

/* Le routage du site, avant les en-têtes de sécurité. */
async function repondre(request, env, ctx) {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/acces-beta") {
    if (request.method === "POST") return demandeBeta(request, env);
    if (request.method === "GET") return listeBeta(request, env);
    return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
  }
  if (pathname === "/api/stats") {
    if (request.method === "GET") return stats(request, env);
    return new Response(null, { status: 405, headers: { Allow: "GET" } });
  }
  const telechargement = /^\/telecharger\/([a-z0-9-]+)\/?$/.exec(pathname);
  if (telechargement && (request.method === "GET" || request.method === "HEAD")) {
    return telecharger(request, env, telechargement[1]);
  }
  const reponse = await env.ASSETS.fetch(request);
  const type = reponse.headers.get("Content-Type") || "";
  // Scripts et styles se répondent entre eux (un module en importe un autre) :
  // un ancien fichier gardé quatre heures à côté d’un nouveau casse les démos.
  // Revalidation à chaque chargement, l’ETag évite de tout retélécharger.
  if (/\.(js|css)$/.test(pathname)) {
    const frais = new Response(reponse.body, reponse);
    frais.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    return frais;
  }
  if (FICHIERS_STABLES.test(pathname) && (reponse.status === 200 || reponse.status === 304)) {
    const stable = new Response(reponse.body, reponse);
    stable.headers.set("Cache-Control", CACHE_STABLE);
    return stable;
  }
  if (!type.includes("text/html")) return reponse;
  if (request.method !== "GET") return pageHtml(reponse);
  if (reponse.status === 200 || reponse.status === 304) await mesurer(request, env, "vue", pageDe(pathname));
  let v;
  try {
    v = await derniereVersion(ctx);
  } catch {
    v = null;
  }
  const store = lienStore(env);
  if (!v && !store) return pageHtml(reponse);
  let reecriture = new HTMLRewriter();
  if (v) reecriture = reecriture.on("[data-version]", new Texte(v, pathname.startsWith("/en/"))).on("article[data-note]", new NoteAVenir(v));
  if (store) reecriture = reecriture.on("[data-store-link]", new Store(store));
  return pageHtml(reecriture.transform(reponse));
}

// Une page HTML change quand une release sort : pas de cache navigateur long.
// no-transform empêche Cloudflare d’y injecter son script Web Analytics
// (beacon.min.js), que la CSP bloque et que la politique ne prévoit pas.
export const CACHE_HTML = "public, max-age=0, must-revalidate, no-transform";
function pageHtml(reponse) {
  const sortie = new Response(reponse.body, reponse);
  sortie.headers.set("Cache-Control", CACHE_HTML);
  return sortie;
}

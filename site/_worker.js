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
// Les limites par adresse IP ci-dessous valent par instance du worker : une
// règle « Rate limiting » de Cloudflare sur /api/acces-beta (tableau de bord,
// Security > WAF) les rend globales.

const DEPOT = "samuelboulery/klythi";
const CACHE_SECONDES = 600;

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
    rep = await fetch(url, {
      headers: { "User-Agent": "klythi.app", Accept: "application/vnd.github+json" },
    });
    if (!rep.ok) return null;
    rep = new Response(rep.body, rep);
    rep.headers.set("Cache-Control", `public, max-age=${CACHE_SECONDES}`);
    ctx.waitUntil(cache.put(cle, rep.clone()));
  }
  const data = await rep.json();
  const version = libelleVersion(data.tag_name);
  if (!version) return null;
  return { version, date: dateFr(data.published_at) };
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

function reponseDemande(request, ok, statut = 400) {
  const veutJson = (request.headers.get("Accept") || "").includes("application/json");
  if (veutJson) {
    return new Response(JSON.stringify({ ok }), {
      status: ok ? 200 : statut,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  // Sans JS : retour à la page, au message qui convient.
  const cible = new URL(ok ? "/#beta-merci" : "/#beta-erreur", request.url);
  return Response.redirect(cible.toString(), 303);
}

/* Le corps, refusé au-delà de CORPS_MAX octets, lu en champs de formulaire
   (ce que la page envoie, avec ou sans JS). */
async function champsDe(request) {
  const annonce = Number(request.headers.get("Content-Length") || "0");
  if (annonce > CORPS_MAX) return null;
  const texte = await request.text();
  if (new TextEncoder().encode(texte).length > CORPS_MAX) return null;
  return Object.fromEntries(new URLSearchParams(texte));
}

async function demandeBeta(request, env) {
  if (!sousLaLimite("demande", ipDe(request), DEMANDES_MAX)) {
    return reponseDemande(request, false, 429);
  }
  let champs = null;
  try {
    champs = await champsDe(request);
  } catch {
    champs = null;
  }
  if (!champs) return reponseDemande(request, false);
  if (champs.site) return reponseDemande(request, true); // champ piège
  const email = String(champs.email || "").trim().toLowerCase().slice(0, 200);
  const prenom =
    String(champs.prenom || "")
      .replace(/[\p{Cc}\p{Cf}]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || null;
  if (!EMAIL.test(email) || !env.DATABASE_URL) return reponseDemande(request, false);
  try {
    await sql(
      env,
      "insert into demandes_beta (email, prenom) values ($1, $2) on conflict ((lower(email))) do nothing",
      [email, prenom],
    );
  } catch (e) {
    console.error("demande bêta", e && e.message);
    return reponseDemande(request, false);
  }
  return reponseDemande(request, true);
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
      "WWW-Authenticate": 'Basic realm="klythi-beta", charset="UTF-8"',
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

/* Pour Sam : les adresses en attente, une par ligne, à coller dans le
   groupe de la bêta privée dans Partner Center. */
async function listeBeta(request, env) {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 16) {
    return new Response("Interdit", { status: 403 });
  }
  // Seuls les essais ratés comptent ; au-delà, même le bon est refusé.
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

class Texte {
  constructor(v) {
    this.v = v;
  }
  element(el) {
    const genre = el.getAttribute("data-version");
    // « Version 1.0.0 bêta 15 » ne se coupe pas en fin de ligne.
    const version = `Version ${this.v.version}`.replaceAll(" ", "\u00a0");
    if (genre === "court") {
      el.setInnerContent(`${version}, licence MIT`);
    } else if (genre === "long") {
      const date = this.v.date ? `, publiée le ${this.v.date}` : "";
      el.setInnerContent(`${version}${date}`);
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/acces-beta") {
      if (request.method === "POST") return demandeBeta(request, env);
      if (request.method === "GET") return listeBeta(request, env);
      return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
    }
    const reponse = await env.ASSETS.fetch(request);
    const type = reponse.headers.get("Content-Type") || "";
    if (request.method !== "GET" || !type.includes("text/html")) return reponse;
    let v = null;
    try {
      v = await derniereVersion(ctx);
    } catch {
      v = null;
    }
    const store = lienStore(env);
    if (!v && !store) return reponse;
    let reecriture = new HTMLRewriter();
    if (v) reecriture = reecriture.on("[data-version]", new Texte(v));
    if (store) reecriture = reecriture.on("[data-store-link]", new Store(store));
    const page = reecriture.transform(reponse);
    // La page change quand une release sort : pas de cache navigateur long.
    const sortie = new Response(page.body, page);
    sortie.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    return sortie;
  },
};

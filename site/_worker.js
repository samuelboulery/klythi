// Cloudflare Pages, mode avancé : ce fichier n'est pas servi comme ressource.
// Il écrit dans la page la version de la dernière release GitHub, côté
// serveur, pour que klythi.app la montre sans retouche ni requête du
// navigateur vers un autre domaine (la CSP reste à 'self').
//
// Les éléments [data-version="court"] et [data-version="long"] reçoivent le
// texte ; sans réponse de GitHub, ils gardent leur texte de repli.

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

class Texte {
  constructor(v) {
    this.v = v;
  }
  element(el) {
    const genre = el.getAttribute("data-version");
    if (genre === "court") {
      el.setInnerContent(`Version ${this.v.version}, licence MIT`);
    } else if (genre === "long") {
      const date = this.v.date ? `, publiée le ${this.v.date}` : "";
      el.setInnerContent(`Version ${this.v.version}${date}`);
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    const reponse = await env.ASSETS.fetch(request);
    const type = reponse.headers.get("Content-Type") || "";
    if (request.method !== "GET" || !type.includes("text/html")) return reponse;
    let v = null;
    try {
      v = await derniereVersion(ctx);
    } catch {
      v = null;
    }
    if (!v) return reponse;
    const page = new HTMLRewriter().on("[data-version]", new Texte(v)).transform(reponse);
    // La page change quand une release sort : pas de cache navigateur long.
    const sortie = new Response(page.body, page);
    sortie.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    return sortie;
  },
};

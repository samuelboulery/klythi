// Le worker de klythi.app (site/_worker.js), hors de Cloudflare (audit Q11) :
// ses fonctions pures, et son routage avec un faux Neon et de faux fichiers.
// Rien ne part sur le réseau : fetch est remplacé à chaque test.

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { timingSafeEqual } from "node:crypto";

// Ce que Cloudflare ajoute à crypto.subtle et que Node n'a pas.
if (!crypto.subtle.timingSafeEqual) {
  crypto.subtle.timingSafeEqual = (a, b) =>
    timingSafeEqual(new Uint8Array(a), new Uint8Array(b));
}

const {
  default: worker,
  libelleVersion,
  dateFr,
  dateEn,
  texteVersion,
  estRobot,
  pageDe,
  sourceDe,
  jourParis,
  pageStats,
  notePubliee,
  ENTETES_SECURITE,
  corpsBorne,
} = await import("../site/_worker.js");

const CLE = "une-cle-admin-assez-longue";
const ENV = {
  DATABASE_URL: "postgresql://u:p@ep-test-123.eu-central-1.aws.neon.tech/db",
  ADMIN_KEY: CLE,
  ASSETS: {
    fetch: async () =>
      new Response("body{}", { headers: { "Content-Type": "text/css" } }),
  },
};

let requetes;
let reponseNeon;
beforeEach(() => {
  requetes = [];
  reponseNeon = () => Response.json({ rows: [] });
  globalThis.fetch = async (url, init) => {
    requetes.push({ url: String(url), init });
    return reponseNeon();
  };
});

// Chaque test vient d'une adresse à lui : les limites sont par adresse.
let ip = 0;
const uneIp = () => `192.0.2.${++ip}`;

const demande = (corps, { adresse = uneIp(), json = true } = {}) =>
  worker.fetch(
    new Request("https://klythi.app/api/acces-beta", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "CF-Connecting-IP": adresse,
        ...(json ? { Accept: "application/json" } : {}),
      },
      body: new URLSearchParams(corps).toString(),
    }),
    ENV,
  );

const liste = (motDePasse, adresse = uneIp(), env = ENV) =>
  worker.fetch(
    new Request("https://klythi.app/api/acces-beta", {
      headers: {
        "CF-Connecting-IP": adresse,
        ...(motDePasse === undefined
          ? {}
          : { Authorization: `Basic ${btoa(`sam:${motDePasse}`)}` }),
      },
    }),
    env,
  );

test("libelleVersion lit les tags des releases", () => {
  assert.equal(libelleVersion("v1.0.0-beta.15"), "1.0.0 bêta 15");
  assert.equal(libelleVersion("v1.0.0-test.9"), "1.0.0 test 9");
  assert.equal(libelleVersion("1.2.3"), "1.2.3");
  assert.equal(libelleVersion("nimporte"), null);
  assert.equal(libelleVersion(undefined), null);
});

test("dateFr donne le jour de Paris, « 1er » compris", () => {
  assert.equal(dateFr("2026-12-01T10:00:00Z"), "1er décembre 2026");
  // 23 h 30 UTC le 18 : déjà le 19 à Paris.
  assert.equal(dateFr("2026-12-18T23:30:00Z"), "19 décembre 2026");
  assert.equal(dateFr("pas une date"), null);
});

test("une demande valide est écrite dans Neon, adresse en minuscules", async () => {
  const rep = await demande({
    email: " Quelqu.Un@Exemple.fr ",
    prenom: "Alex",
  });
  assert.equal(rep.status, 200);
  assert.deepEqual(await rep.json(), { ok: true });
  assert.equal(requetes.length, 1);
  assert.equal(requetes[0].url, "https://api.eu-central-1.aws.neon.tech/sql");
  const corps = JSON.parse(requetes[0].init.body);
  assert.match(corps.query, /^insert into demandes_beta/);
  assert.deepEqual(corps.params, ["quelqu.un@exemple.fr", "Alex"]);
});

test("le prénom perd ses caractères de contrôle et sa longueur", async () => {
  await demande({
    email: "a@exemple.fr",
    prenom: `Al\u0000ex\u200b ${"x".repeat(100)}`,
  });
  const [, prenom] = JSON.parse(requetes[0].init.body).params;
  assert.ok(!/[\p{Cc}\p{Cf}]/u.test(prenom));
  assert.equal(prenom.length, 60);
});

test("une adresse qui casserait la liste est refusée sans écrire", async () => {
  for (const email of ["a;b@exemple.fr", "a@b", "<a@exemple.fr>", ""]) {
    const rep = await demande({ email });
    assert.equal(rep.status, 400, email);
  }
  assert.equal(requetes.length, 0);
});

test("le champ piège répond oui et n'écrit rien", async () => {
  const rep = await demande({ email: "a@exemple.fr", site: "http://spam" });
  assert.equal(rep.status, 200);
  assert.equal(requetes.length, 0);
});

test("un corps trop gros est refusé", async () => {
  const rep = await demande({
    email: "a@exemple.fr",
    prenom: "x".repeat(5000),
  });
  assert.equal(rep.status, 400);
  assert.equal(requetes.length, 0);
});

test("sans JS, la réponse renvoie à la page, au bon message", async () => {
  const ok = await demande({ email: "a@exemple.fr" }, { json: false });
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get("Location"), "https://klythi.app/#beta-merci");
  const non = await demande({ email: "nope" }, { json: false });
  assert.equal(non.headers.get("Location"), "https://klythi.app/#beta-erreur");
});

test("sans JS, la page anglaise retrouve la page anglaise", async () => {
  const ok = await demande(
    { email: "a@exemple.fr", langue: "en" },
    { json: false },
  );
  assert.equal(ok.headers.get("Location"), "https://klythi.app/en/#beta-merci");
  const non = await demande({ email: "nope", langue: "en" }, { json: false });
  assert.equal(
    non.headers.get("Location"),
    "https://klythi.app/en/#beta-erreur",
  );
});

test("la version s'écrit dans la langue de la page", () => {
  const N = "\u00a0";
  const v = {
    version: "1.0.0 bêta 20",
    date: "21 décembre 2026",
    dateEn: dateEn("2026-12-20T23:30:00Z"),
  };
  assert.equal(
    texteVersion("long", v, false),
    `Version${N}1.0.0${N}bêta${N}20, publiée le 21 décembre 2026`,
  );
  assert.equal(
    texteVersion("long", v, true),
    `Version${N}1.0.0${N}beta${N}20, released on December 21, 2026`,
  );
  assert.equal(
    texteVersion("court", v, true),
    `Free and open source. Version${N}1.0.0${N}beta${N}20`,
  );
  assert.equal(texteVersion("autre", v, true), null);
});

// Les deux accueils se traduisent à la main : mêmes balises, mêmes ancres,
// mêmes attributs de comportement, sinon une retouche a oublié une page.
test("les accueils français et anglais ont la même structure", () => {
  const squelette = (fichier) => {
    const html = fs
      .readFileSync(new URL(`../site/${fichier}`, import.meta.url), "utf8")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<span lang="en">fork<\/span>/, "fork")
      .replace(/\s*<input type="hidden" name="langue" value="en">/, "");
    const corps = html.slice(html.indexOf("<body"));
    return [...corps.matchAll(/<([a-z][a-z0-9]*)([^>]*)>/g)].map(
      ([, balise, attributs]) =>
        [
          balise,
          ...[
            ...attributs.matchAll(/\s(id|class|name|data-[a-z-]+)="([^"]*)"/g),
          ].map(([, nom, valeur]) => `${nom}=${valeur}`),
        ].join(" "),
    );
  };
  assert.deepEqual(squelette("en/index.html"), squelette("index.html"));
});

test("Neon en panne : la demande échoue proprement", async () => {
  reponseNeon = () => new Response("boom", { status: 500 });
  const origine = console.error;
  console.error = () => {};
  try {
    const rep = await demande({ email: "a@exemple.fr" });
    assert.equal(rep.status, 400);
  } finally {
    console.error = origine;
  }
});

test("au-delà de cinq demandes en dix minutes, une adresse IP attend", async () => {
  const adresse = uneIp();
  for (let i = 0; i < 5; i += 1) {
    const rep = await demande({ email: `a${i}@exemple.fr` }, { adresse });
    assert.equal(rep.status, 200);
  }
  const rep = await demande({ email: "a6@exemple.fr" }, { adresse });
  assert.equal(rep.status, 429);
});

test("la liste demande une identification, jamais la clé dans l'URL", async () => {
  const rep = await liste(undefined);
  assert.equal(rep.status, 401);
  assert.match(rep.headers.get("WWW-Authenticate"), /^Basic /);
  assert.equal(requetes.length, 0);
});

test("la bonne clé donne la liste, les adresses en attente d'abord", async () => {
  reponseNeon = () =>
    Response.json({
      rows: [
        {
          email: "a@exemple.fr",
          prenom: null,
          statut: "nouveau",
          cree: "2026-12-18 10:00",
        },
        {
          email: "b@exemple.fr",
          prenom: "Bo",
          statut: "invite",
          cree: "2026-12-18 11:00",
        },
      ],
    });
  const rep = await liste(CLE);
  assert.equal(rep.status, 200);
  assert.equal(rep.headers.get("Cache-Control"), "no-store");
  const texte = await rep.text();
  assert.match(texte, /^En attente \(1\)/);
  assert.match(texte, /\na@exemple\.fr\n/);
  assert.match(texte, /b@exemple\.fr {2}\(Bo\)/);
});

test("cinq mauvaises clés bloquent l'adresse, même avec la bonne ensuite", async () => {
  const adresse = uneIp();
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await liste("mauvaise", adresse)).status, 401);
  }
  assert.equal((await liste(CLE, adresse)).status, 429);
  assert.equal(requetes.length, 0);
});

test("sans clé admin solide, la liste est fermée", async () => {
  const rep = await liste(CLE, uneIp(), { ...ENV, ADMIN_KEY: "courte" });
  assert.equal(rep.status, 403);
});

test("une autre méthode sur l'API est refusée", async () => {
  const rep = await worker.fetch(
    new Request("https://klythi.app/api/acces-beta", { method: "DELETE" }),
    ENV,
  );
  assert.equal(rep.status, 405);
  assert.equal(rep.headers.get("Allow"), "GET, POST");
});

test("un fichier qui n'est pas une page passe tel quel", async () => {
  const rep = await worker.fetch(
    new Request("https://klythi.app/css/site.css"),
    ENV,
  );
  assert.equal(await rep.text(), "body{}");
  assert.equal(requetes.length, 0);
});

test("scripts et styles sont revalidés à chaque chargement", async () => {
  const rep = await worker.fetch(
    new Request("https://klythi.app/css/site.css"),
    ENV,
  );
  assert.equal(
    rep.headers.get("Cache-Control"),
    "public, max-age=0, must-revalidate",
  );
});

/* ------------------------------------------------ En-têtes de sécurité */

function assertSecurise(rep) {
  for (const [nom, valeur] of Object.entries(ENTETES_SECURITE)) {
    assert.equal(rep.headers.get(nom), valeur, nom);
  }
  assert.match(
    rep.headers.get("Content-Security-Policy") || "",
    /frame-ancestors 'none'/,
  );
}

test("les en-têtes de sécurité couvrent HSTS, nosniff, referrer et cadres", () => {
  assert.match(
    ENTETES_SECURITE["Strict-Transport-Security"],
    /^max-age=\d{8,}/,
  );
  assert.equal(ENTETES_SECURITE["X-Content-Type-Options"], "nosniff");
  assert.ok(ENTETES_SECURITE["Referrer-Policy"]);
  assert.equal(ENTETES_SECURITE["X-Frame-Options"], "DENY");
});

test("un fichier statique reçoit les en-têtes de sécurité", async () => {
  const rep = await worker.fetch(
    new Request("https://klythi.app/css/site.css"),
    ENV,
  );
  assertSecurise(rep);
  assert.equal(
    rep.headers.get("Content-Security-Policy"),
    "frame-ancestors 'none'",
  );
});

test("une image servie telle quelle reçoit aussi les en-têtes de sécurité", async () => {
  const env = {
    ...ENV,
    ASSETS: {
      fetch: async () =>
        new Response("x", { headers: { "Content-Type": "image/png" } }),
    },
  };
  const rep = await worker.fetch(
    new Request("https://klythi.app/assets/logo.png"),
    env,
  );
  assertSecurise(rep);
  assert.equal(rep.headers.get("Content-Type"), "image/png");
});

test("redirections et réponses de l'API reçoivent les en-têtes de sécurité", async () => {
  const redirection = await worker.fetch(
    new Request("https://klythi.app/telecharger/mac"),
    ENV,
    {
      waitUntil() {},
    },
  );
  assert.equal(redirection.status, 302);
  assertSecurise(redirection);
  assertSecurise(await liste(undefined));
  assertSecurise(await demande({ email: "personne@example.com" }));
});

test("une CSP déjà posée par le worker est gardée telle quelle", async () => {
  const rep = await worker.fetch(
    new Request("https://klythi.app/api/stats", {
      headers: {
        "CF-Connecting-IP": uneIp(),
        Authorization: `Basic ${btoa(`sam:${CLE}`)}`,
      },
    }),
    ENV,
  );
  assert.equal(rep.status, 200);
  assertSecurise(rep);
  assert.match(
    rep.headers.get("Content-Security-Policy"),
    /^default-src 'none'/,
  );
});

/* ------------------------------------------------ Mesure d'audience */

const NAVIGATEUR =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

function envMesure(extra = {}) {
  const points = [];
  return {
    points,
    env: {
      ...ENV,
      VISITES: { writeDataPoint: (p) => points.push(p) },
      ASSETS: {
        fetch: async () =>
          new Response("<p>page</p>", {
            headers: { "Content-Type": "text/html" },
          }),
      },
      ...extra,
    },
  };
}

const visite = (chemin, env, entetes = {}) =>
  worker.fetch(
    new Request(`https://klythi.app${chemin}`, {
      headers: {
        "User-Agent": NAVIGATEUR,
        "CF-Connecting-IP": uneIp(),
        ...entetes,
      },
    }),
    env,
    { waitUntil() {} },
  );

test("estRobot reconnaît robots et outils, pas les navigateurs", () => {
  assert.equal(estRobot(NAVIGATEUR), false);
  assert.equal(estRobot(""), true);
  assert.equal(estRobot("Mozilla/5.0 (compatible; Googlebot/2.1)"), true);
  assert.equal(estRobot("curl/8.4.0"), true);
  assert.equal(estRobot("Slackbot-LinkExpanding 1.0"), true);
});

test("pageDe et sourceDe ramènent les chemins et les sites à l'essentiel", () => {
  assert.equal(pageDe("/nouveautes/index.html"), "/nouveautes/");
  assert.equal(pageDe("/"), "/");
  assert.equal(
    sourceDe("https://www.linkedin.com/feed/", "klythi.app"),
    "linkedin.com",
  );
  assert.equal(sourceDe("https://klythi.app/nouveautes/", "klythi.app"), "");
  assert.equal(sourceDe("https://www.klythi.app/", "klythi.app"), "");
  assert.equal(sourceDe("pas une url", "klythi.app"), "");
  assert.equal(sourceDe("", "klythi.app"), "");
});

test("jourParis donne la date de Paris", () => {
  assert.equal(jourParis(new Date("2026-12-18T23:30:00Z")), "2026-12-19");
});

test("une page vue par un navigateur est comptée, sans adresse IP", async () => {
  const { env, points } = envMesure();
  const ip = "203.0.113.7";
  await visite("/nouveautes/index.html", env, {
    Referer: "https://www.linkedin.com/",
    "CF-Connecting-IP": ip,
  });
  assert.equal(points.length, 1);
  const [type, page, source, empreinte] = points[0].blobs;
  assert.deepEqual(
    [type, page, source],
    ["vue", "/nouveautes/", "linkedin.com"],
  );
  assert.match(empreinte, /^[0-9a-f]{16}$/);
  assert.ok(!JSON.stringify(points[0]).includes(ip));
});

test("même visiteur, même jour : même empreinte", async () => {
  const { env, points } = envMesure();
  const e = { "CF-Connecting-IP": "203.0.113.8" };
  await visite("/", env, e);
  await visite("/confidentialite/", env, e);
  assert.equal(points[0].blobs[3], points[1].blobs[3]);
});

test("robots, préchargements et fichiers ne sont pas comptés", async () => {
  const { env, points } = envMesure();
  await visite("/", env, { "User-Agent": "Googlebot/2.1" });
  await visite("/", env, { "Sec-Purpose": "prefetch" });
  await worker.fetch(new Request("https://klythi.app/css/site.css"), {
    ...env,
    ASSETS: ENV.ASSETS,
  });
  assert.equal(points.length, 0);
});

test("sans liaison Analytics Engine, la page passe sans rien compter", async () => {
  const { env } = envMesure({ VISITES: undefined });
  const rep = await visite("/", env);
  assert.equal(await rep.text(), "<p>page</p>");
});

test("une page HTML interdit à Cloudflare d'y injecter un script", async () => {
  const { env } = envMesure();
  const rep = await visite("/", env);
  assert.equal(
    rep.headers.get("Cache-Control"),
    "public, max-age=0, must-revalidate, no-transform",
  );
  const tete = await worker.fetch(
    new Request("https://klythi.app/", { method: "HEAD" }),
    env,
  );
  assert.match(tete.headers.get("Cache-Control"), /no-transform/);
});

test("/telecharger/mac compte puis renvoie vers la dernière release", async () => {
  const { env, points } = envMesure();
  const rep = await visite("/telecharger/mac", env);
  assert.equal(rep.status, 302);
  assert.equal(
    rep.headers.get("Location"),
    "https://github.com/samuelboulery/klythi/releases/latest/download/Klythi-macOS.dmg",
  );
  assert.deepEqual(points[0].blobs.slice(0, 2), ["telechargement", "mac"]);
});

test("un fichier inconnu ne redirige nulle part", async () => {
  const { env, points } = envMesure();
  const rep = await visite("/telecharger/constructor", env);
  assert.equal(rep.status, 404);
  assert.equal(points.length, 0);
});

test("les chiffres demandent la clé admin", async () => {
  const rep = await worker.fetch(
    new Request("https://klythi.app/api/stats", {
      headers: { "CF-Connecting-IP": uneIp() },
    }),
    ENV,
  );
  assert.equal(rep.status, 401);
  assert.equal(requetes.length, 0);
});

test("avec la clé, les chiffres viennent d'Analytics Engine et de GitHub", async () => {
  globalThis.fetch = async (url, init) => {
    requetes.push({ url: String(url), init });
    if (String(url).includes("api.github.com")) {
      return Response.json([
        { assets: [{ name: "Klythi-macOS.dmg", download_count: 9 }] },
        { assets: [{ name: "Klythi-macOS.dmg", download_count: 3 }] },
      ]);
    }
    const q = init.body;
    if (q.includes("GROUP BY jour ORDER")) {
      return Response.json({
        data: [{ jour: "2026-12-18", vues: "12", visiteurs: "5" }],
      });
    }
    if (q.includes("GROUP BY jour, fichier")) {
      return Response.json({
        data: [{ jour: "2026-12-18", fichier: "mac", n: "2" }],
      });
    }
    return Response.json({ data: [] });
  };
  const rep = await worker.fetch(
    new Request("https://klythi.app/api/stats", {
      headers: {
        "CF-Connecting-IP": uneIp(),
        Authorization: `Basic ${btoa(`sam:${CLE}`)}`,
      },
    }),
    { ...ENV, CF_ACCOUNT_ID: "compte", CF_API_TOKEN: "jeton" },
  );
  assert.equal(rep.status, 200);
  assert.equal(rep.headers.get("Cache-Control"), "no-store");
  const html = await rep.text();
  assert.match(
    html,
    /<td>2026-12-18<\/td><td class="n">5<\/td><td class="n">12<\/td><td class="n">2<\/td>/,
  );
  assert.match(html, /<td>Mac<\/td><td class="n">12<\/td>/);
  const sql = requetes.filter((r) => r.url.includes("analytics_engine"));
  assert.equal(sql.length, 5);
  assert.equal(sql[0].init.headers.Authorization, "Bearer jeton");
});

test("la page des chiffres échappe ce qu'elle affiche", () => {
  const html = pageStats({
    jours: [],
    telechargements: [],
    pages: [{ page: "/<script>", vues: 1, visiteurs: 1 }],
    sources: [],
    pays: [],
    github: null,
    erreurs: [],
  });
  assert.ok(!html.includes("<script>"));
  assert.match(html, /&lt;script&gt;/);
});

test("une note des nouveautés attend sa release", () => {
  assert.equal(notePubliee("2026-12-14", "2026-12-14"), true);
  assert.equal(notePubliee("2026-12-17", "2026-12-14"), false);
  // Sans release connue (GitHub injoignable), tout reste visible.
  assert.equal(notePubliee("2026-12-17", ""), true);
  assert.equal(notePubliee(null, "2026-12-14"), true);
});

/* ------------------------------------------------ Hôtes, cache, en-têtes (audit 2) */

const fichier = (type, corps = "x", entetes = {}) => ({
  ...ENV,
  ASSETS: {
    fetch: async () =>
      new Response(corps, { headers: { "Content-Type": type, ...entetes } }),
  },
});

test("www.klythi.app renvoie en 301 vers klythi.app, chemin et requête gardés", async () => {
  const rep = await worker.fetch(
    new Request("https://www.klythi.app/nouveautes/?a=1"),
    ENV,
  );
  assert.equal(rep.status, 301);
  assert.equal(
    rep.headers.get("Location"),
    "https://klythi.app/nouveautes/?a=1",
  );
  assertSecurise(rep);
});

test("hors de klythi.app, tout répond en noindex, sans redirection", async () => {
  for (const hote of ["klythi.pages.dev", "abc123.klythi.pages.dev"]) {
    const rep = await worker.fetch(
      new Request(`https://${hote}/css/site.css`),
      ENV,
    );
    assert.equal(rep.status, 200);
    assert.equal(rep.headers.get("X-Robots-Tag"), "noindex");
  }
  const rep = await worker.fetch(
    new Request("https://klythi.app/css/site.css"),
    ENV,
  );
  assert.equal(rep.headers.get("X-Robots-Tag"), null);
});

test("police et images gardent une semaine de cache, pas les scripts", async () => {
  for (const [chemin, type] of [
    ["/fonts/inter.woff2", "font/woff2"],
    ["/assets/klythi-256.png", "image/png"],
    ["/nouveautes/images/2026-12-19/vocabulaire.webp", "image/webp"],
  ]) {
    const rep = await worker.fetch(
      new Request(`https://klythi.app${chemin}`),
      fichier(type),
    );
    assert.equal(
      rep.headers.get("Cache-Control"),
      "public, max-age=604800",
      chemin,
    );
  }
  const js = await worker.fetch(
    new Request("https://klythi.app/js/main.js"),
    fichier("text/javascript"),
  );
  assert.equal(
    js.headers.get("Cache-Control"),
    "public, max-age=0, must-revalidate",
  );
});

test("une image absente ne reçoit pas de cache long", async () => {
  const env = {
    ...ENV,
    ASSETS: { fetch: async () => new Response("non", { status: 404 }) },
  };
  const rep = await worker.fetch(
    new Request("https://klythi.app/assets/absente.png"),
    env,
  );
  assert.notEqual(rep.headers.get("Cache-Control"), "public, max-age=604800");
});

test("un téléchargement inconnu sert la page 404 du site", async () => {
  const env = {
    ...ENV,
    ASSETS: {
      fetch: async () =>
        new Response("<h1>404</h1>", {
          status: 404,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    },
  };
  const rep = await visite("/telecharger/linux", env);
  assert.equal(rep.status, 404);
  assert.equal(await rep.text(), "<h1>404</h1>");
});

test("/telecharger/windows renvoie vers windows-x64", async () => {
  const { env, points } = envMesure();
  const rep = await visite("/telecharger/windows", env);
  assert.equal(rep.status, 301);
  assert.equal(
    rep.headers.get("Location"),
    "https://klythi.app/telecharger/windows-x64",
  );
  assert.equal(points.length, 0);
});

test("Permissions-Policy, COOP et CORP same-origin hors des packs", async () => {
  assert.match(ENTETES_SECURITE["Permissions-Policy"], /microphone=\(\)/);
  assert.match(ENTETES_SECURITE["Permissions-Policy"], /camera=\(\)/);
  assert.equal(ENTETES_SECURITE["Cross-Origin-Opener-Policy"], "same-origin");
  const rep = await worker.fetch(
    new Request("https://klythi.app/css/site.css"),
    fichier("text/css", "body{}", { "Access-Control-Allow-Origin": "*" }),
  );
  assert.equal(rep.headers.get("Cross-Origin-Resource-Policy"), "same-origin");
  assert.equal(rep.headers.get("Access-Control-Allow-Origin"), null);
});

test("les packs restent lisibles d'ailleurs, CORS * compris", async () => {
  const rep = await worker.fetch(
    new Request("https://klythi.app/packs/catalogue.json"),
    fichier("application/json", "{}", { "Access-Control-Allow-Origin": "*" }),
  );
  assert.equal(rep.headers.get("Cross-Origin-Resource-Policy"), "cross-origin");
  assert.equal(rep.headers.get("Access-Control-Allow-Origin"), "*");
});

test("GitHub en panne : délai court, page servie, échec gardé cinq minutes", async () => {
  const mis = [];
  const avant = globalThis.caches;
  globalThis.caches = {
    default: {
      match: async () => undefined,
      put: async (_cle, rep) => mis.push(rep),
    },
  };
  let signal;
  globalThis.fetch = async (_url, init) => {
    signal = init?.signal;
    throw new DOMException("délai dépassé", "TimeoutError");
  };
  const attentes = [];
  try {
    const rep = await worker.fetch(
      new Request("https://klythi.app/", {
        headers: { "User-Agent": NAVIGATEUR },
      }),
      fichier("text/html", "<p>page</p>"),
      { waitUntil: (p) => attentes.push(p) },
    );
    await Promise.all(attentes);
    assert.equal(rep.status, 200);
    assert.equal(await rep.text(), "<p>page</p>");
    assert.ok(signal instanceof AbortSignal);
    assert.equal(mis.length, 1);
    assert.equal(mis[0].headers.get("Cache-Control"), "public, max-age=300");
  } finally {
    globalThis.caches = avant;
  }
});

test("un corps trop gros est coupé en flux, même sans Content-Length", async () => {
  let lus = 0;
  const flux = new ReadableStream({
    pull(c) {
      lus++;
      c.enqueue(new Uint8Array(1024));
      if (lus > 100) c.close();
    },
  });
  const req = new Request("https://klythi.app/api/acces-beta", {
    method: "POST",
    body: flux,
    duplex: "half",
  });
  assert.equal(await corpsBorne(req, 4096), null);
  assert.ok(lus < 10, `${lus} morceaux lus`);
  const annonce = new Request("https://klythi.app/api/acces-beta", {
    method: "POST",
    headers: { "Content-Length": "5000" },
    body: "x",
  });
  assert.equal(await corpsBorne(annonce, 4096), null);
  const petit = new Request("https://klythi.app/api/acces-beta", {
    method: "POST",
    body: "email=a%40exemple.fr",
  });
  assert.equal(await corpsBorne(petit, 4096), "email=a%40exemple.fr");
});

// The storefront is static. Verify the form and the anchors against the
// existing worker even when scripts or storage are unavailable.
const readPage = (file) =>
  fs.readFileSync(new URL(`../site/${file}`, import.meta.url), "utf8");

for (const locale of ["fr", "en"]) {
  const english = locale === "en";
  const root = english ? "en/" : "";
  const homepage = readPage(root + "index.html");
  const beta = readPage("beta-windows/" + root + "index.html");
  test(`${locale} : la FAQ Mac explique comment dicter avec le seul micro`, () => {
    const setup = homepage.match(
      /<details><summary>[^<]*Mac[^<]*<\/summary>[^<]*\.dmg[^<]*<\/details>/,
    )?.[0];
    assert.ok(setup);
    assert.match(setup, english ? /only the microphone/i : /seul le micro/i);
    assert.match(setup, /⌘V/);
    assert.match(setup, english ? /Choose Apps/ : /Choisir des apps/);
  });
  test(`${locale} : la bêta reste raccordée au worker et à ses retours sans JS`, () => {
    assert.match(
      homepage,
      new RegExp(`id="beta-windows"[^>]+href="/beta-windows/${root}"`),
    );
    assert.doesNotMatch(homepage, /<form\b/);
    for (const id of [
      "beta-merci",
      "beta-erreur",
      "telecharger",
      "dictee",
      "fichiers",
      "reunions",
      "confidentialite",
      "questions",
    ]) {
      assert.ok(homepage.includes(`id="${id}"`), id);
    }
    const form = beta.match(/<form\b[^>]*>[\s\S]*?<\/form>/)?.[0];
    assert.ok(form);
    assert.match(
      form,
      /<form[^>]*method="post"[^>]*action="\/api\/acces-beta"/,
    );
    assert.doesNotMatch(form, /\sdisabled\b/);
    for (const name of ["email", "prenom", "site"]) {
      assert.ok(form.includes(`name="${name}"`), name);
    }
    assert.equal(form.includes('name="langue" value="en"'), english);
    assert.match(beta, /data-store-link hidden/);
    assert.match(beta, /connect-src 'self'/);
    assert.match(beta, /form-action 'self'/);
    assert.doesNotMatch(beta, /https:\/\/klythi\.app\/#beta-windows/);
  });
  test(`${locale} : les liens de téléchargement et les notes restent sous le contrôle du worker`, () => {
    for (const target of ["mac", "windows-x64", "windows-arm64"]) {
      assert.ok(homepage.includes(`href="/telecharger/${target}"`), target);
    }
    for (const size of ["court", "long"])
      assert.ok(homepage.includes(`data-version="${size}"`));
    const releases = readPage("nouveautes/" + root + "index.html");
    const ids = [
      ...releases.matchAll(
        /<article\b[^>]*id="([\d-]+)"[^>]*data-note="([\d-]+)"/g,
      ),
    ];
    assert.ok(ids.length);
    assert.equal(ids.length, releases.match(/<article\b/g).length);
    for (const [, id, date] of ids) assert.equal(id, date);
    // Avoid leaking titles of future releases via a separate static index.
    assert.match(releases, /<nav id="index"[^>]*><\/nav>/);
  });
  for (const [date, files] of Object.entries({
    "2026-12-23": ["trame.webp", "acces-rapide.webp"],
    "2026-12-27": ["pastille-reunion.webp", "comparatif-modeles.webp"],
  })) {
    test(`${locale} : les miniatures du ${date} ouvrent deux captures distinctes`, () => {
      const releases = readPage("nouveautes/" + root + "index.html");
      const shots = [
        ...releases.matchAll(
          /<a class="capture" data-label="(?<label>[^"]+)"[^>]*href="\/nouveautes\/images\/(?<folder>[\d-]+)\/(?<file>[^"]+)"[^>]*>(?<body>[\s\S]*?)<\/a>/g,
        ),
      ]
        .map((match) => match.groups)
        .filter(({ folder }) => folder === date);
      assert.deepEqual(
        shots.map(({ file }) => file),
        files,
      );
      assert.notEqual(shots[0].label, shots[1].label);
      for (const { label, body } of shots) {
        assert.match(body, /class="preview /, label);
      }
    });
  }
}

test("les neuf pages de Trame chargent uniquement des ressources locales sous CSP", () => {
  for (const page of [
    "index.html",
    "en/index.html",
    "404.html",
    "confidentialite/index.html",
    "confidentialite/en/index.html",
    "nouveautes/index.html",
    "nouveautes/en/index.html",
    "beta-windows/index.html",
    "beta-windows/en/index.html",
  ]) {
    const html = readPage(page);
    assert.match(html, /Content-Security-Policy[^>]*script-src 'self';/, page);
    assert.match(html, /theme-color" content="#f4f7fc"/, page);
    assert.doesNotMatch(html, /\son(?:load|error|click|submit)\s*=/i, page);
    assert.doesNotMatch(
      html,
      /<script\b(?![^>]*(?:src=|type="application\/ld\+json"))/i,
      page,
    );
    for (const [, src] of html.matchAll(
      /<(?:script|img|iframe|link rel="(?:stylesheet|preload|icon|apple-touch-icon)")[^>]*?\s(?:src|href)="([^"]+)"/g,
    )) {
      assert.match(src, /^\/[^/]/, page);
      assert.ok(fs.existsSync(new URL(`../site${src}`, import.meta.url)), src);
    }
  }
});

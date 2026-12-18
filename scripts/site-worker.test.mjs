// Le worker de klythi.app (site/_worker.js), hors de Cloudflare (audit Q11) :
// ses fonctions pures, et son routage avec un faux Neon et de faux fichiers.
// Rien ne part sur le réseau : fetch est remplacé à chaque test.

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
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

import { expect, test, type Page } from "@playwright/test";
import {
  aPlat,
  aUnDirect,
  barresAllumees,
  CLOCHE,
  filDirect,
  hauteurBarre,
  libelleRaccourci,
  mots,
  phraseErreur,
  pourcentPreparation,
  pousser,
  scinder,
  trierCarnet,
} from "../../src/fenetres/regles";
import { horloge } from "../../src/lib/duree";
import { attendreStable, commandesSansFixture } from "./outils";

// The four small windows at their real size, in each of their states, on the
// simulated backend; their other states arrive as events, as Rust sends them.
// Captures: test-results/captures/fenetre-<window>-<state>.png.
const DOSSIER = "test-results/captures";

/** Window sizes: the HUD's is overlay.rs's (OVERLAY_HEIGHT), the Mac's others. */
const TAILLES = {
  hud: { width: 392 + 32, height: 320 },
  pastille: { width: 420, height: 360 },
  carnet: { width: 372, height: 480 },
  panneau: { width: 308, height: 640 },
};

const emettre = (page: Page, evenement: string, charge: unknown) =>
  page.evaluate(([e, c]) => window.klythiMock?.emit(e as string, c), [
    evenement,
    charge,
  ] as const);

/** Calls a command on the simulated backend, as another window would. */
const invoquer = (page: Page, commande: string, args: object) =>
  page.evaluate(
    ([c, a]) =>
      (
        window as unknown as {
          __TAURI_INTERNALS__: {
            invoke: (c: string, a: object) => Promise<unknown>;
          };
        }
      ).__TAURI_INTERNALS__.invoke(c as string, a as object),
    [commande, args] as const,
  );

const ouvrir = async (page: Page, fenetre: keyof typeof TAILLES) => {
  await page.setViewportSize(TAILLES[fenetre]);
  await page.goto(
    fenetre === "hud" ? "/src/overlay/index.html" : `/?fenetre=${fenetre}`,
  );
  await expect(page.locator(`[data-fenetre="${fenetre}"]`)).toBeVisible();
  await page.waitForLoadState("networkidle");
};

/**
 * Elements of the page drawn in amber (text, fill, background, edge): the
 * Trame reserves amber for meeting recordings. Dictation uses a blue field.
 */
const ambres = (page: Page) =>
  page.evaluate(() => {
    const sonde = document.createElement("i");
    sonde.style.setProperty("transition", "none", "important");
    sonde.style.color = "var(--color-ambre-repli)";
    document.body.append(sonde);
    const ambre = getComputedStyle(sonde)
      .color.match(/\d+/g)
      ?.slice(0, 3)
      .join(",");
    sonde.remove();
    const trouves: string[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const s = getComputedStyle(el);
      for (const p of [
        "color",
        "background-color",
        "border-top-color",
        "fill",
      ]) {
        if (
          p === "color" &&
          !el.textContent?.trim() &&
          !(el instanceof SVGElement)
        )
          continue;
        if (p === "border-top-color" && s.borderTopWidth === "0px") continue;
        const v = s.getPropertyValue(p).match(/[\d.]+/g);
        if (!v || v.slice(0, 3).join(",") !== ambre) continue;
        if (v[3] !== undefined && Number(v[3]) === 0) continue;
        trouves.push(`${el.tagName.toLowerCase()} ${p}`);
      }
    }
    return trouves;
  });

/** Trame reserves its red token for failures and the stop action. */
const rouges = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--color-erreur)";
    document.body.append(probe);
    const errorColor = getComputedStyle(probe).color;
    probe.remove();
    const trouves: string[] = [];
    for (const el of Array.from(document.querySelectorAll("*"))) {
      const s = getComputedStyle(el);
      for (const p of [
        "color",
        "background-color",
        "border-top-color",
        "fill",
        "stroke",
      ]) {
        const m = s
          .getPropertyValue(p)
          .match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/);
        if (!m) continue;
        const [r, g, b, a] = [
          +m[1],
          +m[2],
          +m[3],
          m[4] === undefined ? 1 : +m[4],
        ];
        if (
          s.getPropertyValue(p) === errorColor &&
          el.closest(
            '[role="alert"], [data-phase="error"], [data-phase="echec"], [data-stop], [data-point="failed"], [data-point="error"]',
          )
        )
          continue;
        if (a > 0 && r > 150 && r - Math.max(g, b) > 80)
          trouves.push(`${el.tagName} ${p}`);
      }
    }
    return trouves;
  });

const capturer = async (page: Page, nom: string, ambreAttendu: boolean) => {
  await attendreStable(page);
  await page.screenshot({ path: `${DOSSIER}/fenetre-${nom}.png` });
  expect(await rouges(page)).toEqual([]);
  const ambre = await ambres(page);
  if (ambreAttendu) expect(ambre.length).toBeGreaterThan(0);
  else expect(ambre).toEqual([]);
};

// ---------------------------------------------------------------- rules

test("règles : horloge, message en deux temps, mots", () => {
  expect(horloge(0)).toBe("0:00");
  expect(horloge(12.4)).toBe("0:12");
  expect(horloge(767)).toBe("12:47");
  expect(horloge(5592)).toBe("1:33:12");
  expect(horloge(-3)).toBe("0:00");
  expect(scinder("Micro perdu. Rebranchez-le puis réessayez.")).toEqual({
    titre: "Micro perdu.",
    detail: "Rebranchez-le puis réessayez.",
  });
  expect(scinder("Sans détail")).toEqual({ titre: "Sans détail", detail: "" });
  expect(mots("  un  deux\ntrois ")).toBe(3);
  expect(mots("")).toBe(0);
});

test("règles : jauge de 22 barres en cloche", () => {
  expect(CLOCHE).toHaveLength(22);
  const vide = CLOCHE.map(() => 0);
  const apres = pousser(vide, 0.8);
  expect(apres).toHaveLength(22);
  expect(apres[21]).toBe(0.8);
  expect(pousser(apres, 2)[20]).toBe(0.8);
  expect(pousser(apres, 2)[21]).toBe(1);
  expect(pousser([], 0.5)).toEqual(CLOCHE.map(() => 0.5));
  expect(hauteurBarre(12.3, 0.5)).toBeCloseTo(12.3 * 0.58);
  expect(hauteurBarre(3, 0)).toBe(2);
  expect(hauteurBarre(12.3, 1)).toBeCloseTo(12.3);
  expect(barresAllumees(0.5)).toBe(11);
  expect(barresAllumees(3)).toBe(22);
});

test("règles : carnet dans l'ordre du temps, repère d'abord", () => {
  const lignes = trierCarnet([
    { id: 1, position_ms: 65_000, text: "Budget" },
    { id: 2, position_ms: 5_000, text: "Tour de table" },
    { id: 3, position_ms: 65_000, text: null },
    { id: 4, position_ms: 30_000, text: null },
  ]);
  expect(lignes.map((l) => l.id)).toEqual([2, 4, 3, 1]);
});

test("règles : le carnet suit l'état du direct, pas le réglage", () => {
  const vide = {
    lines: [],
    pending: [],
    behind: false,
    running: false,
    failed: false,
  };
  expect(aUnDirect(null)).toBe(false);
  expect(aUnDirect(vide)).toBe(false);
  expect(aUnDirect({ ...vide, running: true })).toBe(true);
  expect(aUnDirect({ ...vide, failed: true })).toBe(true);
  expect(aUnDirect({ ...vide, pending: ["Moi"] })).toBe(true);
});

test("règles : fil du direct, la parole avant la note du même instant", () => {
  const parole = (id: number, ms: number) => ({
    id,
    track: id % 2 ? "Moi" : "Autres",
    start_ms: ms,
    end_ms: ms + 2_000,
    text: `phrase ${id}`,
  });
  const fil = filDirect(
    [parole(0, 10_000), parole(1, 65_000)],
    [
      { id: 7, position_ms: 65_000, text: "Budget" },
      { id: 8, position_ms: 5_000, text: null },
    ],
  );
  expect(fil.map((e) => `${e.genre}${e.ligne.id}`)).toEqual([
    "carnet8",
    "parole0",
    "parole1",
    "carnet7",
  ]);
});

test("règles : pastille, panneau, raccourcis", () => {
  expect(
    pourcentPreparation({ state: "transcribing", track: "Moi", percent: 41.6 }),
  ).toBe(42);
  expect(
    pourcentPreparation({ state: "summarizing", step: 1, total: 3 }),
  ).toBeNull();
  expect(aPlat("deux\nlignes ")).toBe("deux lignes");
  expect(phraseErreur("Modèle absent (/tmp/x). Téléchargez-le.")).toBe(
    "Modèle absent.",
  );
  expect(phraseErreur("a".repeat(200))).toHaveLength(160);
  expect(libelleRaccourci("alt+m", true, "fr")).toBe("⌥M");
  expect(libelleRaccourci("ctrl+alt+m", false, "fr")).toBe("Ctrl+Alt+M");
  expect(libelleRaccourci("shift+space", false, "fr")).toBe("Maj+Espace");
  expect(libelleRaccourci(null, false, "fr")).toBeNull();
});

// ---------------------------------------------------------------- HUD

const idMode = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;

const hud = (phase: unknown, extra: Record<string, unknown> = {}) => ({
  phase,
  mode_name: "Message",
  mode_id: idMode(2),
  preview: null,
  mode_list: false,
  listening_since_ms: null,
  audio_ms: null,
  ...extra,
});

test.describe("HUD", () => {
  test("écoute, jauge fixe sous mouvement réduit", async ({ page }) => {
    await ouvrir(page, "hud");
    await emettre(page, "hud-level", { level: 0.6 });
    await expect(
      page.getByRole("meter", { name: "Niveau du micro" }),
    ).toHaveAttribute("aria-valuenow", "60");
    await expect(page.getByText("Message", { exact: true })).toBeVisible();
    await expect(page.getByText("0:12")).toBeVisible();
    await capturer(page, "hud-ecoute", false);
    const pixels = page.getByRole("meter").locator("canvas");
    await expect(pixels).toBeVisible();
    await expect(pixels).toHaveCSS("height", "44px");
    await expect(pixels).toHaveCSS("image-rendering", "pixelated");
    const picture = () =>
      pixels.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    const loud = await picture();
    await emettre(page, "hud-level", { level: 0 });
    await expect.poll(picture).not.toBe(loud);
    expect(await commandesSansFixture(page)).toEqual([]);
  });

  test("suit les réglages changés ailleurs, sans redémarrer", async ({
    page,
  }) => {
    await ouvrir(page, "hud");
    await expect(page.getByText("Message", { exact: true })).toBeVisible();
    // Minimal, chosen in the settings window: the mode name goes.
    await invoquer(page, "change_overlay_style_setting", { style: "minimal" });
    await expect(page.getByText("Message", { exact: true })).toBeHidden();
    expect(await commandesSansFixture(page)).toEqual([]);
  });

  test("liste des modes, effacée après 2 s", async ({ page }) => {
    await ouvrir(page, "hud");
    await emettre(
      page,
      "hud-state",
      hud(
        { state: "listening", locked: false },
        {
          mode_name: "Courriel",
          mode_id: idMode(3),
          mode_list: true,
          listening_since_ms: Date.now() - 4000,
        },
      ),
    );
    await expect(page.getByText("Changer de mode")).toBeVisible();
    await expect(page.locator("[aria-current]")).toContainText("Courriel");
    await expect(
      page.getByText("mode suivant, relâchez Ctrl+Espace pour coller"),
    ).toBeVisible();
    await capturer(page, "hud-modes", false);
    await expect(page.getByText("Changer de mode")).toBeHidden({
      timeout: 3000,
    });
  });

  test("liste des modes : le mode brut, sans nom affiché, marqué par son id", async ({
    page,
  }) => {
    await ouvrir(page, "hud");
    await emettre(
      page,
      "hud-state",
      hud(
        { state: "listening", locked: false },
        { mode_name: null, mode_id: idMode(1), mode_list: true },
      ),
    );
    await expect(page.locator("[aria-current]")).toContainText("Voix brute");
  });

  test("aperçu, transcription, mise en forme, erreur", async ({ page }) => {
    await ouvrir(page, "hud");
    // What is drawn, without the screen reader's status, which repeats it.
    const dessin = page.locator('[data-fenetre="hud"] > div');
    await emettre(
      page,
      "hud-state",
      hud(
        { state: "listening", locked: false },
        {
          preview:
            "Bonjour à toutes et à tous, je propose de commencer par le point sur le calendrier puis de passer au budget de la rentrée",
          listening_since_ms: Date.now(),
        },
      ),
    );
    await expect(page.locator('[data-hud="apercu"]')).toBeVisible();
    await expect(page.getByText("Collé")).toBeVisible();
    await capturer(page, "hud-apercu", false);

    await emettre(
      page,
      "hud-state",
      hud({ state: "transcribing" }, { audio_ms: 12_000 }),
    );
    await expect(dessin.getByText("Transcription…")).toBeVisible();
    await expect(page.getByText("0:12 de son")).toBeVisible();
    await capturer(page, "hud-transcription", false);

    await emettre(
      page,
      "hud-state",
      hud({ state: "formatting" }, { audio_ms: 12_000 }),
    );
    await expect(dessin.getByText("Message…")).toBeVisible();
    await expect(page.getByRole("progressbar")).toBeVisible();
    await capturer(page, "hud-mise-en-forme", false);

    await emettre(
      page,
      "hud-state",
      hud(
        {
          state: "error",
          message: "Micro perdu. Rebranchez-le puis réessayez.",
        },
        { mode_name: null },
      ),
    );
    await expect(
      dessin.getByText("Micro perdu.", { exact: true }),
    ).toBeVisible();
    await expect(
      dessin.getByText("Rebranchez-le puis réessayez."),
    ).toBeVisible();
    await expect(page.getByRole("status")).toHaveText(
      "Micro perdu. Rebranchez-le puis réessayez.",
    );
    await capturer(page, "hud-erreur", false);

    await emettre(
      page,
      "hud-state",
      hud({ state: "hidden" }, { mode_name: null }),
    );
    await expect(page.locator('[data-fenetre="hud"]')).toBeHidden();
  });

  test("une notice : son titre et son explication traduits, pas le détail brut (audit ET3)", async ({
    page,
  }) => {
    await ouvrir(page, "hud");
    const brut =
      "Failed to open stream: The requested device is no longer available";
    await emettre(
      page,
      "hud-state",
      hud(
        {
          state: "error",
          message: `Accès au micro refusé. ${brut}`,
          notice: {
            code: "MicPermissionDenied",
            level: "error",
            source: "dictation",
            detail: brut,
          },
        },
        { mode_name: null },
      ),
    );
    await expect(
      page.getByText("Accès au micro refusé", { exact: true }),
    ).toBeVisible();
    await expect(page.locator('[data-hud="detail"]')).toContainText(
      /Autorisez|Activez/,
    );
    await expect(page.getByText(brut)).toHaveCount(0);
    const taille = await page
      .locator('[data-hud="detail"]')
      .evaluate((e) => getComputedStyle(e).fontSize);
    expect(taille).toBe("12px");
    await capturer(page, "hud-erreur-notice", false);

    // macOS without the automatic paste: the text waits on the clipboard.
    await emettre(page, "hud-state", hud({ state: "copied" }));
    await expect(page.getByText("Texte copié", { exact: true })).toBeVisible();
    await expect(page.locator('[data-hud="detail"]')).toContainText("⌘V");
    await capturer(page, "hud-copie", false);

    // Without an explanation, the notice's own detail comes second.
    await emettre(
      page,
      "hud-state",
      hud(
        {
          state: "error",
          message: "Fichier non transcrit. essai.wav",
          notice: {
            code: "FileTranscriptionFailed",
            level: "error",
            source: "dictation",
            detail: "essai.wav",
          },
        },
        { mode_name: null },
      ),
    );
    await expect(
      page.getByText("Fichier non transcrit", { exact: true }),
    ).toBeVisible();
    await expect(page.locator('[data-hud="detail"]')).toContainText(
      "Le fichier n’a pas été transcrit",
    );
  });

  test("huit modes : la liste défile, la bulle reste dans la fenêtre (audit HV-02)", async ({
    page,
  }) => {
    await ouvrir(page, "hud");
    const noms = [
      "Voix brute",
      "Nettoyage",
      "Message",
      "Courriel",
      "Note",
      "Consigne",
      "Compte rendu",
      "Traduction",
    ];
    await emettre(page, "modes-changed", {
      modes: noms.map((name, i) => ({
        id: idMode(i + 1),
        name,
        icon: "text",
        tint: "blue",
        processing: "cleanup",
        instructions: "",
        apps: [],
        context: [],
        shortcut: null,
      })),
      active_id: idMode(1),
    });
    await emettre(
      page,
      "hud-state",
      hud(
        { state: "listening", locked: false },
        {
          mode_name: "Traduction",
          mode_id: idMode(8),
          mode_list: true,
          listening_since_ms: Date.now() - 4000,
        },
      ),
    );
    await expect(page.locator("[aria-current]")).toContainText("Traduction");
    const fenetre = page.viewportSize()?.height ?? 0;
    const bulle = await page
      .locator('[data-fenetre="hud"]')
      .evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
    expect(bulle.top).toBeGreaterThanOrEqual(0);
    expect(bulle.bottom).toBeLessThanOrEqual(fenetre);
    await expect(page.getByRole("meter")).toBeInViewport({ ratio: 1 });
    // The chosen mode, the last one, is scrolled into sight.
    await expect(page.locator("[aria-current]")).toBeInViewport({ ratio: 1 });
    const liste = page.locator('[data-hud="modes"]');
    const { defile, visibleChoisi } = await liste.evaluate((l) => {
      const choisi = l.querySelector<HTMLElement>("[aria-current]");
      const b = l.getBoundingClientRect();
      const c = choisi?.getBoundingClientRect();
      return {
        defile: l.scrollHeight > l.clientHeight,
        visibleChoisi:
          !!c && c.top >= b.top - 0.5 && c.bottom <= b.bottom + 0.5,
      };
    });
    expect(defile).toBe(true);
    expect(visibleChoisi).toBe(true);
    // The mode chip and the hint are useful text: 12 px (audit HV-04).
    const consigne = page.getByText(/mode suivant, relâchez/);
    expect(await consigne.evaluate((e) => getComputedStyle(e).fontSize)).toBe(
      "12px",
    );
    await capturer(page, "hud-huit-modes", false);
  });

  test.describe("mouvement permis", () => {
    test.use({ reducedMotion: "no-preference" });
    test("l'onde traverse la jauge", async ({ page }) => {
      await ouvrir(page, "hud");
      const pixels = page.getByRole("meter").locator("canvas");
      await expect(pixels).toBeVisible();
      for (const level of [0.2, 0.9, 0.5, 1, 0.3])
        await emettre(page, "hud-level", { level });
      await expect(page.getByRole("meter")).toHaveAttribute(
        "aria-valuenow",
        "30",
      );
      // A repeated level moves the sample history in normal motion.
      const picture = () =>
        pixels.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
      const wave = await picture();
      await emettre(page, "hud-level", { level: 0.3 });
      await expect.poll(picture).not.toBe(wave);
      await capturer(page, "hud-onde", false);
    });
  });
});

// ---------------------------------------------------------------- pastille

const pastille = (shape: unknown, extra: Record<string, unknown> = {}) => ({
  shape,
  elapsed_secs: 767,
  mic_level: 0.42,
  others_level: 0.7,
  notebook_open: false,
  collapsed: false,
  ...extra,
});

const FORMES: {
  nom: string;
  shape: unknown;
  extra?: Record<string, unknown>;
  texte: string;
  ambre: boolean;
}[] = [
  {
    nom: "enregistre",
    shape: { shape: "recording" },
    texte: "12:47",
    ambre: true,
  },
  {
    nom: "depart",
    shape: { shape: "starting" },
    extra: { elapsed_secs: 3 },
    texte: "Prévenez les personnes présentes",
    ambre: true,
  },
  { nom: "pause", shape: { shape: "paused" }, texte: "En pause", ambre: false },
  {
    nom: "repere",
    shape: { shape: "marker", position: "12:47" },
    texte: "Repère à 12:47",
    ambre: true,
  },
  {
    nom: "muette",
    shape: { shape: "silent", track: "Autres" },
    texte: "Autres : aucun son reçu",
    ambre: true,
  },
  {
    nom: "fin",
    shape: { shape: "ending", app_name: "Visio", seconds_left: 42 },
    texte: "arrêt dans 42 s",
    ambre: true,
  },
  {
    nom: "repliee",
    shape: { shape: "recording" },
    extra: { collapsed: true },
    texte: "12:47",
    ambre: true,
  },
  {
    nom: "proposee",
    shape: { shape: "proposed", app: { id: "visio.exe", name: "Visio" } },
    texte: "Visio utilise le micro",
    ambre: false,
  },
  {
    nom: "preparation",
    shape: {
      shape: "preparing",
      step: { state: "transcribing", track: "Moi", percent: 42 },
    },
    texte: "Transcription 42 %",
    ambre: false,
  },
  {
    nom: "compte-rendu",
    shape: {
      shape: "preparing",
      step: { state: "summarizing", step: 1, total: 3 },
    },
    texte: "Compte rendu…",
    ambre: false,
  },
  {
    nom: "pret",
    shape: {
      shape: "ready",
      meeting_id: "2026-11-26-point-hebdo",
      title: "Point hebdomadaire",
    },
    texte: "Point hebdomadaire",
    ambre: false,
  },
  {
    nom: "a-transcrire",
    shape: { shape: "to_transcribe", job_id: "2026-11-26_10-00-00" },
    texte: "Enregistrement terminé",
    ambre: false,
  },
  {
    nom: "echec",
    shape: {
      shape: "failed",
      message: "No text model is ready: none is chosen",
      openable: true,
      code: "no_text_model",
    },
    // The code in the app's words, never Rust's English (audit ET1).
    texte: "Aucun modèle de texte n’est prêt",
    ambre: false,
  },
  {
    nom: "sans-modele",
    shape: {
      shape: "failed",
      message: "No transcription model is chosen",
      openable: false,
      code: "no_transcription_model",
    },
    texte: "Aucun modèle de transcription",
    ambre: false,
  },
];

test.describe("pastille", () => {
  for (const { nom, shape, extra, texte, ambre } of FORMES) {
    test(`forme ${nom}`, async ({ page }) => {
      await ouvrir(page, "pastille");
      await emettre(page, "pastille-state", pastille(shape, extra));
      await expect(page.locator('[data-fenetre="pastille"]')).toContainText(
        texte,
      );
      const largeur = await page
        .locator('[data-fenetre="pastille"]')
        .evaluate((e) => e.getBoundingClientRect().width);
      expect(largeur).toBeLessThanOrEqual(560);
      await capturer(page, `pastille-${nom}`, ambre);
    });
  }

  test("commandes pendant l'enregistrement, au clavier", async ({ page }) => {
    await ouvrir(page, "pastille");
    await expect(
      page.getByRole("button", { name: "Poser un repère" }),
    ).toHaveCount(0);
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "Ouvrir le carnet" }),
    ).toBeFocused();
    for (const nom of ["Poser un repère", "Pause", "Arrêter"]) {
      await expect(page.getByRole("button", { name: nom })).toBeVisible();
    }
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "Poser un repère" }),
    ).toBeFocused();
    await capturer(page, "pastille-ouverte", true);
    await emettre(page, "pastille-state", pastille({ shape: "paused" }));
    await expect(
      page.getByRole("button", { name: "Poser un repère" }),
    ).toBeDisabled();
    await expect(page.getByRole("button", { name: "Reprendre" })).toBeVisible();
    expect(await commandesSansFixture(page)).toEqual([]);
  });

  test("le son reprend la jauge de la dictée sur chaque piste, le bouton garde son micro", async ({
    page,
  }) => {
    await ouvrir(page, "pastille");
    await emettre(page, "pastille-state", pastille({ shape: "recording" }));
    const puce = page.locator("[data-puce]");
    await expect(puce.locator("[data-jauge]")).toHaveCount(0);
    await expect(puce.locator("svg")).toHaveCount(2);
    // The cursor over a window that is never the key one (a Mac's AppKit).
    await emettre(page, "pastille-hover", { inside: true });
    const moi = page.getByRole("meter", { name: /Moi/ });
    await expect(page.getByRole("meter")).toHaveCount(2);
    await expect(moi).toHaveAttribute("aria-valuenow", "42");
    const jauge = moi.locator("canvas");
    const image = () =>
      jauge.evaluate((c) => (c as HTMLCanvasElement).toDataURL());
    const avant = await image();
    await emettre(page, "meeting-levels", { mic: 0.1, others: 0.05 });
    await expect(moi).toHaveAttribute("aria-valuenow", "10");
    await expect.poll(image).not.toBe(avant);
    await emettre(page, "pastille-hover", { inside: false });
    await expect(page.getByRole("meter")).toHaveCount(0);
  });

  test("tirée par un bouton, la pastille se déplace sans l'actionner", async ({
    page,
  }) => {
    await ouvrir(page, "pastille");
    await emettre(page, "pastille-state", pastille({ shape: "recording" }));
    await page.evaluate(() => {
      const w = window as unknown as {
        __TAURI_INTERNALS__: { invoke: (...a: unknown[]) => unknown };
        appels: string[];
      };
      w.appels = [];
      const invoke = w.__TAURI_INTERNALS__.invoke;
      w.__TAURI_INTERNALS__.invoke = (...a) => {
        w.appels.push(String(a[0]));
        return invoke(...a);
      };
    });
    const appels = () =>
      page.evaluate(() =>
        (window as unknown as { appels: string[] }).appels.filter((c) =>
          ["drag_pastille", "open_window"].includes(c),
        ),
      );
    const cadre = await page.locator("[data-puce]").boundingBox();
    if (!cadre) throw new Error("no button");
    const [x, y] = [cadre.x + 20, cadre.y + 20];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 2, y + 1);
    expect(await appels()).toEqual([]);
    await page.mouse.move(x + 10, y + 12, { steps: 4 });
    await page.mouse.up();
    await expect.poll(appels).toEqual(["drag_pastille"]);
    // Pressed and let go in place: a click again.
    await page.mouse.click(x, y);
    await expect.poll(appels).toEqual(["drag_pastille", "open_window"]);
  });

  test("un échec de commande se dit sur la pastille", async ({ page }) => {
    await ouvrir(page, "pastille");
    await emettre(
      page,
      "pastille-state",
      pastille({ shape: "proposed", app: { id: "visio.exe", name: "Visio" } }),
    );
    await page.getByRole("button", { name: "Jamais" }).click();
    await expect(
      page.getByText("Pas encore disponible dans cette version."),
    ).toBeVisible();
    await capturer(page, "pastille-erreur", false);
    await page.getByRole("button", { name: "Écarter l’alerte" }).click();
    await expect(page.getByText("Visio utilise le micro")).toBeVisible();
  });
});

// ---------------------------------------------------------------- carnet

test.describe("carnet", () => {
  test("notes et repères, Entrée ajoute une ligne horodatée", async ({
    page,
  }) => {
    await ouvrir(page, "carnet");
    await page.getByRole("tab", { name: "Notes et repères · 3" }).click();
    const lignes = page
      .getByRole("list", { name: "Notes et repères" })
      .locator("li[data-ligne]");
    await expect(lignes).toHaveCount(3);
    await expect(lignes.nth(1)).toContainText("Repère");
    const champ = page.getByRole("textbox", { name: "Note" });
    await champ.focus();
    await capturer(page, "carnet-notes", true);

    await champ.press("Enter");
    await expect(lignes).toHaveCount(3);
    await champ.fill("Envoyer le compte rendu aux participants");
    await champ.press("Enter");
    await expect(lignes).toHaveCount(4);
    await expect(lignes.last()).toContainText("12:47");
    await expect(champ).toHaveValue("");
    expect(await commandesSansFixture(page)).toEqual([]);
  });

  test("en direct : Moi et Autres, avec les notes à leur moment", async ({
    page,
  }) => {
    await ouvrir(page, "carnet");
    await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused();
    await expect(page.getByRole("tab", { name: "En direct" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const fil = page
      .getByRole("list", { name: "En direct" })
      .locator("li[data-ligne]");
    // Four things said, three notes and markers, in the recording's order.
    await expect(fil).toHaveCount(7);
    await expect(fil.nth(0)).toContainText("Autres");
    await expect(fil.nth(0)).toContainText("0:52");
    await expect(fil.nth(1)).toContainText("Moi");
    await expect(fil.nth(2)).toContainText("Tour de table rapide");
    await expect(fil.nth(4)).toContainText("Repère");
    await expect(
      page.getByText("Transcription en cours, environ 10 s de décalage"),
    ).toBeVisible();
    await capturer(page, "carnet-direct", true);

    // A new sentence, sent alone after the four there; nothing pending
    // any more.
    await emettre(page, "live-transcript", {
      first: 4,
      lines: [
        {
          id: 4,
          track: "Moi",
          start_ms: 700_000,
          end_ms: 703_000,
          text: "On se revoit jeudi.",
        },
      ],
      pending: [],
      behind: false,
      running: true,
      failed: false,
    });
    await expect(page.getByText("On se revoit jeudi.")).toBeVisible();
    await expect(page.locator("[data-attente]")).toHaveCount(0);
    await expect(fil).toHaveCount(8);

    // A failure: said, the lines and the notes stay.
    await emettre(page, "live-transcript", {
      first: 5,
      lines: [],
      pending: [],
      behind: false,
      running: false,
      failed: true,
    });
    await expect(page.getByText("Le direct s’est arrêté.")).toBeVisible();
    await expect(fil).toHaveCount(8);
    expect(await commandesSansFixture(page)).toEqual([]);
  });

  test("sans le direct : le carnet des notes seul", async ({ page }) => {
    await ouvrir(page, "carnet");
    // The setting, turned off during the meeting: the live transcript
    // started with the meeting keeps its tab and what it wrote.
    await page.evaluate(async () => {
      const ipc = (
        window as unknown as {
          __TAURI_INTERNALS__: {
            invoke: (c: string) => Promise<{ meeting: object }>;
          };
        }
      ).__TAURI_INTERNALS__;
      const settings = await ipc.invoke("get_klythi_settings");
      window.klythiMock?.emit("klythi-settings-changed", {
        settings: {
          ...settings,
          meeting: { ...settings.meeting, live_transcript: false },
        },
      });
    });
    await expect(page.getByRole("tab", { name: "En direct" })).toBeVisible();
    // A meeting without one (off when it started): the notes alone.
    await emettre(page, "live-transcript", {
      first: 0,
      lines: [],
      pending: [],
      behind: false,
      running: false,
      failed: false,
    });
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Notes et repères" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "Notes et repères" })
        .locator("li[data-ligne]"),
    ).toHaveCount(3);
  });

  test("vide : l'invite", async ({ page }) => {
    await ouvrir(page, "carnet");
    await page.getByRole("tab", { name: "Notes et repères · 3" }).click();
    await emettre(page, "notebook-changed", { lines: [] });
    await expect(page.getByText("Tapez une note, puis Entrée")).toBeVisible();
    // The amber dot in the header says the recording runs.
    await capturer(page, "carnet-vide", true);
  });
});

// ---------------------------------------------------------------- panneau

test.describe("panneau", () => {
  test("suit la langue changée ailleurs, sans redémarrer", async ({ page }) => {
    await ouvrir(page, "panneau");
    await emettre(
      page,
      "hud-state",
      hud({ state: "hidden" }, { mode_name: null }),
    );
    await expect(page.getByText("Prêt à dicter en français.")).toBeVisible();
    await invoquer(page, "change_selected_language_setting", {
      language: "en",
    });
    await expect(page.getByText("Prêt à dicter en anglais.")).toBeVisible();
    expect(await commandesSansFixture(page)).toEqual([]);
  });

  test("au repos, modes et dernière dictée", async ({ page }) => {
    await ouvrir(page, "panneau");
    await emettre(
      page,
      "hud-state",
      hud({ state: "hidden" }, { mode_name: null }),
    );
    await expect(page.getByText("Prêt à dicter en français.")).toBeVisible();
    await expect(page.getByText("Maintenir Ctrl+Espace")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Mode\s*Voix brute/ }),
    ).toBeVisible();
    await expect(page.getByText("Penser à arroser les plantes")).toBeVisible();
    // One status line, one dot.
    await expect(page.locator("[data-point]")).toHaveCount(1);
    await page
      .locator('[data-fenetre="panneau"]')
      .screenshot({ path: `${DOSSIER}/fenetre-panneau-repos.png` });
    expect(await rouges(page)).toEqual([]);
    expect(await ambres(page)).toEqual([]);
    const hauteur = await page
      .locator('[data-fenetre="panneau"]')
      .evaluate((e) => e.getBoundingClientRect().height);
    console.log(`panneau au repos : ${Math.round(hauteur)} px de haut`);

    const ligne = page
      .locator('[aria-labelledby="panneau-dernieres"] li')
      .first();
    await ligne.hover();
    await ligne.getByRole("button", { name: "Copier" }).click();
    await expect(ligne.getByRole("button", { name: "Copié" })).toBeVisible();
    await page.getByRole("button", { name: /Mode\s*Voix brute/ }).click();
    await page.getByRole("menuitem", { name: "Courriel" }).click();
    await expect(
      page.getByRole("button", { name: /Mode\s*Courriel/ }),
    ).toBeVisible();
    expect(await commandesSansFixture(page)).toEqual([]);
  });

  test("réunion en cours, écoute", async ({ page }) => {
    await ouvrir(page, "panneau");
    await emettre(page, "meetings-state", {
      recording: {
        title: "",
        elapsed_secs: 767,
        tracks: [],
        missing: [],
        paused: false,
      },
      jobs: [],
      revision: 2,
    });
    await emettre(
      page,
      "hud-state",
      hud(
        { state: "listening", locked: false },
        { listening_since_ms: Date.now() },
      ),
    );
    await expect(
      page.getByRole("button", { name: "Arrêter l’enregistrement" }),
    ).toBeVisible();
    await expect(page.getByText("12:47")).toBeVisible();
    // The dictation takes the one status line; the meeting keeps its clock.
    await expect(page.getByText("Écoute…")).toBeVisible();
    await expect(page.locator("[data-point]")).toHaveCount(1);
    await page
      .locator('[data-fenetre="panneau"]')
      .screenshot({ path: `${DOSSIER}/fenetre-panneau-reunion-ecoute.png` });
    await emettre(
      page,
      "hud-state",
      hud({ state: "hidden" }, { mode_name: null }),
    );
    await expect(page.getByText("Réunion en cours")).toBeVisible();
    await page
      .locator('[data-fenetre="panneau"]')
      .screenshot({ path: `${DOSSIER}/fenetre-panneau-reunion.png` });
    expect((await ambres(page)).length).toBeGreaterThan(0);
    expect(await rouges(page)).toEqual([]);

    // Quitting during a recording asks first (audit U16).
    await page.getByRole("button", { name: "Quitter Klythi" }).click();
    await expect(page.getByText(/Une réunion s’enregistre/)).toBeVisible();
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(page.getByText(/Une réunion s’enregistre/)).toHaveCount(0);
  });

  test("erreur de la dictée", async ({ page }) => {
    await ouvrir(page, "panneau");
    await emettre(
      page,
      "hud-state",
      hud({ state: "error", message: "Micro perdu. Rebranchez-le." }),
    );
    await expect(page.getByText("Micro perdu.", { exact: true })).toBeVisible();
    await page
      .locator('[data-fenetre="panneau"]')
      .screenshot({ path: `${DOSSIER}/fenetre-panneau-erreur.png` });
    expect(await ambres(page)).toEqual([]);
  });

  test("au repos, la ligne suit le moteur de dictée", async ({ page }) => {
    await ouvrir(page, "panneau");
    await emettre(
      page,
      "hud-state",
      hud({ state: "hidden" }, { mode_name: null, mode_id: null }),
    );
    const etats: [unknown, string, string][] = [
      [{ state: "missing" }, "Aucun modèle de transcription.", "missing"],
      [{ state: "loading" }, "Dictée en préparation…", "loading"],
      [{ state: "busy" }, "Transcription en cours…", "busy"],
      [
        { state: "failed", message: "Failed to load the model file" },
        "Le modèle de transcription n’a pas pu se charger.",
        "failed",
      ],
      [{ state: "ready" }, "Prêt à dicter en français.", "ready"],
    ];
    for (const [status, texte, point] of etats) {
      await emettre(page, "engine-state", { status, model_name: null });
      await expect(page.getByText(texte)).toBeVisible();
      await expect(page.locator("[data-point]")).toHaveAttribute(
        "data-point",
        point,
      );
    }
    // While listening, the dictation's own state wins.
    await emettre(page, "engine-state", {
      status: { state: "missing" },
      model_name: null,
    });
    await emettre(
      page,
      "hud-state",
      hud(
        { state: "listening", locked: false },
        { listening_since_ms: Date.now() },
      ),
    );
    await expect(page.getByText("Écoute…")).toBeVisible();
  });

  test("le menu Plus s'ouvre au-dessus, dans la fenêtre", async ({ page }) => {
    // The window's real size (PANNEAU_SIZE): under the foot there is no room.
    await page.setViewportSize({ width: 308, height: 434 });
    await page.goto("/?fenetre=panneau&plateforme=macos");
    await expect(page.locator('[data-fenetre="panneau"]')).toBeVisible();
    await page.waitForLoadState("networkidle");
    const bouton = page.getByRole("button", { name: "Plus" });
    await bouton.click();
    const menu = await page.getByRole("menu").boundingBox();
    const pied = await bouton.boundingBox();
    expect(menu && pied && menu.y + menu.height <= pied.y).toBe(true);
    expect(menu && menu.y >= 0).toBe(true);
  });

  test("le menu Plus reste dans la largeur du panneau", async ({ page }) => {
    await page.setViewportSize({ width: 308, height: 434 });
    await page.goto("/?fenetre=panneau&plateforme=macos");
    await expect(page.locator('[data-fenetre="panneau"]')).toBeVisible();
    await page.waitForLoadState("networkidle");
    // The longest model name of the Mac, in French.
    await emettre(page, "engine-state", {
      status: { state: "ready" },
      model_name: "Reconnaissance vocale de macOS",
    });
    await page.getByRole("button", { name: "Plus" }).click();
    const menu = await page.getByRole("menu").boundingBox();
    expect(menu && menu.x >= 0 && menu.x + menu.width <= 308).toBe(true);
    await expect(
      page.getByRole("menuitem", { name: /Reconnaissance vocale de macOS/ }),
    ).toBeVisible();
    await page.screenshot({ path: `${DOSSIER}/fenetre-panneau-plus.png` });
  });

  test("le menu des modes coupe sa liste au milieu d'une entrée", async ({
    page,
  }) => {
    // Short enough for the list of modes to scroll (audit U26).
    await page.setViewportSize({ width: 308, height: 330 });
    await page.goto("/?fenetre=panneau&plateforme=macos");
    await expect(page.locator('[data-fenetre="panneau"]')).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /^Mode / }).click();
    const coupe = await page.getByRole("menu").evaluate(async (menu) => {
      // The popover scales in. Compare layout and viewport bounds at 1:1.
      await Promise.all(menu.getAnimations().map((a) => a.finished));
      if (menu.scrollHeight <= menu.clientHeight) return null;
      const bas = menu.getBoundingClientRect().top + menu.clientHeight;
      const entree = Array.from(
        menu.querySelectorAll<HTMLElement>('[role="menuitem"]'),
      )
        .map((e) => e.getBoundingClientRect())
        .find((r) => r.top < bas && r.bottom > bas);
      return entree ? (bas - entree.top) / entree.height : null;
    });
    // Half an entry shows there is more, never a sliver of it.
    expect(coupe).not.toBeNull();
    expect(coupe).toBeGreaterThan(0.35);
    expect(coupe).toBeLessThan(0.65);
  });

  test("alertes en tête : notices et Secure Input", async ({ page }) => {
    await page.setViewportSize(TAILLES.panneau);
    await page.goto("/?fenetre=panneau&plateforme=macos");
    await expect(page.locator('[data-fenetre="panneau"]')).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await emettre(page, "notices-changed", {
      notices: [
        {
          code: "TranscriptionFailed",
          level: "error",
          source: "dictation",
          detail: null,
        },
      ],
      raised: null,
    });
    await emettre(page, "secure-input-changed", {
      enabled: true,
      sustained: true,
      culprit_pid: 42,
      culprit_name: "Terminal",
      fallback_active: true,
      covered_bindings: [],
      degraded_bindings: [],
      uncovered_bindings: ["transcribe"],
      recorder_blocked: false,
    });
    const alertes = page.getByRole("region", { name: "Alertes" });
    await expect(alertes.getByRole("alert")).toHaveCount(2);
    await expect(
      alertes.getByText("Terminal bloque peut-être 1 raccourci"),
    ).toBeVisible();
    await expect(alertes.getByText("Transcription impossible")).toBeVisible();
    await expect(alertes.getByRole("button", { name: "Voir" })).toBeVisible();
    // Still one status dot: the alerts carry a glyph, not a dot.
    await expect(page.locator("[data-point]")).toHaveCount(1);
    await page
      .locator('[data-fenetre="panneau"]')
      .screenshot({ path: `${DOSSIER}/fenetre-panneau-alertes.png` });
    await alertes.getByRole("button", { name: "Écarter l’alerte" }).click();
    await expect(page.getByText("Transcription impossible")).toHaveCount(0);
    await expect(alertes.getByRole("alert")).toHaveCount(1);
  });
});

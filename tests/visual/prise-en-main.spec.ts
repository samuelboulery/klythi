import { expect, test, type Page } from "@playwright/test";
import { attendreStable, commandesSansFixture } from "./outils";

const DOSSIER = "test-results/captures/prise-en-main";

const titre = (page: Page, nom: string) =>
  page.getByRole("heading", { level: 1, name: nom });

const capturer = async (page: Page, nom: string) => {
  await attendreStable(page);
  await page.screenshot({ path: `${DOSSIER}/${nom}.png` });
};

const emettre = (page: Page, evenement: string, contenu: unknown) =>
  page.evaluate(([e, c]) => window.klythiMock?.emit(e as string, c), [
    evenement,
    contenu,
  ] as const);

/** Rust wrote a dictation in the app in front, whatever the paste method. */
const ECRITE = { outcome: "typed", audio_seconds: 3, wait_seconds: 0.4 };

test("premier lancement, Windows : le parcours de bout en bout", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  await expect(titre(page, "Vous parlez. Klythi écrit.")).toBeVisible();
  await expect(page).toHaveTitle("Bienvenue, Klythi");
  await expect(
    page.getByRole("button", {
      name: "Par défaut, tout reste sur cet ordinateur",
    }),
  ).toBeVisible();
  await capturer(page, "1-bienvenue");
  const commencer = page.getByRole("button", { name: "Commencer" });
  await expect(commencer).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(titre(page, "Choisissez qui vous écoute")).toBeVisible();
  // Windows asks for no permission: no such step.
  await expect(page.getByRole("button", { name: /Autorisations/ })).toHaveCount(
    0,
  );
  const continuer = page.getByRole("button", { name: "Continuer" });
  await expect(continuer).toBeDisabled();
  await expect(page.getByText("Terminer plus tard")).toHaveCount(0);
  // One card per use, the measurements that tell them apart.
  const precis = page.getByRole("radio", { name: /Précis et rapide/ });
  await expect(precis).not.toBeChecked();
  await expect(page.getByText("Parakeet Ultra", { exact: true })).toBeVisible();
  await expect(page.getByText("1 mot sur 21")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Léger/ })).toBeVisible();
  await expect(
    page.getByRole("radio", { name: /Toutes les langues/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Comment choisir ?" }).click();
  await expect(
    page.getByRole("row", { name: /^Parakeet Ultra 5\smin 3\smin$/ }),
  ).toBeVisible();
  await capturer(page, "2-modele");
  await precis.check();
  await expect(precis).toBeChecked();
  // The card only selects: the download waits for the button that says so.
  await expect(page.getByText(/^Téléchargement de /)).toHaveCount(0);
  const telecharger = page.getByRole("button", {
    name: "Télécharger et continuer",
  });
  await expect(telecharger).toBeEnabled();
  await telecharger.click();

  await expect(titre(page, "Une touche pour parler, partout")).toBeVisible();
  // Leaving early says where to come back.
  await expect(
    page.getByRole("button", { name: "Terminer plus tard" }),
  ).toHaveAccessibleDescription(
    "Pour reprendre plus tard : Réglages, À propos, Prise en main.",
  );
  await page.getByText("Deux appuis", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /^Deux appuis/ })).toBeChecked();
  await capturer(page, "3-raccourci");
  await continuer.click();

  await expect(titre(page, "Dites quelque chose")).toBeVisible();
  const champ = page.getByRole("textbox", { name: "Le texte s’écrit ici" });
  await expect(champ).toBeFocused();
  await capturer(page, "4-dictee");
  // Typed by hand is not dictated (UX-PE23), and holds nobody.
  await champ.fill("Tapé");
  await expect(page.getByRole("button", { name: "Passer" })).toBeVisible();
  await expect(continuer).toBeEnabled();
  await expect(page.getByText("Première dictée réussie.")).toHaveCount(0);
  // What Klythi writes lands in the box: the step counts it as done.
  await emettre(page, "recording-state-event", { phase: "started" });
  await champ.fill("Un essai de dictée.");
  await expect(page.getByText("Première dictée réussie.")).toHaveCount(0);
  await emettre(page, "transcription-complete-event", ECRITE);
  await expect(page.getByText("Première dictée réussie.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Passer" })).toHaveCount(0);
  await continuer.click();

  await expect(
    titre(page, "La même phrase, six façons de l’écrire"),
  ).toBeVisible();
  await page.getByRole("radio", { name: "Courriel" }).click();
  await expect(
    page.getByText("Pourriez-vous prévenir l’équipe ?"),
  ).toBeVisible();
  await capturer(page, "5-modes");
  await continuer.click();

  await expect(titre(page, "Vos visios, prises en notes")).toBeVisible();
  await capturer(page, "6-reunions");
  await continuer.click();

  await expect(titre(page, "Klythi est réglé")).toBeVisible();
  await expect(page.getByText("Réussie")).toBeVisible();
  await capturer(page, "7-pret");
  await page.getByRole("button", { name: "Ouvrir Klythi" }).click();
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("premier lancement : la dernière carte cliquée est choisie à la fin de son téléchargement", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(titre(page, "Choisissez qui vous écoute")).toBeVisible();
  // The ids the cards download, as Rust would hear them.
  await page.evaluate(() => {
    const w = window as unknown as {
      __TAURI_INTERNALS__: {
        invoke: (c: string, a?: { modelId?: string }) => Promise<unknown>;
      };
      telecharges: string[];
    };
    const invoke = w.__TAURI_INTERNALS__.invoke.bind(w.__TAURI_INTERNALS__);
    w.telecharges = [];
    w.__TAURI_INTERNALS__.invoke = (c, a) => {
      if (c === "download_model" && a?.modelId) w.telecharges.push(a.modelId);
      return invoke(c, a);
    };
  });
  const finir = (n: number) =>
    page.evaluate((i) => {
      const id = (window as unknown as { telecharges: string[] }).telecharges[
        i
      ];
      return window.klythiMock?.emit("model-download-complete", id);
    }, n);
  const leger = page.getByRole("radio", { name: /Léger/ });
  const precis = page.getByRole("radio", { name: /Précis et rapide/ });
  // Léger downloaded first: Rust chooses it, none being chosen.
  await leger.check();
  await finir(0);
  await expect(leger).toBeChecked();
  // Then Précis: chosen at the end of its download, not left to Léger.
  await precis.check();
  await finir(1);
  await expect(precis).toBeChecked();
  await expect(leger).not.toBeChecked();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("premier lancement : une étape finie se revoit depuis le rail", async ({
  page,
}) => {
  await page.goto("/?priseenmain");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(titre(page, "Choisissez qui vous écoute")).toBeVisible();
  await page.getByRole("button", { name: "Bienvenue, faite" }).click();
  await expect(titre(page, "Vous parlez. Klythi écrit.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Commencer" })).toBeFocused();
  await page.keyboard.press("Enter");
  // A step not reached yet cannot be jumped to.
  await expect(page.getByRole("button", { name: /Modes/ })).toBeDisabled();
});

test("bienvenue, la dictée simulée partage la barre, sans demander d’autorisation", async ({
  page,
}) => {
  await page.goto(
    "/?plateforme=macos&priseenmain&premiermodele&autorisations=manquantes",
  );
  const demo = page.getByRole("button", { name: "Voir un exemple" });
  const start = page.getByRole("button", { name: "Commencer" });
  await expect(demo).toBeVisible();
  expect((await demo.boundingBox())!.x).toBeLessThan(
    (await start.boundingBox())!.x,
  );
  await demo.click();
  await expect(
    page.getByText("Dictée simulée · Micro désactivé"),
  ).toBeVisible();
  await expect(page.locator('[role="timer"]')).toHaveText("0:03");
  await expect(page.locator('[role="meter"] canvas')).toBeVisible();
  await expect(titre(page, "On déjeune ensemble jeudi ?")).toBeVisible();
  const privacy = page.getByRole("button", {
    name: "Par défaut, tout reste sur ce Mac",
  });
  await privacy.click();
  await expect(page.getByRole("dialog")).toContainText("Ollama");
  await page.keyboard.press("Escape");
  await expect(privacy).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Fermer l’exemple" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(demo).toBeVisible();
  await expect(page.locator('[role="timer"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Lancer la dictée simulée" }).click();
  await start.click();
  await expect(
    titre(page, "Les autorisations, une fois pour toutes"),
  ).toBeFocused();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("la démo ne déplace pas les actions pendant la frappe et peut être rejouée", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?priseenmain&premiermodele");
  const demo = page.getByRole("button", { name: "Voir un exemple" });
  await demo.click();
  const start = page.getByRole("button", { name: "Commencer" });
  const before = await start.boundingBox();
  const timer = page.locator('[role="timer"]');
  await expect(timer).toHaveText("0:03", { timeout: 8000 });
  await expect(
    page.getByRole("heading", { level: 1 }).locator('[aria-hidden="true"]'),
  ).toHaveText("On déjeune ensemble jeudi ?");
  expect(await start.boundingBox()).toEqual(before);
  await page.getByRole("button", { name: "Rejouer la dictée simulée" }).click();
  await expect(timer).toHaveText("0:00");
  await page.getByRole("button", { name: "Fermer l’exemple" }).click();
  await expect(demo).toBeVisible();
});
test("premier lancement : la langue se choisit avant de commencer", async ({
  page,
}) => {
  await page.goto("/?priseenmain");
  await page
    .getByRole("combobox", { name: "Langue de l’interface" })
    .selectOption("en");
  await expect(titre(page, "You speak. Klythi writes.")).toBeVisible();
  await expect(page).toHaveTitle("Welcome, Klythi");
  await expect(
    page.getByRole("combobox", { name: "Interface language" }),
  ).toHaveValue("en");
});

test("premier lancement, macOS : les autorisations après la bienvenue", async ({
  page,
}) => {
  await page.goto("/?priseenmain&plateforme=macos&autorisations=manquantes");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(
    titre(page, "Les autorisations, une fois pour toutes"),
  ).toBeVisible();
  const continuer = page.getByRole("button", { name: "Continuer" });
  await expect(continuer).toBeDisabled();
  await page
    .getByRole("group", { name: "Micro" })
    .getByRole("button", { name: "Autoriser…" })
    .click();
  await page
    .getByRole("group", { name: "Collage automatique" })
    .getByRole("button", { name: "Autoriser…" })
    .click();
  await expect(continuer).toBeEnabled();
  await capturer(page, "macos-autorisations");
  await continuer.click();
  await expect(titre(page, "Choisissez qui vous écoute")).toBeVisible();
  // The macOS recognition is offered last: nothing to download.
  await expect(
    page.getByRole("radio", { name: /Intégré à macOS/ }),
  ).toBeVisible();
  await capturer(page, "macos-modele");
});

test("déjà installé : l'invitation ouvre le parcours au raccourci", async ({
  page,
}) => {
  await page.goto("/?invitation");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  // An invitation, not an alert: read politely, no warning triangle.
  await expect(
    page.getByRole("status").filter({
      hasText: "Nouveau : la prise en main en deux minutes",
    }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await capturer(page, "invitation");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(titre(page, "Une touche pour parler, partout")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(5);
  await page.getByRole("button", { name: "Terminer plus tard" }).click();
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  // Answered once: the strip is gone.
  await expect(
    page.getByText("Nouveau : la prise en main", { exact: false }),
  ).toHaveCount(0);
});

test("Réglages, À propos : revoir la prise en main", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "À propos" }).click();
  await page.getByRole("button", { name: /^Prise en main/ }).click();
  await expect(titre(page, "Une touche pour parler, partout")).toBeVisible();
});

test("premier lancement : sans modèle, la fin le dit et le rail montre les étapes passées", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(titre(page, "Choisissez qui vous écoute")).toBeVisible();
  const passer = page.getByRole("button", { name: "Passer" });
  await passer.click();
  await expect(titre(page, "Une touche pour parler, partout")).toBeVisible();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(titre(page, "Dites quelque chose")).toBeVisible();
  await passer.click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();

  await expect(titre(page, "Il manque un modèle pour dicter")).toBeVisible();
  await expect(titre(page, "Klythi est réglé")).toHaveCount(0);
  // Skipped is not done, for the eye and for screen readers.
  await expect(
    page.getByRole("button", { name: "Modèle, passée" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Première dictée, passée" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Raccourci, faite" }),
  ).toBeVisible();
  await capturer(page, "pret-sans-modele");

  // The row leads to the model step, and Continue back to the end.
  await page.getByRole("button", { name: "Choisir un modèle" }).click();
  await expect(titre(page, "Choisissez qui vous écoute")).toBeVisible();
  await page.getByRole("radio", { name: /Précis et rapide/ }).check();
  await page.getByRole("button", { name: "Télécharger et continuer" }).click();
  await expect(titre(page, "Klythi est réglé")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Modèle, faite" }),
  ).toBeVisible();
});

test("après l’accueil, le titre reste aligné d’une étape à l’autre", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  const hauts: number[] = [];
  const noter = async () => {
    const h1 = page.getByRole("heading", { level: 1 });
    await attendreStable(page);
    const boite = await h1.boundingBox();
    hauts.push(Math.round(boite?.y ?? -1));
  };
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(titre(page, "Choisissez qui vous écoute")).toBeVisible();
  await noter();
  await page.getByRole("radio", { name: /Précis et rapide/ }).check();
  await page.getByRole("button", { name: "Télécharger et continuer" }).click();
  for (const nom of [
    "Une touche pour parler, partout",
    "Dites quelque chose",
    "La même phrase, six façons de l’écrire",
    "Vos visios, prises en notes",
    "Klythi est réglé",
  ]) {
    await expect(titre(page, nom)).toBeVisible();
    await noter();
    const suite = page.getByRole("button", { name: /^(Continuer|Passer)$/ });
    if (nom !== "Klythi est réglé") await suite.last().click();
  }
  expect(new Set(hauts).size, hauts.join(", ")).toBe(1);
});

test("raccourci de dictée : une touche seule est refusée", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "Raccourcis" }).click();
  const dicter = page.getByRole("button", { name: /^Dicter/ });
  const avant = await dicter.textContent();
  await dicter.click();
  await page.keyboard.press("a");
  await expect(
    page.getByRole("status").filter({
      hasText: /Raccourci refusé\s:\sune touche seule serait avalée/,
    }),
  ).toBeVisible();
  await expect(dicter).toHaveText(avant ?? "");
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("première dictée : le texte peut arriver après l’annonce de Rust, un échec ne compte pas", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.getByRole("button", { name: "Passer" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  const champ = page.getByRole("textbox", { name: "Le texte s’écrit ici" });
  const reussie = page.getByText("Première dictée réussie.");
  await champ.fill("Tapé");
  await emettre(page, "recording-state-event", { phase: "started" });
  await emettre(page, "transcription-complete-event", {
    ...ECRITE,
    outcome: "failed",
  });
  await champ.fill("Tapé encore");
  await expect(reussie).toHaveCount(0);

  await emettre(page, "recording-state-event", { phase: "started" });
  await emettre(page, "transcription-complete-event", ECRITE);
  // Nothing new in the box yet: the paste went elsewhere, or is on its way.
  await expect(reussie).toHaveCount(0);
  await champ.fill("Tapé encore, puis dicté");
  await expect(reussie).toBeVisible();
});

test("première dictée sur Mac sans collage automatique : le texte copié se colle à la main", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.getByRole("button", { name: "Passer" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await emettre(page, "recording-state-event", { phase: "started" });
  await emettre(page, "transcription-complete-event", {
    ...ECRITE,
    outcome: "copied",
  });
  await expect(
    page.getByText("Texte copié : collez-le ici avec ⌘V."),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Le texte s’écrit ici" })
    .fill("Dicté puis collé");
  await expect(page.getByText("Première dictée réussie.")).toBeVisible();
});

test("premier lancement : le focus suit l’étape, au clavier", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  const presser = async (nom: string) => {
    await page.getByRole("button", { name: nom }).focus();
    await page.keyboard.press("Enter");
  };
  await expect(page.getByRole("button", { name: "Commencer" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(titre(page, "Choisissez qui vous écoute")).toBeFocused();
  await expect(page).toHaveTitle("Choisissez qui vous écoute, Klythi");
  await presser("Passer");
  await expect(titre(page, "Une touche pour parler, partout")).toBeFocused();
  await presser("Continuer");
  await expect(
    page.getByRole("textbox", { name: "Le texte s’écrit ici" }),
  ).toBeFocused();
  // "Passer" goes away with the step: the focus was left on the page.
  await presser("Passer");
  await expect(
    titre(page, "La même phrase, six façons de l’écrire"),
  ).toBeFocused();
  // So does a step of the rail, once it is the current one.
  await presser("Raccourci, faite");
  await expect(titre(page, "Une touche pour parler, partout")).toBeFocused();
});

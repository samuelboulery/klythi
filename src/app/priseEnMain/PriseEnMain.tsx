import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import { commands } from "@/bindings";
import { Bouton, Icone, Marque, cx } from "@/ui";
import { BarreTitre } from "../BarreTitre";
import { useModeleEnRoute } from "../PremierModele";
import { Fond } from "../Shell";
import { useNavigation } from "../navigation";
import { necessaires, useAutorisationsMac } from "../useAutorisationsMac";
import { ChoixLangue } from "../ChoixLangue";
import { useChoixModele } from "./ChoixModele";
import { EtapeDictee } from "./Dictee";
import {
  EtapeAutorisations,
  EtapeBienvenue,
  EtapePret,
  EtapeRaccourci,
  EtapeReunions,
} from "./Etapes";
import { EtapeModele } from "./ModeleEtape";
import { EtapeModes } from "./Modes";
import { noterPriseEnMainVue, type Depart } from "./memoire";

type Cle =
  | "bienvenue"
  | "autorisations"
  | "modele"
  | "raccourci"
  | "dictee"
  | "modes"
  | "reunions"
  | "pret";

const SUITE: Cle[] = ["raccourci", "dictee", "modes", "reunions", "pret"];

/** The steps of a first launch, or from the shortcut on for those set up. */
const etapes = (depart: Depart): Cle[] =>
  depart === "raccourci"
    ? SUITE
    : [
        "bienvenue",
        ...(type() === "macos" ? (["autorisations"] as const) : []),
        "modele",
        ...SUITE,
      ];

/** About twenty seconds a step, said in whole minutes. */
const minutes = (etapesRestantes: number) =>
  Math.max(1, Math.round(etapesRestantes / 3));

/**
 * The getting-started: one window, the steps on the left, one step at a
 * time on the right. Only the permissions and a model hold the way; every
 * other step can be skipped, and once a model is on its way the rest can be
 * left for later.
 */
export const PriseEnMain = ({
  depart,
  onTerminer,
}: {
  depart: Depart;
  onTerminer: () => void;
}) => {
  const { t } = useTranslation("accueil");
  const cles = etapes(depart);
  const [i, setI] = useState(0);
  // The furthest step reached: the rail leads back to any step up to it.
  const [atteinte, setAtteinte] = useState(0);
  // Where Continue leads back to after a detour to the model step.
  const [retour, setRetour] = useState<number | null>(null);
  const [dicteeReussie, setDicteeReussie] = useState(false);
  const cle = cles[i];
  const aller = useNavigation((s) => s.aller);
  const choix = useChoixModele();
  const contenu = useRef<HTMLDivElement>(null);
  const idReprendre = useId();

  const allerA = (n: number) => {
    setI(n);
    setAtteinte((a) => Math.max(a, n));
  };

  // A new step: its title takes the focus, so a screen reader says where the
  // person landed and the button just pressed ("Passer", a step of the rail)
  // may go away without losing it (WCAG 2.4.3). The dictation step focuses
  // its box itself, and the first one its button.
  const precedente = useRef(cle);
  useEffect(() => {
    if (precedente.current === cle) return;
    precedente.current = cle;
    if (cle !== "dictee")
      contenu.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [cle]);

  const autorisations = useAutorisationsMac(
    cle === "autorisations",
    (message) => console.error("macOS permission request failed:", message),
  );
  const permissionsOk =
    autorisations.etat !== null && necessaires(autorisations.etat);
  const modeleEnRoute = useModeleEnRoute();

  // The shortcut is live from its step on, so that the first dictation is a
  // real one. Both calls do nothing the second time.
  const raccourciActif = useRef(false);
  useEffect(() => {
    if (raccourciActif.current || i < cles.indexOf("raccourci")) return;
    raccourciActif.current = true;
    Promise.all([
      commands.initializeEnigo(),
      commands.initializeShortcuts(),
    ]).catch((e) => console.warn("Failed to initialize:", e));
  }, [i, cles]);

  const terminer = () => {
    noterPriseEnMainVue();
    onTerminer();
  };
  const avancer = () => {
    allerA(retour ?? i + 1);
    setRetour(null);
  };
  const suivant = () => {
    if (cle === "pret") return terminer();
    if (cle === "modele") void choix.valider();
    avancer();
  };
  const revenir = (n: number) => {
    setRetour(null);
    setI(n);
  };
  const iModele = cles.indexOf("modele");
  /** To the model step and back here, or to Models when it was left out. */
  const versModele = () => {
    if (iModele >= 0) {
      setRetour(i);
      setI(iModele);
    } else {
      aller("modeles");
      terminer();
    }
  };

  /** A step left behind without what it asks: skipped, not done (UX-PE05). */
  const manque = (c: Cle) =>
    (c === "autorisations" && !permissionsOk) ||
    (c === "modele" && !modeleEnRoute) ||
    (c === "dictee" && !dicteeReussie);

  const bloque =
    (cle === "autorisations" && !permissionsOk) ||
    (cle === "modele" && !choix.choisi);
  const passer =
    (cle === "autorisations" && !permissionsOk) ||
    (cle === "modele" && !choix.choisi) ||
    (cle === "dictee" && !dicteeReussie);
  const plusTard = i > iModele && cle !== "pret";
  const restantes = cles.length - 1 - i;

  return (
    <div className="relative isolate flex h-screen cursor-default select-none overflow-hidden text-corps text-encre-corps">
      <Fond />
      <BarreTitre />
      <div className="relative flex min-w-0 flex-1 max-ample:flex-col">
        <nav
          aria-label={t("rail.nom")}
          className="flex w-barre shrink-0 flex-col gap-page overflow-y-auto border-r border-arete-filet bg-fond px-large pt-titre pb-large max-ample:w-full max-ample:gap-petit max-ample:border-r-0 max-ample:border-b max-ample:pb-petit"
        >
          <div className="flex min-h-11 items-center justify-between gap-petit px-moyen max-ample:hidden">
            <Marque className="text-marque" />
            <span className="text-meta tabular-nums text-encre-second">
              {i + 1} / {cles.length}
            </span>
          </div>
          <ol className="flex flex-col gap-serre max-ample:flex-row max-ample:overflow-x-auto max-ample:py-serre">
            {cles.map((c, n) => {
              const courant = n === i;
              const vue = !courant && n <= atteinte;
              const passee = vue && c !== "pret" && manque(c);
              const fait = vue && c !== "pret" && !passee;
              return (
                <li key={c}>
                  <button
                    type="button"
                    disabled={!vue}
                    aria-current={courant ? "step" : undefined}
                    aria-label={
                      fait
                        ? t("rail.fait", { etape: t(`rail.etapes.${c}`) })
                        : passee
                          ? t("rail.passee", { etape: t(`rail.etapes.${c}`) })
                          : undefined
                    }
                    onClick={() => revenir(n)}
                    className={cx(
                      "focus-contour mouvement-vif flex min-h-10 w-full items-center gap-moyen rounded-controle px-moyen py-petit text-left text-corps transition-colors max-ample:min-w-9 max-ample:justify-center max-ample:px-serre",
                      courant
                        ? "bg-surface-taillee font-semibold text-accent ring-1 ring-arete-filet"
                        : "text-encre-second",
                      vue &&
                        "cursor-pointer hover:bg-surface-taillee hover:text-accent",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cx(
                        "grid size-5 shrink-0 place-items-center font-mono text-legende tabular-nums",
                        fait && "text-succes",
                        passee &&
                          "rounded-full border border-dashed border-arete-champ",
                      )}
                    >
                      {fait ? (
                        <Icone symbole="checkmark" cote={12} epaisseur={2.5} />
                      ) : passee ? (
                        <Icone symbole="minus" cote={10} epaisseur={2.5} />
                      ) : (
                        String(n + 1).padStart(2, "0")
                      )}
                    </span>
                    <span className="max-ample:sr-only">
                      {t(`rail.etapes.${c}`)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="flex-1 max-ample:hidden" />
          {plusTard && (
            <div className="flex flex-col gap-fin px-serre">
              <Bouton
                variante="fantome"
                onClick={terminer}
                aria-describedby={idReprendre}
                className="self-start"
              >
                {t("rail.plusTard")}
              </Bouton>
              {/* Where to come back, said before leaving (UX-PE10). */}
              <p
                id={idReprendre}
                className="px-petit text-corps text-encre-second max-ample:sr-only"
              >
                {t("rail.reprendre")}
              </p>
            </div>
          )}
          {restantes > 0 && (
            <p className="px-petit text-corps text-encre-second max-ample:sr-only">
              {t("rail.reste", {
                count: restantes,
                minutes: minutes(restantes),
              })}
            </p>
          )}
        </nav>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface-taillee px-page pt-titre pb-bloc max-ample:px-large max-ample:pt-0 max-ample:pb-moyen">
          <div key={cle} className="flex min-h-0 flex-1 overflow-y-auto">
            <div
              ref={contenu}
              // Pinned to the top: the title stays put from step to step,
              // only the bottom moves (HV-08).
              className="mx-auto mb-auto flex w-full min-w-0 max-w-165 animate-ecran flex-col gap-page px-serre pt-bloc pb-large max-ample:gap-large max-ample:pt-petit"
            >
              {cle === "bienvenue" && <EtapeBienvenue />}
              {cle === "autorisations" && (
                <EtapeAutorisations autorisations={autorisations} />
              )}
              {cle === "modele" && (
                <EtapeModele
                  choix={choix}
                  focusTextModel={retour !== null && cles[retour] === "modes"}
                />
              )}
              {cle === "raccourci" && <EtapeRaccourci />}
              {cle === "dictee" && (
                <EtapeDictee
                  reussie={dicteeReussie}
                  onReussie={() => setDicteeReussie(true)}
                />
              )}
              {cle === "modes" && <EtapeModes onModeleTexte={versModele} />}
              {cle === "reunions" && <EtapeReunions />}
              {cle === "pret" && (
                <EtapePret
                  dicteeReussie={dicteeReussie}
                  onChoisirModele={versModele}
                />
              )}
            </div>
          </div>
          <footer className="mx-auto flex w-full max-w-165 flex-wrap items-center gap-moyen px-serre pt-large max-ample:gap-serre">
            {cle === "bienvenue" && <ChoixLangue largeur={128} />}
            {i > 0 && cle !== "pret" && (
              <Bouton variante="fantome" onClick={() => revenir(i - 1)}>
                {t("pied.retour")}
              </Bouton>
            )}
            <span className="flex-1" />
            {passer && (
              <Bouton variante="fantome" onClick={avancer}>
                {t("pied.passer")}
              </Bouton>
            )}
            <Bouton
              variante="plein"
              icone={
                cle === "bienvenue" ? (
                  <Icone symbole="arrow.right" cote={18} />
                ) : undefined
              }
              className={cle === "bienvenue" ? "flex-row-reverse" : undefined}
              autoFocus={cle === "bienvenue"}
              disabled={bloque}
              onClick={suivant}
            >
              {cle === "bienvenue"
                ? t("pied.commencer")
                : cle === "pret"
                  ? t("pied.ouvrir")
                  : cle === "modele" && choix.aTelecharger
                    ? t("pied.telechargerContinuer")
                    : t("pied.continuer")}
            </Bouton>
          </footer>
        </main>
      </div>
    </div>
  );
};

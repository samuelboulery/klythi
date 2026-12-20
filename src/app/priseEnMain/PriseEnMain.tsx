import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import { commands } from "@/bindings";
import { Bouton, Icone, cx } from "@/ui";
import { BarreTitre } from "../BarreTitre";
import { useModeleEnRoute } from "../PremierModele";
import { Fond } from "../Shell";
import { useNavigation } from "../navigation";
import { necessaires, useAutorisationsMac } from "../useAutorisationsMac";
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
  const [dicteeReussie, setDicteeReussie] = useState(false);
  const cle = cles[i];
  const aller = useNavigation((s) => s.aller);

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
  const suivant = () => (cle === "pret" ? terminer() : setI(i + 1));
  const iModele = cles.indexOf("modele");

  const bloque =
    (cle === "autorisations" && !permissionsOk) ||
    (cle === "modele" && !modeleEnRoute);
  const passer =
    (cle === "autorisations" && !permissionsOk) ||
    (cle === "modele" && !modeleEnRoute) ||
    (cle === "dictee" && !dicteeReussie);
  const plusTard = i > iModele && cle !== "pret";
  const restantes = cles.length - 1 - i;

  return (
    <div className="relative isolate flex h-screen cursor-default select-none overflow-hidden text-corps text-encre-corps">
      <Fond />
      <BarreTitre />
      <div className="relative flex min-w-0 flex-1 pt-titre">
        <nav
          aria-label={t("rail.nom")}
          className="flex w-barre shrink-0 flex-col gap-page px-moyen pt-large pb-large"
        >
          <div className="flex items-center gap-petit px-petit text-accent-obsidienne">
            <Icone symbole="waveform" cote={18} />
            <span className="text-titre-section text-encre-titre">
              {t("rail.marque")}
            </span>
          </div>
          <ol className="flex flex-col gap-fin">
            {cles.map((c, n) => {
              const fait = n < i;
              const courant = n === i;
              return (
                <li key={c}>
                  <button
                    type="button"
                    disabled={!fait}
                    aria-current={courant ? "step" : undefined}
                    aria-label={
                      fait
                        ? t("rail.fait", { etape: t(`rail.etapes.${c}`) })
                        : undefined
                    }
                    onClick={() => setI(n)}
                    className={cx(
                      "focus-contour mouvement-doux flex h-8 w-full items-center gap-petit rounded-controle px-petit text-left text-corps transition-colors",
                      courant && "bg-surface-choisie text-encre-titre",
                      fait &&
                        "cursor-pointer text-encre-corps hover:bg-surface-effleuree",
                      !fait && !courant && "text-encre-second",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cx(
                        "grid size-5 shrink-0 place-items-center rounded-full text-legende tabular-nums",
                        courant && "bg-accent-plein text-blanc",
                        fait && "bg-surface-selection text-accent-obsidienne",
                        !fait &&
                          !courant &&
                          "border border-arete-survol text-encre-second",
                      )}
                    >
                      {fait ? (
                        <Icone symbole="checkmark" cote={12} epaisseur={2.5} />
                      ) : (
                        n + 1
                      )}
                    </span>
                    {t(`rail.etapes.${c}`)}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="flex-1" />
          {plusTard && (
            <div className="px-serre">
              <Bouton variante="fantome" onClick={terminer}>
                {t("rail.plusTard")}
              </Bouton>
            </div>
          )}
          {restantes > 0 && (
            <p className="px-petit text-corps text-encre-second">
              {t("rail.reste", {
                count: restantes,
                minutes: minutes(restantes),
              })}
            </p>
          )}
        </nav>
        <main className="flex min-w-0 flex-1 flex-col px-page pb-page">
          <div className="flex min-h-0 flex-1 overflow-y-auto">
            <div
              key={cle}
              className="m-auto flex w-full max-w-150 animate-ecran flex-col gap-page py-large"
            >
              {cle === "bienvenue" && <EtapeBienvenue />}
              {cle === "autorisations" && (
                <EtapeAutorisations autorisations={autorisations} />
              )}
              {cle === "modele" && <EtapeModele />}
              {cle === "raccourci" && <EtapeRaccourci />}
              {cle === "dictee" && (
                <EtapeDictee
                  reussie={dicteeReussie}
                  onReussie={() => setDicteeReussie(true)}
                />
              )}
              {cle === "modes" && (
                <EtapeModes
                  onModeleTexte={() => {
                    if (iModele >= 0) setI(iModele);
                    else {
                      aller("modeles");
                      terminer();
                    }
                  }}
                />
              )}
              {cle === "reunions" && <EtapeReunions />}
              {cle === "pret" && <EtapePret dicteeReussie={dicteeReussie} />}
            </div>
          </div>
          {/* A hairline parts the scrolling step from its buttons: a card cut
              by the footer no longer reads as stuck to it (ESP-06). */}
          <footer className="mx-auto flex w-full max-w-150 items-center gap-moyen border-t border-arete-filet pt-moyen">
            {i > 0 && cle !== "pret" && (
              <Bouton variante="fantome" onClick={() => setI(i - 1)}>
                {t("pied.retour")}
              </Bouton>
            )}
            <span className="flex-1" />
            {passer && (
              <Bouton variante="fantome" onClick={() => setI(i + 1)}>
                {t("pied.passer")}
              </Bouton>
            )}
            <Bouton
              variante="plein"
              autoFocus={cle === "bienvenue"}
              disabled={bloque}
              onClick={suivant}
            >
              {cle === "bienvenue"
                ? t("pied.commencer")
                : cle === "pret"
                  ? t("pied.ouvrir")
                  : t("pied.continuer")}
            </Bouton>
          </footer>
        </main>
      </div>
    </div>
  );
};

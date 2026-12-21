import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import { commands } from "@/bindings";
import { Bouton, Icone, cx } from "@/ui";
import { BarreTitre } from "../BarreTitre";
import { useModeleEnRoute } from "../PremierModele";
import { Fond } from "../Shell";
import { useNavigation } from "../navigation";
import { necessaires, useAutorisationsMac } from "../useAutorisationsMac";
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
                      "focus-contour mouvement-doux flex h-8 w-full items-center gap-petit rounded-controle px-petit text-left text-corps transition-colors",
                      courant && "bg-surface-choisie text-encre-titre",
                      vue &&
                        "cursor-pointer text-encre-corps hover:bg-surface-effleuree",
                      !vue && !courant && "text-encre-second",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cx(
                        "grid size-5 shrink-0 place-items-center rounded-full text-legende tabular-nums",
                        courant && "bg-accent-plein text-blanc",
                        fait && "bg-surface-selection text-accent-obsidienne",
                        // Skipped: an open ring and a dash, no check.
                        passee &&
                          "border border-dashed border-arete-survol text-encre-second",
                        !fait &&
                          !passee &&
                          !courant &&
                          "border border-arete-survol text-encre-second",
                      )}
                    >
                      {fait ? (
                        <Icone symbole="checkmark" cote={12} epaisseur={2.5} />
                      ) : passee ? (
                        <Icone symbole="minus" cote={10} epaisseur={2.5} />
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
                className="px-petit text-legende text-encre-second"
              >
                {t("rail.reprendre")}
              </p>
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
              ref={contenu}
              // Pinned to the top: the title stays put from step to step,
              // only the bottom moves (HV-08).
              className="mx-auto mb-auto flex w-full max-w-150 animate-ecran flex-col gap-page pt-chapitre pb-large"
            >
              {cle === "bienvenue" && <EtapeBienvenue />}
              {cle === "autorisations" && (
                <EtapeAutorisations autorisations={autorisations} />
              )}
              {cle === "modele" && <EtapeModele choix={choix} />}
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
          {/* A hairline parts the scrolling step from its buttons: a card cut
              by the footer no longer reads as stuck to it (ESP-06). */}
          <footer className="mx-auto flex w-full max-w-150 items-center gap-moyen border-t border-arete-filet pt-moyen">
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

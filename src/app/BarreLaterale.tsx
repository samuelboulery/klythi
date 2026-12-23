import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useOsType } from "@/hooks/useOsType";
import { useSettings } from "@/hooks/useSettings";
import { libelleRaccourci } from "@/lib/utils/keyboard";
import { useEtatReunions } from "@/ecrans/reunions/useEtat";
import { horloge } from "@/lib/duree";
import { decouperTouches } from "@/ui/Touche";
import { useNoticeStore } from "@/stores/noticeStore";
import { useMiseAJour } from "./useMiseAJour";
import { commands, type UpdateState } from "@/bindings";
import { BarreDouce, Bouton, cx, Icone, Marque, Touche } from "@/ui";
import { AccesRapide } from "./AccesRapide";
import { RUBRIQUES, SYMBOLES_RUBRIQUES, useNavigation } from "./navigation";

/** Trame rail. Labels collapse to named icons at high zoom. */
export const BarreLaterale = () => {
  const { t } = useTranslation("commun");
  const rubrique = useNavigation((s) => s.rubrique);
  const aller = useNavigation((s) => s.aller);
  const idEnregistrement = useId();

  return (
    <nav
      aria-label={t("rubriques.nom")}
      data-coquille="barre-laterale"
      className="flex w-barre shrink-0 flex-col overflow-y-auto pt-titre max-ample:w-16"
    >
      <div className="mx-page flex min-h-11 items-center max-ample:mx-auto">
        <Marque className="text-marque max-ample:hidden" />
        <span className="hidden max-ample:flex">
          <Marque symboleSeul className="text-marque" />
        </span>
      </div>
      <AccesRapide />
      <ul className="flex flex-1 flex-col gap-fin px-moyen pt-moyen max-ample:px-petit">
        {RUBRIQUES.map((r) => {
          const actif = r === rubrique;
          return (
            <li key={r}>
              {(r === "dictees" || r === "vocabulaire") && (
                <p className="px-moyen pt-large pb-petit text-legende uppercase text-encre-second max-ample:hidden">
                  {t(
                    r === "dictees"
                      ? "rubriques.bibliotheque"
                      : "rubriques.configuration",
                  )}
                </p>
              )}
              <div className="relative">
                <button
                  type="button"
                  title={t(`rubriques.${r}.titre`)}
                  aria-current={actif ? "page" : undefined}
                  aria-describedby={
                    r === "reunions" ? idEnregistrement : undefined
                  }
                  onClick={() => aller(r)}
                  className={cx(
                    "focus-contour mouvement-doux group flex h-rangee-rubrique w-full cursor-pointer items-center gap-moyen rounded-controle px-moyen text-corps font-medium max-ample:justify-center transition-colors",
                    actif
                      ? "bg-nav-active font-semibold text-accent"
                      : "text-encre-corps hover:bg-surface-effleuree",
                  )}
                >
                  <Icone
                    symbole={SYMBOLES_RUBRIQUES[r]}
                    cote={19}
                    epaisseur={1.55}
                    className={cx(
                      "mouvement-doux transition-colors",
                      actif
                        ? "text-accent-obsidienne"
                        : "text-encre-second group-hover:text-encre-corps",
                    )}
                  />
                  {/* Compact window: the icon alone, the name still read. */}
                  <span className="max-ample:sr-only">
                    {t(`rubriques.${r}.titre`)}
                  </span>
                </button>
                {r === "reunions" && (
                  <EnregistrementEnCours id={idEnregistrement} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Pied />
    </nav>
  );
};

/**
 * The meeting being recorded, over the end of the "Réunions" row: an amber
 * dot (an open ring while paused) and its clock, in sight from every
 * section. It describes the row's button, whose name stays the section's.
 */
const EnregistrementEnCours = ({ id }: { id: string }) => {
  const { t } = useTranslation("commun");
  const enregistrement = useEtatReunions().etat?.recording;
  if (!enregistrement) return null;
  return (
    <span className="pointer-events-none absolute inset-y-0 right-[10px] flex items-center gap-demi max-ample:inset-y-serre max-ample:right-serre max-ample:items-start">
      <span id={id} className="sr-only">
        {enregistrement.paused
          ? t("rubriques.enregistrementPause")
          : t("rubriques.enregistrement")}
      </span>
      <span
        aria-hidden="true"
        className={cx(
          "size-1.5 rounded-full border border-ambre-repli",
          !enregistrement.paused && "bg-ambre-repli",
        )}
      />
      <span
        aria-hidden="true"
        className="text-legende text-encre-second tabular-nums max-ample:hidden"
      >
        {horloge(enregistrement.elapsed_secs)}
      </span>
    </span>
  );
};

/**
 * Foot of the sidebar, visible from every section: the alerts still active
 * (they open the full list), a newer version of Klythi (macOS: it opens
 * Settings, About) and the reminder of the dictation shortcut.
 */
const Pied = () => {
  const { t, i18n } = useTranslation("commun");
  const osType = useOsType();
  const { getSetting } = useSettings();
  const raccourci = getSetting("bindings")?.transcribe?.current_binding;
  const libelle = libelleRaccourci(
    raccourci,
    osType === "macos",
    i18n.language,
  );
  const touches = libelle ? decouperTouches(libelle) : [];
  const alertes = useNoticeStore(
    (s) => s.notices.length + s.local.filter((n) => n.kept).length,
  );
  const panneauOuvert = useNoticeStore((s) => s.panelOpen);
  const ouvrirPanneau = useNoticeStore((s) => s.openPanel);
  const fermerPanneau = useNoticeStore((s) => s.hide);
  const setPiedAffiche = useNoticeStore((s) => s.setFooterShown);
  const maj = useMiseAJour();

  // The notice card anchors to the bottom while the shell is on screen.
  useEffect(() => {
    setPiedAffiche(true);
    return () => setPiedAffiche(false);
  }, [setPiedAffiche]);

  return (
    <div className="flex flex-col items-start gap-petit px-large pt-moyen pb-large">
      {alertes > 0 && (
        <button
          type="button"
          data-notices
          aria-expanded={panneauOuvert}
          onClick={panneauOuvert ? fermerPanneau : ouvrirPanneau}
          className="focus-contour flex h-6 cursor-pointer items-center gap-demi rounded-controle text-corps text-encre-titre underline underline-offset-2"
        >
          <Icone symbole="exclamationmark.triangle" cote={12} />
          <span className="max-ample:sr-only">
            {t("alertes", { count: alertes })}
          </span>
        </button>
      )}
      {/* Compact window: Settings, About still offers the update. */}
      {maj && majVisible(maj) && (
        <div className="contents max-ample:hidden">
          <MiseAJourBarre maj={maj} />
        </div>
      )}
      {raccourci && (
        <p className="flex items-center gap-petit text-corps text-encre-second max-ample:hidden">
          <span
            className="inline-flex items-center gap-serre"
            aria-hidden="true"
          >
            {touches.map((touche, i) => (
              <Touche key={i} libelle={touche} />
            ))}
          </span>
          <span className="sr-only">{touches.join(" ")}</span>
          {t("raccourcis.dicter")}
        </p>
      )}
    </div>
  );
};

/** The sidebar speaks of an update from the moment one is found. */
const majVisible = (maj: UpdateState) =>
  maj.supported &&
  (maj.phase.phase === "available" ||
    maj.phase.phase === "downloading" ||
    maj.phase.phase === "restarting");

/**
 * A newer version, in the sidebar's foot: one click downloads it, installs
 * it and restarts Klythi; the progress takes the button's place.
 */
const MiseAJourBarre = ({ maj }: { maj: UpdateState }) => {
  const { t, i18n } = useTranslation("commun");
  const [occupe, setOccupe] = useState(false);
  const phase = maj.phase;

  const installer = async () => {
    setOccupe(false);
    try {
      const r = await commands.installUpdate();
      // A recording under way: the restart waits for its end.
      if (r.status === "error" && r.error.code === "busy") setOccupe(true);
    } catch (e) {
      console.error("install_update failed:", e);
    }
  };

  const corps = () => {
    switch (phase.phase) {
      case "downloading": {
        const pourcent =
          phase.progress === null
            ? null
            : new Intl.NumberFormat(i18n.language, {
                style: "percent",
              }).format(phase.progress);
        return (
          <BarreDouce
            valeur={phase.progress ?? undefined}
            libelle={
              pourcent === null
                ? t("majBarre.preparation")
                : t("majBarre.telechargement", { pourcent })
            }
          />
        );
      }
      case "restarting":
        return <BarreDouce libelle={t("majBarre.redemarrage")} />;
      case "available":
        return (
          <>
            <p className="text-corps text-encre-second">
              {t("majBarre.detail", { version: phase.version })}
            </p>
            <Bouton
              className="w-full"
              icone={<Icone symbole="square.and.arrow.down" cote={12} />}
              onClick={() => void installer()}
            >
              {t("majBarre.installer")}
            </Bouton>
            {occupe && (
              <p role="status" className="text-corps text-encre-second">
                {t("majBarre.occupe")}
              </p>
            )}
          </>
        );
      default:
        return null;
    }
  };

  return (
    <section
      aria-label={t("miseAJour")}
      className="surface-taillee flex w-full flex-col gap-petit rounded-carte p-moyen"
    >
      <p className="text-corps font-medium text-encre-titre">
        {t("miseAJour")}
      </p>
      {corps()}
    </section>
  );
};

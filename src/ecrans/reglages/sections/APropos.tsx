import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getVersion } from "@tauri-apps/api/app";
import { resolveResource } from "@tauri-apps/api/path";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { commands, type UpdateState } from "@/bindings";
import { useMiseAJour, useMiseAJourStore } from "@/app/useMiseAJour";
import { pageNouveautes, useNouveautes } from "@/app/useNouveautes";
import { usePriseEnMain } from "@/app/priseEnMain/memoire";
import { useOsType } from "@/hooks/useOsType";
import { useSettings } from "@/hooks/useSettings";
import {
  Bandeau,
  BarreDouce,
  Bouton,
  Groupe,
  Interrupteur,
  Rangee,
} from "@/ui";
import { phraseErreur } from "@/lib/erreurs";
import { libelleErreur } from "../erreur";
import { useKlythi } from "../useKlythi";

const HANDY = "https://github.com/cjpais/Handy";
/** Klythi's own licence, the LICENSE of its repository. */
const LICENCE = "https://github.com/samuelboulery/klythi/blob/main/LICENSE";
/** The third-party notices, generated at build (scripts/licences-tierces.mjs). */
const LICENCES_TIERCES = "licences/THIRD-PARTY-NOTICES.txt";
/** The Store's "Downloads and updates", whose button checks at once. */
const STORE_MISES_A_JOUR = "ms-windows-store://downloadsandupdates";
/** The landing's downloads, where the NSIS installer of a new version is. */
const TELECHARGER = "https://klythi.app/#telecharger";

/** Version, updates (macOS), Klythi's licence, then the credit to Handy. */
export const APropos = () => {
  const { t, i18n } = useTranslation("reglages");
  const [version, setVersion] = useState("");
  const [echec, setEchec] = useState<string | null>(null);
  const maj = useMiseAJour();
  const os = useOsType();
  const { getSetting, updateSetting } = useSettings();
  const { revoir } = useNouveautes();
  const ouvrirPriseEnMain = usePriseEnMain((s) => s.ouvrir);

  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch((e) => {
        console.error("get version failed:", e);
        setEchec(t("apropos.versionEchec"));
      });
  }, [t]);

  const ouvrir = (url: string) =>
    openUrl(url).catch((e) => {
      console.error("open url failed:", e);
      setEchec(t("apropos.lienEchec", { url }));
    });

  const ouvrirLicencesTierces = () =>
    resolveResource(LICENCES_TIERCES)
      .then(openPath)
      .catch((e) => {
        console.error("open third-party notices failed:", e);
        setEchec(t("apropos.licencesTiercesEchec"));
      });

  return (
    <>
      {echec && <Bandeau message={echec} />}
      <Groupe titre={t("apropos.titre")}>
        <Rangee libelle={t("apropos.version")}>
          <span className="text-corps tabular-nums text-encre-second">
            {version}
          </span>
        </Rangee>
        <Rangee
          libelle={t("apropos.maj.nouveautes")}
          aide={t("apropos.maj.nouveautesAide")}
        >
          <Interrupteur
            actif={getSetting("show_whats_new_on_update") ?? true}
            onChange={(v) => void updateSetting("show_whats_new_on_update", v)}
          />
        </Rangee>
        <Rangee
          libelle={t("apropos.maj.revoirLibelle")}
          aide={t("apropos.maj.revoirAide")}
        >
          <Bouton
            disabled={getSetting("show_whats_new_on_update") === false}
            onClick={revoir}
          >
            {t("apropos.maj.revoir")}
          </Bouton>
        </Rangee>
        <Rangee
          libelle={t("apropos.maj.notesLibelle")}
          aide={t("apropos.maj.notesAide")}
        >
          <Bouton onClick={() => void ouvrir(pageNouveautes(i18n.language))}>
            {t("apropos.maj.notes")}
          </Bouton>
        </Rangee>
        <Rangee
          libelle={t("apropos.priseEnMain")}
          aide={t("apropos.priseEnMainAide")}
        >
          <Bouton onClick={() => ouvrirPriseEnMain("raccourci")}>
            {t("apropos.revoirPriseEnMain")}
          </Bouton>
        </Rangee>
        <Rangee
          libelle={t("apropos.licences")}
          aide={t("apropos.licencesAide")}
        >
          <Bouton onClick={() => void ouvrir(LICENCE)}>
            {t("apropos.voir")}
          </Bouton>
        </Rangee>
        <Rangee
          libelle={t("apropos.licencesTierces")}
          aide={t("apropos.licencesTiercesAide")}
        >
          <Bouton onClick={() => void ouvrirLicencesTierces()}>
            {t("apropos.voirLicences")}
          </Bouton>
        </Rangee>
        <Rangee libelle={t("apropos.credit")} aide={t("apropos.creditAide")}>
          <Bouton onClick={() => void ouvrir(HANDY)}>
            {t("apropos.projet")}
          </Bouton>
        </Rangee>
      </Groupe>
      {maj?.supported && <MisesAJour maj={maj} signaler={setEchec} />}
      {/* Windows: the Store updates its package (audit U20); the NSIS
          installer of the GitHub releases never updates itself, the row
          says where to get a new version (audit MW-01). */}
      {maj && !maj.supported && os === "windows" && (
        <Groupe titre={t("apropos.maj.titre")}>
          {maj.store_package ? (
            <Rangee
              libelle={t("apropos.maj.store")}
              aide={t("apropos.maj.storeAide")}
            >
              <Bouton onClick={() => void ouvrir(STORE_MISES_A_JOUR)}>
                {t("apropos.maj.storeOuvrir")}
              </Bouton>
            </Rangee>
          ) : (
            <Rangee
              libelle={t("apropos.maj.installeur")}
              aide={t("apropos.maj.installeurAide")}
            >
              <Bouton onClick={() => void ouvrir(TELECHARGER)}>
                {t("apropos.maj.installeurOuvrir")}
              </Bouton>
            </Rangee>
          )}
        </Groupe>
      )}
    </>
  );
};

/**
 * Klythi's own update, macOS only: where it stands, the one action that
 * moves it on, and the automatic check.
 */
const MisesAJour = ({
  maj,
  signaler,
}: {
  maj: UpdateState;
  signaler: (message: string | null) => void;
}) => {
  const { t } = useTranslation("reglages");
  const { reglages, modifier } = useKlythi();
  const phase = maj.phase;

  const rechercher = async () => {
    signaler(null);
    try {
      const r = await commands.checkForUpdate();
      // A failed check shows in the row; only a refusal goes to the strip.
      if (r.status === "ok") useMiseAJourStore.setState({ etat: r.data });
      else signaler(libelleErreur(t, r.error));
    } catch (e) {
      console.error("check_for_update failed:", e);
      signaler(phraseErreur(null));
    }
  };

  const installer = async () => {
    signaler(null);
    try {
      const r = await commands.installUpdate();
      // A failed download shows in the row; a recording under way here.
      if (r.status === "error" && r.error.code === "busy")
        signaler(t("apropos.maj.occupe"));
    } catch (e) {
      console.error("install_update failed:", e);
      signaler(phraseErreur(null));
    }
  };

  const ligne = () => {
    switch (phase.phase) {
      case "downloading":
        return (
          <Rangee libelle={t("apropos.maj.titre")} libre>
            <BarreDouce
              valeur={phase.progress ?? undefined}
              libelle={t("apropos.maj.telechargement", {
                version: phase.version,
              })}
            />
          </Rangee>
        );
      case "restarting":
        return (
          <Rangee
            libelle={t("apropos.maj.titre")}
            aide={t("apropos.maj.redemarrage", { version: phase.version })}
          />
        );
      case "available":
        return (
          <Rangee
            libelle={t("apropos.maj.titre")}
            aide={t("apropos.maj.disponible", { version: phase.version })}
          >
            <Bouton onClick={() => void installer()}>
              {t("apropos.maj.installer")}
            </Bouton>
          </Rangee>
        );
      default: {
        const aide =
          phase.phase === "checking"
            ? t("apropos.maj.recherche")
            : phase.phase === "up_to_date"
              ? t("apropos.maj.aJour")
              : phase.phase === "failed"
                ? libelleErreur(t, phase)
                : t("apropos.maj.aide");
        return (
          <Rangee libelle={t("apropos.maj.titre")} aide={aide}>
            <Bouton
              disabled={phase.phase === "checking"}
              onClick={() => void rechercher()}
            >
              {phase.phase === "failed"
                ? t("apropos.maj.reessayer")
                : t("apropos.maj.rechercher")}
            </Bouton>
          </Rangee>
        );
      }
    }
  };

  return (
    <Groupe titre={t("apropos.maj.titre")}>
      {ligne()}
      {reglages && (
        <Rangee
          libelle={t("apropos.maj.auto")}
          aide={t("apropos.maj.autoAide")}
        >
          <Interrupteur
            actif={reglages.updates.auto_check}
            onChange={(v) =>
              void modifier((s) => {
                s.updates.auto_check = v;
              })
            }
          />
        </Rangee>
      )}
    </Groupe>
  );
};

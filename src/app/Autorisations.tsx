import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Access, MacPermission } from "@/bindings";
import { EnteteEtape } from "./priseEnMain/Cadre";
import { Bandeau, Bouton, Groupe, Icone } from "@/ui";
import { BarreTitre } from "./BarreTitre";
import { ChoixLangue } from "./ChoixLangue";
import { Fond } from "./Shell";
import { GuideCollage } from "./GuideCollage";
import {
  necessaires,
  useAutorisationsMac,
  type AutorisationsMac,
} from "./useAutorisationsMac";

interface LigneProps {
  icone: ReactNode;
  titre: string;
  aide: string;
  action: ReactNode;
  acces: Access;
  /** A grant can cover just a few apps. Let the user edit the list. */
  manageGranted?: boolean;
}

/**
 * One permission: glyph, name and why, then its state on the right. The
 * state is a live region, so a grant made in System Settings is announced.
 */
const Ligne = ({
  icone,
  titre,
  aide,
  action,
  acces,
  manageGranted,
}: LigneProps) => {
  const { t } = useTranslation("accueil");
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={`${id}-titre`}
      aria-describedby={`${id}-aide`}
      className="flex flex-wrap items-center gap-moyen px-large py-moyen"
    >
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-controle bg-accent/7 text-accent"
      >
        {icone}
      </span>
      <span className="flex min-w-0 flex-1 basis-32 flex-col gap-fin">
        <span
          id={`${id}-titre`}
          className="text-corps font-semibold text-encre-titre"
        >
          {titre}
        </span>
        <span id={`${id}-aide`} className="text-corps text-encre-second">
          {aide}
        </span>
      </span>
      <span aria-live="polite" className="flex shrink-0 items-center">
        {acces === "granted" && !manageGranted ? (
          <span className="flex h-controle items-center gap-serre text-corps text-succes">
            <Icone symbole="checkmark" cote={14} />
            {t("permissions.accordee")}
          </span>
        ) : (
          action
        )}
      </span>
    </div>
  );
};

/**
 * The permissions as rows: the microphone, needed, then the automatic paste
 * and the other apps' sound, both optional. Shared by the permissions screen and the getting-started.
 */
export const ListeAutorisations = ({
  autorisations,
}: {
  autorisations: AutorisationsMac;
}) => {
  const { t } = useTranslation("accueil");
  const { etat, accessibiliteDemandee, demander, pane } = autorisations;
  const [guide, setGuide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The microphone's prompt comes first, so two system prompts never show at
  // once. Once it was answered, even refused, the paste is asked on its
  // own: the two are independent (audit MW-09).
  const attendMicro = etat?.microphone === "not_asked";

  const request = async (permission: MacPermission) => {
    setError(null);
    const message = await demander(permission);
    if (message) setError(t("permissions.demandeEchec", { message }));
  };
  const bouton = (permission: MacPermission, libelle: string) => (
    <Bouton
      variante="doux"
      // The paste waits for the microphone's first prompt only.
      disabled={permission === "accessibility" && attendMicro}
      onClick={() => void request(permission)}
    >
      {libelle}
    </Bouton>
  );

  const micro = etat?.microphone ?? "unknown";
  const accessibilite = etat?.accessibility ?? "unknown";
  const sonSysteme = etat?.system_audio ?? "unknown";
  const granted = accessibilite === "granted";
  const pasteHelp = () => {
    if (pane === "apps")
      return t(granted ? "permissions.appsOk" : "permissions.appsAide");
    if (granted) return t("permissions.accessibiliteOk");
    if (!accessibiliteDemandee) return t("permissions.accessibiliteAide");
    return t(
      pane === "device"
        ? "permissions.controleAttente"
        : "permissions.accessibiliteAttente",
    );
  };

  return (
    <>
      {autorisations.echec && <Bandeau message={t("permissions.echec")} />}
      {!guide && error && <Bandeau message={error} />}
      <Groupe liste titre={t("permissions.necessaires")}>
        <Ligne
          icone={<Icone symbole="mic" cote={16} />}
          titre={t("permissions.micro")}
          aide={
            micro === "denied"
              ? t("permissions.microRefuse")
              : t("permissions.microAide")
          }
          acces={micro}
          action={bouton(
            "microphone",
            micro === "not_asked"
              ? t("permissions.autoriser")
              : t("permissions.ouvrir"),
          )}
        />
        <Ligne
          icone={<Icone symbole="doc.on.doc" cote={16} epaisseur={1.5} />}
          titre={t("permissions.accessibilite")}
          aide={pasteHelp()}
          acces={accessibilite}
          manageGranted={pane === "apps"}
          action={
            pane === "apps" ? (
              <Bouton
                disabled={attendMicro}
                onClick={() => {
                  setError(null);
                  setGuide(true);
                }}
              >
                {t(granted ? "permissions.gerer" : "permissions.choisir")}
              </Bouton>
            ) : (
              bouton(
                "accessibility",
                accessibiliteDemandee
                  ? t("permissions.ouvrir")
                  : t("permissions.autoriser"),
              )
            )
          }
        />
      </Groupe>

      <Groupe liste titre={t("permissions.facultatives")}>
        <Ligne
          icone={<Icone symbole="waveform" cote={16} epaisseur={1.5} />}
          titre={t("permissions.sonSysteme")}
          aide={
            sonSysteme === "denied"
              ? t("permissions.sonSystemeRefuse")
              : t("permissions.sonSystemeAide")
          }
          acces={sonSysteme}
          action={
            sonSysteme === "denied" ? (
              bouton("system_audio", t("permissions.ouvrir"))
            ) : (
              <span className="flex h-controle items-center text-corps text-encre-second">
                {t("permissions.facultatif")}
              </span>
            )
          }
        />
      </Groupe>
      {guide && (
        <GuideCollage
          granted={granted}
          error={error}
          openSettings={() => void request("accessibility")}
          close={() => {
            setGuide(false);
            setError(null);
          }}
        />
      )}
    </>
  );
};

/**
 * macOS first launch, and any launch where the microphone is missing: asks
 * for it, offers the automatic paste, and lets the user through once the
 * microphone is granted. The other apps' sound is optional: macOS asks for it at the
 * first meeting recording, so it only gets a button once refused.
 */
export const Autorisations = ({
  onTerminer,
}: {
  /** `pret`: the microphone is granted. */
  onTerminer: (pret: boolean) => void;
}) => {
  const { t } = useTranslation("accueil");
  const autorisations = useAutorisationsMac(true);
  const { etat } = autorisations;
  const indicationId = useId();

  const pret = etat !== null && necessaires(etat);

  return (
    <div className="relative isolate flex h-screen cursor-default select-none overflow-hidden text-corps text-encre-corps">
      <Fond />
      <BarreTitre />
      <main className="relative flex min-w-0 flex-1 overflow-y-auto pt-titre">
        <div className="m-auto flex w-full max-w-165 flex-col gap-bloc px-page py-bloc animate-ecran">
          <EnteteEtape
            legende={t("permissions.legende")}
            titre={t("permissions.titre")}
            texte={t("permissions.texte")}
            droite={<ChoixLangue largeur={120} />}
          />

          <ListeAutorisations autorisations={autorisations} />

          <footer className="flex flex-wrap items-center gap-moyen pt-serre">
            <p
              id={indicationId}
              aria-live="polite"
              className="min-w-0 flex-1 text-corps text-encre-second"
            >
              {pret ? t("permissions.pret") : t("permissions.bilan")}
            </p>
            {!pret && (
              <Bouton variante="fantome" onClick={() => onTerminer(false)}>
                {t("pied.passer")}
              </Bouton>
            )}
            <Bouton
              variante="plein"
              disabled={!pret}
              aria-describedby={indicationId}
              onClick={() => onTerminer(true)}
            >
              {t("pied.continuer")}
            </Bouton>
          </footer>
        </div>
      </main>
    </div>
  );
};

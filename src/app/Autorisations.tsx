import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Access, MacPermission } from "@/bindings";
import { EnteteEtape } from "./priseEnMain/Cadre";
import { Bandeau, Bouton, Groupe, Icone } from "@/ui";
import { BarreTitre } from "./BarreTitre";
import { ChoixLangue } from "./ChoixLangue";
import { Fond } from "./Shell";
import {
  necessaires,
  useAutorisationsMac,
  type AutorisationsMac,
} from "./useAutorisationsMac";

interface LigneProps {
  icone: ReactNode;
  titre: string;
  aide: string;
  /** What the right side shows when the permission is not granted. */
  action: ReactNode;
  acces: Access;
}

/**
 * One permission: glyph, name and why, then its state on the right. The
 * state is a live region, so a grant made in System Settings is announced.
 */
const Ligne = ({ icone, titre, aide, action, acces }: LigneProps) => {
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
        {acces === "granted" ? (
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
  onErreur,
}: {
  autorisations: AutorisationsMac;
  onErreur: (message: string | null) => void;
}) => {
  const { t } = useTranslation("accueil");
  const { etat, accessibiliteDemandee, demander } = autorisations;
  // The microphone's prompt comes first, so two system prompts never show at
  // once. Once it was answered, even refused, the paste is asked on its
  // own: the two are independent (audit MW-09).
  const attendMicro = etat?.microphone === "not_asked";

  const bouton = (permission: MacPermission, libelle: string) => (
    <Bouton
      variante="doux"
      // The paste waits for the microphone's first prompt only.
      disabled={permission === "accessibility" && attendMicro}
      onClick={() => {
        onErreur(null);
        void demander(permission);
      }}
    >
      {libelle}
    </Bouton>
  );

  const micro = etat?.microphone ?? "unknown";
  const accessibilite = etat?.accessibility ?? "unknown";
  const sonSysteme = etat?.system_audio ?? "unknown";

  return (
    <>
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
          aide={
            accessibilite === "granted"
              ? t("permissions.accessibiliteOk")
              : accessibiliteDemandee
                ? t("permissions.accessibiliteAttente")
                : t("permissions.accessibiliteAide")
          }
          acces={accessibilite}
          action={bouton(
            "accessibility",
            accessibiliteDemandee
              ? t("permissions.ouvrir")
              : t("permissions.autoriser"),
          )}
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
  const [erreur, setErreur] = useState<string | null>(null);
  const autorisations = useAutorisationsMac(true, (message) =>
    setErreur(t("permissions.demandeEchec", { message })),
  );
  const { etat, echec } = autorisations;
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

          {echec && <Bandeau message={t("permissions.echec")} />}
          {erreur && <Bandeau message={erreur} />}

          <ListeAutorisations
            autorisations={autorisations}
            onErreur={setErreur}
          />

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

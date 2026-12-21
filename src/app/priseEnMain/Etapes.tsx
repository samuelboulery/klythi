import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import type { ShortcutActivation } from "@/bindings";
import { RaccourciDictee } from "@/ecrans/reglages/controles";
import { useKlythi } from "@/ecrans/reglages/useKlythi";
import { useSettings } from "@/hooks/useSettings";
import { useModelStore } from "@/stores/modelStore";
import { Bandeau, Bouton, Groupe, Icone, Interrupteur, Rangee, cx } from "@/ui";
import { ListeAutorisations } from "../Autorisations";
import { ChoixLangue } from "../ChoixLangue";
import type { AutorisationsMac } from "../useAutorisationsMac";
import { EnteteEtape, LigneInfo } from "./Cadre";
import { useRaccourci } from "./Dictee";
import { useModeleTexte } from "./ModeleEtape";

/** What Klythi listens to and keeps, before anything is recorded. */
export const EtapeBienvenue = () => {
  const { t } = useTranslation("accueil");
  return (
    <>
      <EnteteEtape
        legende={t("bienvenue.legende")}
        titre={t("bienvenue.titre")}
        texte={t("bienvenue.texte")}
        droite={<ChoixLangue largeur={120} />}
      />
      <Groupe titre={t("bienvenue.ecoute")}>
        <LigneInfo
          icone={<Icone symbole="mic" cote={16} />}
          titre={t("bienvenue.micro")}
          aide={t("bienvenue.microAide")}
        />
        <LigneInfo
          icone={<Icone symbole="waveform" cote={16} epaisseur={1.5} />}
          titre={t("bienvenue.son")}
          aide={t("bienvenue.sonAide")}
        />
      </Groupe>
      <Groupe titre={t("bienvenue.garde")}>
        <LigneInfo
          icone={<Icone symbole="internaldrive" cote={16} epaisseur={1.5} />}
          titre={t("bienvenue.local")}
          aide={t("bienvenue.localAide")}
        />
      </Groupe>
    </>
  );
};

/** macOS: the microphone and Accessibility, asked in order. */
export const EtapeAutorisations = ({
  autorisations,
}: {
  autorisations: AutorisationsMac;
}) => {
  const { t } = useTranslation("accueil");
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <>
      <EnteteEtape
        legende={t("autorisations.legende")}
        titre={t("autorisations.titre")}
        texte={t("autorisations.texte")}
      />
      {autorisations.echec && <Bandeau message={t("permissions.echec")} />}
      {erreur && <Bandeau message={erreur} />}
      <ListeAutorisations autorisations={autorisations} onErreur={setErreur} />
    </>
  );
};

const GESTES: ShortcutActivation[] = [
  "push_to_talk",
  "toggle",
  "hold_or_toggle",
];

/** The dictation shortcut, changeable here, and how it is pressed. */
export const EtapeRaccourci = () => {
  const { t } = useTranslation("accueil");
  const { t: tc } = useTranslation("commun");
  const { settings, updateSetting } = useSettings();
  const nom = useId();
  const activation = settings?.shortcut_activation ?? "hold_or_toggle";
  return (
    <>
      <EnteteEtape
        legende={t("raccourci.legende")}
        titre={t("raccourci.titre")}
        texte={t("raccourci.texte")}
      />
      <Groupe>
        <Rangee libelle={t("raccourci.touche")}>
          <RaccourciDictee titre={t("raccourci.touche")} />
        </Rangee>
      </Groupe>
      <fieldset className="flex flex-col gap-petit">
        <legend className="mb-petit text-legende uppercase text-encre-second">
          {t("raccourci.comment")}
        </legend>
        <div className="grid grid-cols-3 gap-petit">
          {GESTES.map((g) => (
            <label
              key={g}
              className={cx(
                "mouvement-doux flex cursor-pointer items-start gap-petit rounded-ligne border p-moyen transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-obsidienne",
                activation === g
                  ? "border-surface-contour bg-surface-choisie"
                  : "border-arete-controle bg-surface-effleuree hover:border-arete-survol",
              )}
            >
              <input
                type="radio"
                name={nom}
                checked={activation === g}
                onChange={() => void updateSetting("shortcut_activation", g)}
                className="mt-fin accent-accent-plein"
              />
              <span className="flex flex-col gap-fin">
                <span className="text-corps text-encre-titre">
                  {tc(`gestes.${g}`)}
                </span>
                <span className="text-corps text-encre-second">
                  {tc(`gestes.${g}Aide`)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
};

/** A video call, the pastille on the edge, and the offer it makes. */
const Illustration = () => {
  const { t } = useTranslation("accueil");
  return (
    <div
      aria-hidden="true"
      className="surface-taillee relative h-50 overflow-hidden rounded-carte"
    >
      <div className="absolute top-moyen bottom-moyen left-page grid w-90 grid-cols-2 gap-demi rounded-ligne border border-arete-controle bg-surface-repos p-petit pt-page">
        <span className="absolute top-petit left-moyen flex gap-demi">
          <span className="size-2 rounded-full bg-surface-piste" />
          <span className="size-2 rounded-full bg-surface-piste" />
          <span className="size-2 rounded-full bg-surface-piste" />
        </span>
        <span className="grid place-items-center rounded-controle bg-surface-repos text-voix-2">
          <Icone symbole="person.2" cote={30} />
        </span>
        <span className="grid place-items-center rounded-controle bg-surface-repos text-voix-1">
          <Icone symbole="person.2" cote={30} />
        </span>
      </div>
      <div className="absolute top-[52px] right-[52px] flex w-44 animate-flottant flex-col gap-petit rounded-ligne border border-arete-bandeau bg-surface-taillee p-moyen shadow-flottant">
        <span className="text-corps text-encre-titre">
          {t("reunions.detectee")}
        </span>
        <span className="flex gap-demi">
          <span className="rounded-touche bg-accent-plein px-petit py-fin text-legende text-blanc">
            {t("reunions.enregistrer")}
          </span>
          <span className="rounded-touche bg-surface-bouton px-petit py-fin text-legende text-encre-corps">
            {t("reunions.ignorer")}
          </span>
        </span>
      </div>
      <div className="absolute top-16 right-0 grid h-18 w-[34px] place-items-center rounded-l-ligne border border-r-0 border-arete-survol bg-encoche">
        <span className="size-4 rounded-full border-2 border-accent-obsidienne" />
      </div>
    </div>
  );
};

/** Meetings: what the pastille does, and whether it offers to record. */
export const EtapeReunions = () => {
  const { t } = useTranslation("accueil");
  const { reglages, modifier } = useKlythi();
  return (
    <>
      <EnteteEtape
        legende={t("reunions.legende")}
        titre={t("reunions.titre")}
        texte={t("reunions.texte")}
      />
      <Illustration />
      <Groupe>
        <Rangee
          libelle={t("reunions.detecter")}
          aide={t("reunions.detecterAide")}
        >
          <Interrupteur
            actif={reglages?.meeting.detect_calls ?? true}
            disabled={!reglages}
            onChange={(v) =>
              void modifier((s) => {
                s.meeting.detect_calls = v;
              })
            }
          />
        </Rangee>
        <LigneInfo titre={t("reunions.notes")} aide={t("reunions.notesAide")} />
      </Groupe>
    </>
  );
};

/**
 * What is set, and what is left to try. Without a model nothing can be
 * written yet: the title says so and the row offers one (UX-PE05).
 */
export const EtapePret = ({
  dicteeReussie,
  onChoisirModele,
}: {
  dicteeReussie: boolean;
  onChoisirModele: () => void;
}) => {
  const { t } = useTranslation("accueil");
  const { t: tc } = useTranslation("commun");
  const { libelle, activation } = useRaccourci();
  const models = useModelStore((s) => s.models);
  const courant = useModelStore((s) => s.currentModel);
  const telechargements = useModelStore((s) => s.downloadingModels);
  const { pret: textePret } = useModeleTexte();
  const { reglages } = useKlythi();
  const nomDe = (id: string) => models.find((m) => m.id === id)?.name ?? id;
  const enCours = Object.keys(telechargements)[0];
  const modele = courant
    ? nomDe(courant)
    : enCours
      ? t("pret.telechargement", { nom: nomDe(enCours) })
      : t("pret.aucun");
  const detecter = reglages?.meeting.detect_calls ?? true;
  const sansModele = !courant && !enCours;

  const lignes = [
    {
      nom: t("pret.modele"),
      valeur: modele,
      ok: courant !== "",
      action: sansModele && (
        <Bouton onClick={onChoisirModele}>{t("pret.choisirModele")}</Bouton>
      ),
    },
    {
      nom: t("pret.raccourci"),
      valeur: `${libelle} · ${tc(`gestes.${activation}`)}`,
      ok: libelle !== "",
    },
    {
      nom: t("pret.dictee"),
      valeur: dicteeReussie ? t("pret.reussie") : t("pret.aEssayer"),
      ok: dicteeReussie,
    },
    {
      nom: t("pret.modes"),
      valeur: textePret ? t("pret.texteOk") : t("pret.texteNon"),
      ok: textePret,
    },
    {
      nom: t("pret.reunions"),
      valeur: detecter ? t("pret.proposees") : t("pret.manuelles"),
      ok: true,
    },
  ];

  return (
    <>
      <EnteteEtape
        legende={t("pret.legende")}
        titre={sansModele ? t("pret.titreSansModele") : t("pret.titre")}
        texte={
          sansModele
            ? t("pret.texteSansModele")
            : type() === "macos"
              ? t("pret.texte")
              : t("pret.texteWindows")
        }
      />
      <Groupe>
        {lignes.map((l) => (
          <LigneInfo
            key={l.nom}
            icone={
              l.ok ? (
                <Icone
                  symbole="checkmark"
                  cote={14}
                  className="text-accent-obsidienne"
                />
              ) : (
                <span className="size-1.5 rounded-full bg-encre-second" />
              )
            }
            titre={l.nom}
            fin={
              <span className="flex items-center gap-moyen">
                <span className="text-corps text-encre-second">{l.valeur}</span>
                {"action" in l && l.action}
              </span>
            }
          />
        ))}
      </Groupe>
      <p className="text-corps text-encre-second">{t("pret.revoir")}</p>
    </>
  );
};

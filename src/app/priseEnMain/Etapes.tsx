import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import type { ShortcutActivation } from "@/bindings";
import { RaccourciDictee } from "@/ecrans/reglages/controles";
import { useKlythi } from "@/ecrans/reglages/useKlythi";
import { useSettings } from "@/hooks/useSettings";
import { useModelStore } from "@/stores/modelStore";
import {
  Bandeau,
  Bouton,
  Choix,
  Groupe,
  Icone,
  Interrupteur,
  Rangee,
} from "@/ui";
import { ListeAutorisations } from "../Autorisations";
import type { AutorisationsMac } from "../useAutorisationsMac";
import { EnteteEtape, LigneInfo } from "./Cadre";
import { useRaccourci } from "./Dictee";
import { Illustration } from "./Illustration";
import { useModeleTexte } from "./ModeleEtape";

/** macOS: the microphone, then the automatic paste for who wants it. */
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
      <EnteteEtape titre={t("raccourci.titre")} texte={t("raccourci.texte")} />
      <Groupe liste>
        <Rangee libelle={t("raccourci.touche")}>
          <RaccourciDictee titre={t("raccourci.touche")} />
        </Rangee>
      </Groupe>
      <div className="flex flex-col gap-petit">
        <p id={nom} className="text-legende uppercase text-encre-second">
          {t("raccourci.comment")}
        </p>
        <Choix
          aria-labelledby={nom}
          compacte
          className="grid gap-petit"
          valeur={activation}
          onChange={(g) => void updateSetting("shortcut_activation", g)}
          options={GESTES.map((g) => ({
            valeur: g,
            contenu: (
              <span className="flex flex-col gap-fin">
                <span className="text-corps font-semibold text-encre-titre">
                  {tc(`gestes.${g}`)}
                </span>
                <span className="text-corps text-encre-second">
                  {tc(`gestes.${g}Aide`)}
                </span>
              </span>
            ),
          }))}
        />
      </div>
    </>
  );
};

/** Meetings: what the pastille does, and whether it offers to record. */
export const EtapeReunions = () => {
  const { t } = useTranslation("accueil");
  const { reglages, modifier } = useKlythi();
  return (
    <>
      <EnteteEtape titre={t("reunions.titre")} texte={t("reunions.texte")} />
      <Illustration />
      <Groupe liste>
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
        <Rangee libelle={t("reunions.notes")} aide={t("reunions.notesAide")} />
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
        titre={sansModele ? t("pret.titreSansModele") : t("pret.titre")}
        texte={
          sansModele
            ? t("pret.texteSansModele")
            : type() === "macos"
              ? t("pret.texte")
              : t("pret.texteWindows")
        }
      />
      <Groupe liste>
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
              <span className="flex flex-wrap items-center justify-end gap-petit">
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

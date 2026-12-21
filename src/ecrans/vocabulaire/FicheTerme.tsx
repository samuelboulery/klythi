import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { VocabularyTerm } from "@/bindings";
import { Bouton, ChampTexte, Selecteur } from "@/ui";
import { termFields, type TermFields } from "./termDrafts";
import { TYPES, aliasDepuis } from "./logique";

interface Props {
  /** The term edited, or null for a new one. */
  terme: VocabularyTerm | null;
  /** Only the Vocabulary screen keeps a draft across navigation. */
  draft?: TermFields;
  onChange?: (fields: TermFields) => void;
  conflict?: boolean;
  /** A refusal to show (a duplicate, a failed save). */
  erreur: string | null;
  onValider: (terme: VocabularyTerm) => void;
  onAnnuler: () => void;
  onRetirer?: () => void;
  /** A prefilled term that is not in the list yet. */
  nouveau?: boolean;
  /** Shown above the buttons (an option of the caller). */
  enPlus?: ReactNode;
}

/** The form of one term: how it is written, how it is heard, its kind. */
export const FicheTerme = ({
  terme,
  draft,
  onChange,
  conflict,
  erreur,
  onValider,
  onAnnuler,
  onRetirer,
  nouveau = !terme,
  enPlus,
}: Props) => {
  const { t } = useTranslation("vocabulaire");
  const [local, setLocal] = useState(() => termFields(terme));
  const fields = draft ?? (onChange ? termFields(terme) : local);
  const change = (patch: Partial<TermFields>) =>
    (onChange ?? setLocal)({ ...fields, ...patch });
  const { form: forme, aliases: alias, kind: type } = fields;
  const valider = () => {
    if (conflict || !forme.trim()) return;
    onValider({ form: forme.trim(), aliases: aliasDepuis(alias), kind: type });
  };
  return (
    <form
      className="flex flex-col gap-moyen"
      onSubmit={(e) => {
        e.preventDefault();
        valider();
      }}
      onKeyDown={(e) => e.key === "Escape" && onAnnuler()}
    >
      <div className="flex flex-wrap gap-petit">
        <label className="flex min-w-40 flex-1 flex-col gap-serre text-corps text-encre-second">
          {t("fiche.forme")}
          <ChampTexte
            autoFocus
            readOnly={conflict}
            value={forme}
            placeholder={t("fiche.formeExemple")}
            invalide={!!erreur}
            onChange={(e) => change({ form: e.target.value })}
          />
        </label>
        <label className="flex min-w-50 flex-[2] flex-col gap-serre text-corps text-encre-second">
          {t("fiche.alias")}
          <ChampTexte
            readOnly={conflict}
            value={alias}
            placeholder={t("fiche.aliasExemple")}
            title={t("fiche.aliasAide")}
            onChange={(e) => change({ aliases: e.target.value })}
          />
        </label>
      </div>
      <p className="text-corps text-encre-second">{t("fiche.aliasAide")}</p>
      {enPlus}
      {erreur && (
        <p role="alert" className="text-corps text-encre-corps">
          {erreur}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-petit">
        <label className="flex items-center gap-petit text-corps text-encre-second">
          {t("fiche.type")}
          <Selecteur
            disabled={conflict}
            largeur={150}
            valeur={type}
            onChange={(kind) => change({ kind })}
            options={TYPES.map((k) => ({
              valeur: k,
              libelle: t(`types.${k}`),
            }))}
          />
        </label>
        <span className="flex-1" />
        {onRetirer && !conflict && (
          <Bouton variante="fantome" onClick={onRetirer}>
            {t("fiche.retirer")}
          </Bouton>
        )}
        <Bouton variante="fantome" onClick={onAnnuler}>
          {t("fiche.annuler")}
        </Bouton>
        <Bouton type="submit" disabled={conflict || !forme.trim()}>
          {nouveau ? t("fiche.ajouter") : t("fiche.enregistrer")}
        </Bouton>
      </div>
    </form>
  );
};

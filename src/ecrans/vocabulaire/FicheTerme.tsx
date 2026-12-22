import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { VocabularyTerm } from "@/bindings";
import { Bouton, ChampTexte, Selecteur, cx } from "@/ui";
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
  detail?: boolean;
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
  detail = false,
  enPlus,
}: Props) => {
  const { t } = useTranslation("vocabulaire");
  const [local, setLocal] = useState(() => termFields(terme));
  const fields = draft ?? (onChange ? termFields(terme) : local);
  const change = (patch: Partial<TermFields>) =>
    (onChange ?? setLocal)({ ...fields, ...patch });
  const { form: forme, aliases: alias, kind: type } = fields;
  const label = detail
    ? "flex flex-col gap-petit text-corps font-medium text-encre-titre"
    : "flex flex-col gap-serre text-corps text-encre-second";
  const valider = () => {
    if (conflict || !forme.trim()) return;
    onValider({ form: forme.trim(), aliases: aliasDepuis(alias), kind: type });
  };
  return (
    <form
      className={cx("flex flex-col", detail ? "gap-5" : "gap-moyen")}
      onSubmit={(e) => {
        e.preventDefault();
        valider();
      }}
      onKeyDown={(e) => e.key === "Escape" && onAnnuler()}
    >
      <div
        className={detail ? "flex flex-col gap-5" : "flex flex-wrap gap-petit"}
      >
        <label className={cx(label, !detail && "min-w-40 flex-1")}>
          {t(detail ? "fiche.orthographe" : "fiche.forme")}
          <ChampTexte
            autoFocus
            className={
              detail ? "bg-surface-taillee! px-moyen font-normal" : undefined
            }
            readOnly={conflict}
            value={forme}
            placeholder={t("fiche.formeExemple")}
            invalide={!!erreur}
            onChange={(e) => change({ form: e.target.value })}
          />
        </label>
        <label className={cx(label, !detail && "min-w-50 flex-[2]")}>
          {t(detail ? "fiche.prononciation" : "fiche.alias")}
          <ChampTexte
            className={
              detail ? "bg-surface-taillee! px-moyen font-normal" : undefined
            }
            readOnly={conflict}
            value={alias}
            placeholder={t("fiche.aliasExemple")}
            title={t("fiche.aliasAide")}
            onChange={(e) => change({ aliases: e.target.value })}
          />
        </label>
      </div>
      <p className="text-meta text-encre-second">{t("fiche.aliasAide")}</p>
      {enPlus}
      {erreur && (
        <p role="alert" className="text-corps text-encre-corps">
          {erreur}
        </p>
      )}
      <div
        className={
          detail
            ? "flex flex-col gap-5"
            : "flex flex-wrap items-center gap-petit"
        }
      >
        <label
          className={
            detail
              ? "flex flex-col gap-petit text-corps font-medium text-encre-titre [&>span]:min-w-full [&>span]:max-w-full [&_select]:bg-surface-taillee"
              : "flex items-center gap-petit text-corps text-encre-second"
          }
        >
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
        <div
          className={cx(
            "flex flex-wrap items-center gap-petit",
            !detail && "ml-auto flex-row-reverse",
          )}
        >
          <Bouton
            variante={detail ? "plein" : "doux"}
            type="submit"
            disabled={conflict || !forme.trim()}
          >
            {detail
              ? t("fiche.valider")
              : nouveau
                ? t("fiche.ajouter")
                : t("fiche.enregistrer")}
          </Bouton>
          <Bouton variante={detail ? "doux" : "fantome"} onClick={onAnnuler}>
            {t("fiche.annuler")}
          </Bouton>
          {onRetirer && !conflict && (
            <Bouton
              variante="fantome"
              className="text-erreur!"
              data-destructive
              onClick={onRetirer}
            >
              {t("fiche.retirer")}
            </Bouton>
          )}
        </div>
      </div>
    </form>
  );
};

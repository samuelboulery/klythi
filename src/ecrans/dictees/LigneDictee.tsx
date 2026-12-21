import { useTranslation } from "react-i18next";
import type { Dictation } from "@/bindings";
import { Bouton, LigneListe, cx } from "@/ui";
import { motsDe } from "./liste";
import { Icone } from "@/ui/icones/Icone";

/**
 * One dictation of the history (Mac: LigneHistorique in VueHistorique.swift):
 * time, text on one line, app, word count. A click opens the detail; copy and
 * delete show on hover and on keyboard focus, in place of the app and the
 * word count: no plate of their own, so the row's corners and its hover
 * background stay the only ones, and the text keeps its distance. The row
 * is named by what it shows, app and word count included (audit A11Y-04);
 * its buttons carry its time, or a list of buttons reads "Copy" eight times
 * (audit A11Y-13).
 */
export const LigneDictee = ({
  entree,
  heure,
  copiee = false,
  surOuvrir,
  surCopier,
  surSupprimer,
}: {
  entree: Dictation;
  heure: string;
  /** Just copied: the button says so for a moment (audit U10). */
  copiee?: boolean;
  surOuvrir: () => void;
  surCopier: () => void;
  surSupprimer: () => void;
}) => {
  const { t } = useTranslation("dictees");
  const masque = cx(
    "mouvement-doux transition-opacity group-focus-within:opacity-0 group-hover:opacity-0",
    copiee && "opacity-0",
  );
  return (
    <LigneListe
      uneLigne
      onClick={surOuvrir}
      actionsVisibles={copiee}
      actions={
        <>
          <Bouton
            variante="icone"
            aria-label={t(copiee ? "ligne.copiee" : "ligne.copier", {
              heure,
            })}
            title={t("ligne.copierAide")}
            onClick={surCopier}
            icone={
              copiee ? (
                <Icone symbole="checkmark" cote={14} />
              ) : (
                <Icone symbole="doc.on.doc" cote={14} />
              )
            }
          />
          <Bouton
            variante="icone"
            aria-label={t("ligne.supprimer", { heure })}
            title={t("ligne.supprimerAide")}
            onClick={surSupprimer}
            icone={<Icone symbole="trash" cote={14} />}
          />
        </>
      }
    >
      <span className="text-corps text-encre-second tabular-nums">{heure}</span>
      <span className="min-w-0 flex-1 truncate text-corps text-encre-corps">
        {entree.text}
      </span>
      <span
        className={cx(
          "w-17 shrink-0 truncate text-right text-corps text-encre-second",
          masque,
        )}
      >
        {entree.app_name ?? ""}
      </span>
      <span
        className={cx(
          "w-16 shrink-0 text-right text-corps text-encre-second tabular-nums",
          masque,
        )}
      >
        {t("derniere.mots", { count: motsDe(entree.text) })}
      </span>
    </LigneListe>
  );
};

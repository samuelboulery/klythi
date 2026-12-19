import { Check, Copy, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Dictation } from "@/bindings";
import { Bouton, cx } from "@/ui";
import { motsDe } from "./liste";

/**
 * One dictation of the history (Mac: LigneHistorique in VueHistorique.swift):
 * time, text on one line, app, word count. A click opens the detail; copy and
 * delete show on hover and on keyboard focus.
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
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={surOuvrir}
        aria-label={t("ligne.ouvrir", { heure, texte: entree.text })}
        className="focus-contour mouvement-doux flex min-h-[40px] w-full cursor-pointer items-center gap-moyen rounded-carte px-large py-moyen text-left transition-colors hover:bg-surface-effleuree"
      >
        <span className="text-corps text-encre-titre tabular-nums">
          {heure}
        </span>
        <span className="min-w-0 flex-1 truncate text-corps text-encre-corps">
          {entree.text}
        </span>
        <span className="w-[68px] shrink-0 truncate text-right text-corps text-encre-second">
          {entree.app_name ?? ""}
        </span>
        <span className="w-[64px] shrink-0 text-right text-corps text-encre-second tabular-nums">
          {t("derniere.mots", { count: motsDe(entree.text) })}
        </span>
      </button>
      <div
        className={cx(
          "surface-taillee pointer-events-none absolute inset-y-0 right-0 flex items-center gap-petit rounded-r-carte border-0 pr-moyen pl-large opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 mouvement-doux transition-opacity",
          copiee && "pointer-events-auto opacity-100",
        )}
      >
        <Bouton
          variante="icone"
          aria-label={copiee ? t("ligne.copiee") : t("ligne.copier")}
          title={t("ligne.copierAide")}
          onClick={surCopier}
          icone={
            copiee ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )
          }
        />
        <Bouton
          variante="icone"
          aria-label={t("ligne.supprimer")}
          title={t("ligne.supprimerAide")}
          onClick={surSupprimer}
          icone={<Trash2 size={14} aria-hidden="true" />}
        />
      </div>
    </div>
  );
};

import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Bouton, Feuille, Icone } from "@/ui";

export function WordGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container mb-petit">
      <ul className="grid grid-cols-1 gap-x-bloc @[672px]:grid-cols-2 @[672px]:[&>li:nth-child(2)]:border-t-0">
        {children}
      </ul>
    </div>
  );
}

export function WordRow({
  title,
  rowKey = title,
  detail,
  draft,
  onClick,
}: {
  title: string;
  rowKey?: string;
  detail: ReactNode;
  draft?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation("vocabulaire");
  return (
    <li className="min-w-0 border-arete-filet not-first:border-t only:col-span-full">
      <button
        type="button"
        className="focus-contour mouvement-doux flex h-full w-full cursor-pointer items-start gap-petit rounded-ligne px-moyen py-petit text-left transition-colors hover:bg-nav-active"
        data-search-result
        data-word={rowKey}
        onClick={onClick}
      >
        <span className="sr-only">{t("termes.prefixe")} </span>
        <span className="flex min-w-0 flex-1 flex-col gap-fin">
          <span className="text-nom font-[550] wrap-anywhere text-encre-titre">
            {title}
          </span>
          <span className="text-corps font-[450] wrap-anywhere text-encre-second">
            {detail}
          </span>
        </span>
        {draft && (
          <span className="text-meta text-encre-second">
            {t("fiche.brouillon")}
          </span>
        )}
      </button>
    </li>
  );
}

export function VocabularySheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const { t } = useTranslation("vocabulaire");
  return (
    <Feuille trame idTitre={id} onFermer={onClose}>
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-moyen">
          <h2
            id={id}
            className="font-display text-2xl font-semibold tracking-tight text-encre-titre"
          >
            {title}
          </h2>
          <Bouton
            variante="icone"
            aria-label={t("fermer")}
            onClick={onClose}
            icone={<Icone symbole="xmark" cote={18} />}
          />
        </div>
        {children}
      </div>
    </Feuille>
  );
}

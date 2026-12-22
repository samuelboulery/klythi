import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Bouton, cx, Feuille, Icone } from "@/ui";
import { PixelTile } from "@/ui/PixelTile";

export function WordRow({
  tileIndex,
  title,
  rowKey = title,
  detail,
  draft,
  onClick,
}: {
  tileIndex?: number;
  title: string;
  rowKey?: string;
  detail: ReactNode;
  draft?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation("vocabulaire");
  const compact = tileIndex === undefined;
  return (
    <li
      className={
        compact
          ? "min-w-0 border-arete-filet not-first:border-t only:col-span-full"
          : "relative hover:before:opacity-0 hover:[&+li]:before:opacity-0 not-first:before:absolute not-first:before:inset-x-petit not-first:before:top-0 not-first:before:h-px not-first:before:bg-arete-filet"
      }
    >
      <button
        type="button"
        className={cx(
          "focus-contour mouvement-doux flex w-full cursor-pointer rounded-ligne px-moyen text-left transition-colors hover:bg-nav-active",
          compact
            ? "h-full items-start gap-petit py-petit"
            : "min-h-[83px] items-center gap-large py-large hover:[&>span[aria-hidden]]:bg-transparent [&_svg]:mouvement-doux [&_svg]:transition-transform motion-safe:hover:[&_svg]:-translate-y-fin max-ample:min-h-[69px] max-ample:gap-moyen max-ample:px-0 max-ample:py-moyen",
        )}
        data-search-result
        data-word={rowKey}
        onClick={onClick}
      >
        <span className="sr-only">{t("termes.prefixe")} </span>
        {!compact && <PixelTile seed={tileIndex} />}
        <span
          className={cx(
            "flex min-w-0 flex-1 flex-col",
            compact ? "gap-fin" : "gap-serre",
          )}
        >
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

import { useTranslation } from "react-i18next";
import { cx } from "./cx";

/** Trame signature. Sizing in em keeps the mark aligned at every scale. */
export function Marque({
  symboleSeul = false,
  className,
}: {
  symboleSeul?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("commun");
  return (
    <span
      aria-hidden={symboleSeul || undefined}
      className={cx(
        "inline-flex items-center gap-[0.3125em] font-display font-[650] leading-none tracking-[-0.02em] text-encre-titre",
        className,
      )}
    >
      <svg
        aria-hidden="true"
        width="1em"
        height="1em"
        viewBox="0 0 32 32"
        className="shrink-0 translate-y-[0.0625em]"
      >
        <path
          stroke="currentColor"
          strokeWidth="5"
          fill="none"
          d="M3 9v14M11 1v30M19 6v20M27 1v12m0 6v12"
        />
      </svg>
      {!symboleSeul && t("marque")}
    </span>
  );
}

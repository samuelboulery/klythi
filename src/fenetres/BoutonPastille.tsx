import type { ReactNode } from "react";
import { cx, Icone, type Symbole } from "@/ui";

export interface BoutonPastilleProps {
  /** A drawn glyph alone (the title is then its accessible name), or the title as text. */
  symbole?: Symbole;
  titre: string;
  /** Tooltip; the title by default. */
  aide?: string;
  principal?: boolean;
  /** Notebook header and note entry sit outside the narrow rail. */
  large?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children?: ReactNode;
}

/**
 * Button of the pastille and the carnet: the glyph, or its title alone.
 * The proposal uses the filled primary action.
 */
export const BoutonPastille = ({
  symbole,
  titre,
  aide,
  principal = false,
  large = false,
  disabled = false,
  onClick,
}: BoutonPastilleProps) => (
  <button
    type="button"
    aria-label={titre}
    title={aide ?? titre}
    disabled={disabled}
    onClick={onClick}
    data-stop={symbole === "stop" || undefined}
    data-principal={principal || undefined}
    className={cx(
      "focus-contour mouvement-vif flex shrink-0 cursor-pointer items-center justify-center rounded-controle transition-[background-color,color,scale] active:scale-97 disabled:cursor-default disabled:opacity-desactive",
      large ? (symbole === "xmark" ? "size-9" : "size-controle") : "h-controle",
      symbole ? !large && "w-controle" : "px-petit text-second font-medium",
      principal
        ? "bg-accent-plein text-encre-sur-plein hover:bg-accent-plein-survol"
        : cx(
            "enabled:hover:bg-surface-survol enabled:hover:text-accent",
            symbole !== "xmark" && "bg-surface-repos",
            symbole === "stop" ? "text-erreur" : "text-encre-corps",
          ),
    )}
  >
    {symbole ? <Icone symbole={symbole} cote={large ? 16 : 14} /> : titre}
  </button>
);

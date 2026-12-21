import { useTranslation } from "react-i18next";
import { Icone } from "./icones/Icone";

export interface ChampRechercheProps {
  valeur: string;
  onChange: (valeur: string) => void;
  /** Placeholder, also the accessible name. Defaults to "Rechercher". */
  invite?: string;
  /** Width in px. */
  largeur?: number;
}

/**
 * Search field of a screen. It sits in the page, never in the title bar.
 * Its edge is a field's (3:1), and the typing field draws the focus ring of
 * every control around the whole box.
 */
export const ChampRecherche = ({
  valeur,
  onChange,
  invite,
  largeur,
}: ChampRechercheProps) => {
  const { t } = useTranslation("commun");
  const nom = invite ?? t("recherche.invite");
  return (
    <div
      style={{ width: largeur ?? "100%" }}
      className="mouvement-doux flex h-recherche min-w-30 max-w-full shrink items-center gap-petit rounded-controle border border-arete-champ bg-surface-taillee pl-moyen transition-colors has-[input:focus]:bg-surface-survol has-[input:focus]:outline-2 has-[input:focus]:outline-offset-1 has-[input:focus]:outline-accent has-[input:focus]:outline-solid"
    >
      <Icone
        symbole="magnifyingglass"
        cote={18}
        className="shrink-0 text-encre-second"
      />
      <input
        type="search"
        // A search is no prose: macOS would lay its correction over the list.
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && valeur) {
            e.stopPropagation();
            onChange("");
          }
        }}
        placeholder={nom}
        aria-label={nom}
        className="h-full min-w-0 flex-1 bg-transparent text-corps text-encre-titre outline-none placeholder:text-encre-second [&::-webkit-search-cancel-button]:hidden"
      />
      {valeur ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t("recherche.effacer")}
          className="focus-contour grid size-controle shrink-0 cursor-pointer place-items-center rounded-controle text-encre-second hover:text-encre-titre"
        >
          <Icone symbole="xmark.circle" cote={18} />
        </button>
      ) : (
        <span className="w-petit" />
      )}
    </div>
  );
};

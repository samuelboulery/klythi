import {
  useLayoutEffect,
  useRef,
  useState,
  type SelectHTMLAttributes,
} from "react";
import { Icone } from "./icones/Icone";

/** Room the native control keeps around its label, inside its padding. */
const RETRAIT_NATIF = 4;
/** A picker never grows past this: past it, the label is cut. */
const PLAFOND = 320;

/** Width the control needs for its longest label: the label in the control's
 * own font, measured in the page (a canvas would not resolve the system font
 * stack), and the padding and border it is drawn with. */
const largeurVoulue = (select: HTMLSelectElement, libelles: string[]) => {
  const s = getComputedStyle(select);
  const sonde = document.createElement("span");
  Object.assign(sonde.style, {
    position: "absolute",
    visibility: "hidden",
    whiteSpace: "pre",
    fontFamily: s.fontFamily,
    fontSize: s.fontSize,
    fontWeight: s.fontWeight,
    letterSpacing: s.letterSpacing,
  });
  document.body.append(sonde);
  let max = 0;
  for (const libelle of libelles) {
    sonde.textContent = libelle;
    max = Math.max(max, sonde.getBoundingClientRect().width);
  }
  sonde.remove();
  const bords = [
    s.paddingLeft,
    s.paddingRight,
    s.borderLeftWidth,
    s.borderRightWidth,
  ].reduce((somme, v) => somme + parseFloat(v), RETRAIT_NATIF);
  return Math.ceil(max + bords);
};

export interface OptionSelecteur<T extends string> {
  valeur: T;
  libelle: string;
}

export interface SelecteurProps<T extends string> extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "value" | "onChange" | "children"
> {
  options: OptionSelecteur<T>[];
  valeur: T;
  onChange: (valeur: T) => void;
  /** Narrowest width in px, as on the Mac. The picker grows, up to 320,
   * so that its longest option is never cut (UI audit, ESP-22). */
  largeur?: number;
}

/** Picker: the native menu under the control surface and a chevron. */
export const Selecteur = <T extends string>({
  options,
  valeur,
  onChange,
  largeur = 200,
  ...rest
}: SelecteurProps<T>) => {
  const ref = useRef<HTMLSelectElement>(null);
  const [largeurUtile, setLargeurUtile] = useState(largeur);
  const cle = options.map((o) => o.libelle).join("\n");
  useLayoutEffect(() => {
    if (!ref.current) return;
    const voulue = largeurVoulue(ref.current, cle.split("\n"));
    setLargeurUtile(Math.min(PLAFOND, Math.max(largeur, voulue)));
  }, [cle, largeur]);
  return (
    <span
      style={{ width: largeurUtile }}
      className="relative inline-flex max-w-full shrink-0"
    >
      <select
        ref={ref}
        value={valeur}
        onChange={(e) => onChange(e.target.value as T)}
        className="focus-contour mouvement-doux h-controle w-full cursor-pointer appearance-none truncate rounded-controle border border-arete-controle bg-surface-taillee pr-8 pl-moyen text-corps font-medium text-encre-titre transition-colors hover:border-arete-survol hover:bg-surface-survol disabled:pointer-events-none disabled:opacity-desactive"
        {...rest}
      >
        {options.map((option) => (
          <option key={option.valeur} value={option.valeur}>
            {option.libelle}
          </option>
        ))}
      </select>
      <Icone
        symbole="chevron.down"
        cote={12}
        className="pointer-events-none absolute top-1/2 right-moyen -translate-y-1/2 text-encre-second"
      />
    </span>
  );
};

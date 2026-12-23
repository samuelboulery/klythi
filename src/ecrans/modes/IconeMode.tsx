import { Icone } from "@/ui";
import { symboleDe, teinteDe } from "./logique";

/** Only keys from the tint palette may enter a CSS variable name. */
export const couleurMode = (teinte: string) =>
  `var(--color-teinte-${teinteDe(teinte)})`;

export const IconeMode = ({
  icone,
  teinte,
}: {
  icone: string;
  teinte: string;
}) => {
  const teinteMode = couleurMode(teinte);
  return (
    <span
      aria-hidden="true"
      className="grid size-[42px] shrink-0 place-items-center rounded-ligne"
      style={{
        color: `color-mix(in srgb, ${teinteMode} 65%, var(--color-encre-titre))`,
        backgroundColor: `color-mix(in srgb, ${teinteMode} 12%, transparent)`,
      }}
    >
      <Icone symbole={symboleDe(icone)} cote={18} />
    </span>
  );
};

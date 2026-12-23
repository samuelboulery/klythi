import { usePreferenceList } from "./preferences";
import type { ReactNode } from "react";
import { useBaliseTitre, type NiveauTitre } from "./niveau";

/** Section caption: spaced capitals in faint ink. A `Groupe` title is one. */
export const Legende = ({
  children,
  id,
  niveau,
}: {
  children: ReactNode;
  id?: string;
  /** Heading level, when the one around (`NiveauTitres`, 2) is not right. */
  niveau?: NiveauTitre;
}) => {
  const preference = usePreferenceList();
  const Titre = useBaliseTitre(niveau);
  return (
    <Titre
      id={id}
      className={
        preference
          ? "text-titre-section text-encre-titre"
          : "text-legende uppercase text-encre-second"
      }
    >
      {children}
    </Titre>
  );
};

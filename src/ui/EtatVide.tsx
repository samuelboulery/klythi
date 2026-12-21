import type { ReactNode } from "react";
import { useBaliseTitre, type NiveauTitre } from "./niveau";

export interface EtatVideProps {
  titre: string;
  /** Glyph, drawn 28px in faint ink: `<Icone symbole="doc.text" cote={28} />`. */
  icone: ReactNode;
  /** One sentence. */
  texte?: string;
  actions?: ReactNode;
  /** Heading level of `titre`, as `Legende`. */
  niveau?: NiveauTitre;
}

/** Empty state, centred in the room it is given. */
export const EtatVide = ({
  titre,
  icone,
  texte,
  actions,
  niveau,
}: EtatVideProps) => {
  const Titre = useBaliseTitre(niveau);
  return (
    <div className="flex size-full min-h-60 flex-col items-center justify-center gap-petit p-page text-center">
      <span className="pb-petit text-encre-second">{icone}</span>
      <Titre className="text-titre-section text-encre-titre">{titre}</Titre>
      {texte && (
        <p className="max-w-90 text-corps text-encre-second">{texte}</p>
      )}
      {actions && (
        <div className="flex items-center gap-petit pt-petit">{actions}</div>
      )}
    </div>
  );
};

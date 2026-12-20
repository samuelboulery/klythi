import { useId, type ReactNode } from "react";

/** A step's header: caption, title, one paragraph, and what sits on the right. */
export const EnteteEtape = ({
  legende,
  titre,
  texte,
  droite,
}: {
  legende: string;
  titre: string;
  texte: ReactNode;
  droite?: ReactNode;
}) => (
  <header className="flex flex-col gap-serre">
    <div className="flex min-h-controle items-center justify-between gap-moyen">
      <p className="text-legende uppercase text-encre-second">{legende}</p>
      {droite}
    </div>
    <h1 className="text-titre-page text-encre-titre">{titre}</h1>
    {/* 45 to 75 characters a line (TYP-12): the column is wider. */}
    <p className="max-w-[64ch] text-corps leading-[19px] text-encre-second">
      {texte}
    </p>
  </header>
);

/** A row of a group: glyph, name, why, and an optional end. */
export const LigneInfo = ({
  icone,
  titre,
  aide,
  fin,
}: {
  icone?: ReactNode;
  titre: string;
  aide?: ReactNode;
  fin?: ReactNode;
}) => {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={`${id}-titre`}
      aria-describedby={aide ? `${id}-aide` : undefined}
      className="flex items-center gap-moyen px-large py-moyen"
    >
      {icone && (
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-icone bg-surface-repos text-encre-second"
        >
          {icone}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-fin">
        <span id={`${id}-titre`} className="text-corps text-encre-titre">
          {titre}
        </span>
        {aide && (
          <span id={`${id}-aide`} className="text-corps text-encre-second">
            {aide}
          </span>
        )}
      </span>
      {fin && (
        <span className="flex shrink-0 items-center gap-petit">{fin}</span>
      )}
    </div>
  );
};

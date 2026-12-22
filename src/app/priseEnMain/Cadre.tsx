import { useId, type ReactNode } from "react";
import { useTitreFenetre } from "@/lib/titreFenetre";

/** Standalone launch screens keep their caption. During setup the rail
 * already names the active step, so the heading comes first. */
export const EnteteEtape = ({
  legende,
  titre,
  texte,
  droite,
  illustration,
}: {
  legende?: string;
  titre: string;
  texte: ReactNode;
  droite?: ReactNode;
  illustration?: ReactNode;
}) => {
  useTitreFenetre(titre);
  return (
    <header className="flex flex-col gap-moyen">
      {(legende || droite) && (
        <div className="flex flex-wrap items-center justify-between gap-moyen">
          {legende && (
            <p className="font-mono text-legende uppercase text-accent">
              {legende}
            </p>
          )}
          {droite}
        </div>
      )}
      <div className="flex items-start justify-between gap-page">
        <h1
          tabIndex={-1}
          className="font-display text-titre-accueil whitespace-pre-line text-balance text-encre-titre outline-none"
        >
          {titre}
        </h1>
        {illustration}
      </div>
      {/* 45 to 75 characters a line (TYP-12): the column is wider. */}
      <p className="max-w-[64ch] text-chapeau text-encre-second">{texte}</p>
    </header>
  );
};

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
      className="flex flex-wrap items-center gap-large px-large py-moyen"
    >
      {icone && (
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-controle bg-accent/7 text-accent"
        >
          {icone}
        </span>
      )}
      <span className="flex min-w-0 flex-1 basis-32 flex-col gap-serre">
        <span
          id={`${id}-titre`}
          className="text-nom font-medium text-encre-titre"
        >
          {titre}
        </span>
        {aide && (
          <span id={`${id}-aide`} className="text-corps text-encre-second">
            {aide}
          </span>
        )}
      </span>
      {fin && (
        <span className="ml-auto flex min-w-0 max-w-full items-center gap-petit text-right">
          {fin}
        </span>
      )}
    </div>
  );
};

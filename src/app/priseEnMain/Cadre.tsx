import { createContext, useContext, useId, type ReactNode } from "react";
import { useTitreFenetre } from "@/lib/titreFenetre";

/** The same header is also used alone on relaunch. */
export const StepCounter = createContext<string | null>(null);

/**
 * A step's header: caption, title, one paragraph, and what sits on the
 * right. The title takes the focus when the step appears (`PriseEnMain`).
 */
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
}) => {
  useTitreFenetre(titre);
  const step = useContext(StepCounter);
  return (
    <header className="flex flex-col gap-moyen">
      <div className="flex min-h-controle flex-wrap items-center gap-moyen">
        <p className="mr-auto flex items-center gap-moyen font-mono text-legende uppercase text-accent">
          <span
            aria-hidden
            className="size-3.5 shrink-0 bg-[repeating-conic-gradient(currentColor_0_25%,transparent_0_50%)] bg-size-[7px_7px]"
          />
          {legende}
        </p>
        {droite}
        {step && (
          <span className="font-mono text-legende text-encre-second">
            {step}
          </span>
        )}
      </div>
      <h1
        tabIndex={-1}
        className="font-display text-titre-accueil text-balance text-encre-titre outline-none"
      >
        {titre}
      </h1>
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
      className="flex flex-wrap items-center gap-moyen px-large py-moyen"
    >
      {icone && (
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-controle bg-accent/7 text-accent"
        >
          {icone}
        </span>
      )}
      <span className="flex min-w-0 flex-1 basis-32 flex-col gap-fin">
        <span
          id={`${id}-titre`}
          className="text-corps font-semibold text-encre-titre"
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
        <span className="flex shrink-0 items-center gap-petit">{fin}</span>
      )}
    </div>
  );
};

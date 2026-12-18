import { Icone } from "@/ui";

export type Bilan = { message: string; erreur: boolean };

/** The outcome of an import, an export or a save, under its controls. */
export const Resultat = ({ bilan }: { bilan: Bilan | null }) =>
  bilan && (
    <p
      role={bilan.erreur ? "alert" : "status"}
      className="flex items-center gap-demi text-second text-encre-second"
    >
      <Icone
        symbole={bilan.erreur ? "exclamationmark.triangle" : "list.bullet"}
        cote={13}
      />
      {bilan.message}
    </p>
  );

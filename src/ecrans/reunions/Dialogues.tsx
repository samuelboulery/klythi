import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialogue, ChampTexte } from "@/ui";

/**
 * Rename (Mac: the "Renommer la transcription" alert). Empty is refused.
 * The meeting by default; a person passes its own heading and field label.
 */
export const DialogueRenommer = ({
  titre,
  ouvert,
  surFermer,
  surRenommer,
  entete,
  champ,
  avertir,
}: {
  titre: string;
  ouvert: boolean;
  surFermer: () => void;
  surRenommer: (titre: string) => void;
  /** Heading of the dialog, "Renommer la réunion" when absent. */
  entete?: string;
  /** Accessible name of the field, "Titre" when absent. */
  champ?: string;
  /** What the typed name will do beyond a rename (a merge), or null. */
  avertir?: (saisie: string) => string | null;
}) => {
  const { t } = useTranslation("reunions");
  const [saisie, setSaisie] = useState(titre);
  useEffect(() => {
    if (ouvert) setSaisie(titre);
  }, [ouvert, titre]);
  const valide = saisie.trim() !== "";
  const avertissement = avertir?.(saisie.trim()) ?? null;
  const confirmer = () => {
    if (valide) surRenommer(saisie.trim());
  };
  return (
    <Dialogue
      ouvert={ouvert}
      titre={entete ?? t("renommer.titre")}
      annuler={t("annuler")}
      onFermer={surFermer}
      confirmer={{
        libelle: t("renommer.confirmer"),
        action: confirmer,
        desactive: !valide,
      }}
    >
      <ChampTexte
        aria-label={champ ?? t("renommer.champ")}
        value={saisie}
        onChange={(e) => setSaisie(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") confirmer();
        }}
        className="w-full"
      />
      {avertissement && (
        <p aria-live="polite" className="text-corps text-encre-second">
          {avertissement}
        </p>
      )}
    </Dialogue>
  );
};

/** Confirmation before the meeting goes to the library's trash folder. */
export const DialogueSupprimer = ({
  titre,
  ouvert,
  surFermer,
  surSupprimer,
}: {
  titre: string;
  ouvert: boolean;
  surFermer: () => void;
  surSupprimer: () => void;
}) => {
  const { t } = useTranslation("reunions");
  return (
    <Dialogue
      ouvert={ouvert}
      titre={t("supprimer.titre", { titre })}
      texte={t("supprimer.texte")}
      annuler={t("annuler")}
      onFermer={surFermer}
      confirmer={{ libelle: t("supprimer.confirmer"), action: surSupprimer }}
    />
  );
};

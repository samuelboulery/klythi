import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bouton, ChampTexte, Icone } from "@/ui";

/**
 * The field of a question to the text model, for all meetings or one: a
 * visible label, a bubble that tells it from the search, and a button that
 * is never greyed out. Asked with nothing typed, it says so and puts the
 * focus in the field (UI audit N4, N8, RA6).
 */
export const ChampQuestion = ({
  libelle,
  invite,
  demander,
  aide,
  enCours,
  surDemander,
}: {
  libelle: string;
  invite: string;
  demander: string;
  aide?: string;
  enCours: boolean;
  surDemander: (question: string) => void;
}) => {
  const { t } = useTranslation("reunions");
  const id = useId();
  const champ = useRef<HTMLInputElement>(null);
  const [question, setQuestion] = useState("");
  const [manque, setManque] = useState(false);

  return (
    <form
      className="flex flex-col gap-demi"
      onSubmit={(e) => {
        e.preventDefault();
        if (enCours) return;
        const q = question.trim();
        if (q === "") {
          setManque(true);
          champ.current?.focus();
          return;
        }
        surDemander(q);
      }}
    >
      {/* A caption, as a group's title: not body text read as part of the
          search above (UI audit HV-06). */}
      <label htmlFor={id} className="text-legende uppercase text-encre-second">
        {libelle}
      </label>
      <div className="flex items-center gap-petit">
        <span className="relative flex min-w-0 flex-1 items-center">
          <Icone
            symbole="bubble.left"
            cote={14}
            className="pointer-events-none absolute left-[10px] text-encre-second"
          />
          <ChampTexte
            ref={champ}
            id={id}
            className="min-w-0 flex-1 pl-[30px]"
            placeholder={invite}
            value={question}
            invalide={manque}
            aria-describedby={manque ? `${id}-manque` : undefined}
            onChange={(e) => {
              setQuestion(e.target.value);
              if (manque) setManque(false);
            }}
          />
        </span>
        <Bouton type="submit" disabled={enCours} title={aide}>
          {demander}
        </Bouton>
      </div>
      {manque && (
        <p id={`${id}-manque`} className="text-corps text-encre-titre">
          {t("question.manque")}
        </p>
      )}
    </form>
  );
};

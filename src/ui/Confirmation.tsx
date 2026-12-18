import { useState, type ReactNode } from "react";
import { Dialogue } from "./Dialogue";

export interface QuestionConfirmation {
  titre: string;
  /** One sentence saying what is lost. */
  texte: string;
  /** The filled button: the action's own verb. */
  libelle: string;
  annuler: string;
  action: () => void;
}

/**
 * One confirmation for a screen: `demander` asks before something that
 * cannot be taken back, `dialogue` goes once in the screen's tree.
 */
export const useConfirmation = (): {
  demander: (question: QuestionConfirmation) => void;
  dialogue: ReactNode;
} => {
  const [question, setQuestion] = useState<QuestionConfirmation | null>(null);
  // Kept while it closes, so the text doesn't empty under the animation.
  const [derniere, setDerniere] = useState<QuestionConfirmation | null>(null);
  const demander = (q: QuestionConfirmation) => {
    setDerniere(q);
    setQuestion(q);
  };
  const montree = question ?? derniere;
  const dialogue = montree && (
    <Dialogue
      ouvert={question !== null}
      titre={montree.titre}
      texte={montree.texte}
      annuler={montree.annuler}
      onFermer={() => setQuestion(null)}
      confirmer={{
        libelle: montree.libelle,
        action: () => {
          setQuestion(null);
          montree.action();
        },
      }}
    />
  );
  return { demander, dialogue };
};

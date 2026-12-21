import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { appeler } from "@/ecrans/vocabulaire/appel";
import { Bouton, Carte } from "@/ui";
import { FicheTerme } from "./FicheTerme";
import { remplacerEntendu } from "./logique";

/** Longest selection offered to the vocabulary, in characters. */
const MAX_SELECTION = 60;

/** The text selected inside `conteneur`, if it fits a term. */
export const selectionDans = (conteneur: HTMLElement | null): string | null => {
  const selection = window.getSelection();
  if (!conteneur || !selection || selection.isCollapsed) return null;
  const noeud = selection.anchorNode;
  if (!noeud || !conteneur.contains(noeud)) return null;
  const texte = selection.toString().trim().replace(/\s+/g, " ");
  return texte && texte.length <= MAX_SELECTION ? texte : null;
};

interface Props {
  /**
   * What the person selected: how the engine wrote the term. Empty when the
   * term was not selected (keyboard): the form opens at once, and its first
   * spelling is the word to fix in this text.
   */
  entendu: string;
  /** The text it was picked from, and how to save it corrected. */
  texte: string;
  corriger: (texte: string) => Promise<void>;
  onFermer: () => void;
}

/**
 * "Fix once, remember for next time": a misspelt word picked in a dictation
 * becomes a term whose pronunciation is what the engine wrote, and this
 * text can be corrected at once.
 */
export const Capture = ({ entendu, texte, corriger, onFermer }: Props) => {
  const { t } = useTranslation("vocabulaire");
  const [ouvert, setOuvert] = useState(entendu === "");
  const [ici, setIci] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<string | null>(null);

  if (fait)
    return (
      <p role="status" className="text-corps text-encre-second">
        {t("capture.ajoute", { forme: fait })}
      </p>
    );

  if (!ouvert)
    return (
      <div className="flex flex-wrap items-center gap-petit">
        <span className="min-w-0 truncate text-corps text-encre-second">
          {t("capture.selection", { entendu })}
        </span>
        <Bouton onClick={() => setOuvert(true)}>{t("capture.ajouter")}</Bouton>
      </div>
    );

  return (
    <Carte>
      <FicheTerme
        nouveau
        terme={{
          form: "",
          aliases: entendu ? [entendu] : [],
          kind: "proper-name",
        }}
        erreur={erreur}
        onAnnuler={onFermer}
        onValider={async (terme) => {
          const r = await appeler(commands.addVocabularyTerm(terme));
          if (!r.ok) {
            setErreur(r.message);
            return;
          }
          const mot = entendu || terme.aliases?.[0];
          if (ici && mot)
            await corriger(remplacerEntendu(texte, mot, terme.form));
          setFait(terme.form);
        }}
        enPlus={
          <label className="flex items-center gap-petit text-corps text-encre-corps">
            <input
              type="checkbox"
              checked={ici}
              onChange={(e) => setIci(e.target.checked)}
              className="focus-contour accent-accent-plein"
            />
            {t("capture.ici")}
          </label>
        }
      />
    </Carte>
  );
};

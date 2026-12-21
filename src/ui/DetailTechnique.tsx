import { useState } from "react";
import { useTranslation } from "react-i18next";
import { copyToClipboard } from "@/lib/utils/clipboard";
import { Bouton } from "./Bouton";

export interface DetailTechniqueProps {
  /** What the backend said, as it said it: English, for a bug report. */
  texte: string;
}

/**
 * The raw detail of a failure, folded under "Détails techniques" with a copy
 * button: the explanation in the app's words comes first, this only for
 * whoever wants it (audit ET8).
 */
export const DetailTechnique = ({ texte }: DetailTechniqueProps) => {
  const { t } = useTranslation("commun");
  const [copie, setCopie] = useState(false);
  return (
    <details className="group text-corps text-encre-second">
      <summary className="focus-contour w-fit cursor-pointer rounded-controle select-none hover:text-encre-corps">
        {t("detailTechnique.titre")}
      </summary>
      <div className="mt-serre flex flex-col items-start gap-serre">
        <pre className="max-h-40 w-full select-text overflow-auto whitespace-pre-wrap break-words rounded-controle bg-surface-repos px-petit py-serre font-[inherit] text-corps text-encre-second">
          {texte}
        </pre>
        <Bouton
          variante="fantome"
          className="px-0 underline underline-offset-2"
          onClick={() => void copyToClipboard(texte).then((ok) => setCopie(ok))}
        >
          {copie ? t("detailTechnique.copie") : t("detailTechnique.copier")}
        </Bouton>
      </div>
    </details>
  );
};

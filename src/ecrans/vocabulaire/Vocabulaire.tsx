import { useEffect, useState } from "react";
import { commands } from "@/bindings";
import { appeler } from "@/ecrans/modes/appel";
import { useTranslation } from "react-i18next";
import { useSettings } from "@/hooks/useSettings";
import { Bandeau, Bouton, Onglets, Page, Roue } from "@/ui";
import { Moteur } from "./Moteur";
import { Packs } from "./Packs";
import { Remplacements } from "./Remplacements";
import { Termes } from "./Termes";
import { useVocabulaire } from "./useVocabulaire";

type Onglet = "termes" | "packs" | "remplacements";

/**
 * Vocabulary: the terms Klythi must write as the person does, and the
 * replacement rules. The engine strip says when the terms are heard.
 */
export const Vocabulaire = () => {
  const { t } = useTranslation("vocabulaire");
  const { t: tc } = useTranslation("commun");
  const { settings } = useSettings();
  const { termes, erreur, enregistrer } = useVocabulaire();
  const [onglet, setOnglet] = useState<Onglet>("termes");
  const [ajout, setAjout] = useState(false);
  const [actifs, setActifs] = useState<number | null>(null);
  useEffect(() => {
    void appeler(commands.listPacks()).then((r) => {
      if (r.ok) setActifs(r.data.filter((p) => p.active).length);
    });
  }, []);
  const regles = settings?.text_replacements?.length ?? 0;

  return (
    <Page
      large
      titre={tc("rubriques.vocabulaire.titre")}
      sousTitre={tc("rubriques.vocabulaire.sousTitre")}
      actions={
        <Bouton
          variante="plein"
          onClick={() => {
            setOnglet("termes");
            setAjout(true);
          }}
        >
          {t("ajouter")}
        </Bouton>
      }
    >
      {erreur && <Bandeau message={erreur} />}
      <Moteur nombre={termes?.length ?? 0} />
      <Onglets
        aria-label={t("onglets.nom")}
        valeur={onglet}
        onChange={setOnglet}
        options={[
          {
            valeur: "termes",
            libelle: t("onglets.termes", { n: termes?.length ?? 0 }),
          },
          {
            valeur: "packs",
            libelle: t("packs.onglet", { count: actifs ?? 0 }),
          },
          {
            valeur: "remplacements",
            libelle: t("onglets.remplacements", { n: regles }),
          },
        ]}
      />
      {onglet === "termes" ? (
        termes ? (
          <Termes
            termes={termes}
            enregistrer={enregistrer}
            ajout={ajout}
            setAjout={setAjout}
          />
        ) : (
          !erreur && <Roue />
        )
      ) : onglet === "packs" ? (
        <Packs surChange={setActifs} />
      ) : (
        <div className="flex max-w-[calc(var(--spacing-colonne))] flex-col gap-moyen">
          <p className="text-corps text-encre-second">
            {t("remplacements.intro")}
          </p>
          <Remplacements />
        </div>
      )}
    </Page>
  );
};

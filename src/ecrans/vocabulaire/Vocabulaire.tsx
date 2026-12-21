import { useCallback, useEffect, useId, useState } from "react";
import { commands } from "@/bindings";
import { appeler } from "@/ecrans/vocabulaire/appel";
import { useTranslation } from "react-i18next";
import { useSettings } from "@/hooks/useSettings";
import { Bandeau, Bouton, Onglets, Page, PanneauOnglet, Roue } from "@/ui";
import { Fichier } from "./Fichier";
import { Moteur } from "./Moteur";
import { Packs } from "./Packs";
import { Remplacements } from "./Remplacements";
import { Resultat, type Bilan } from "./Resultat";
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
  const { settings, refreshSettings } = useSettings();
  const { termes, erreur, enregistrer, relire } = useVocabulaire();
  const [onglet, setOnglet] = useState<Onglet>("termes");
  const idOnglets = useId();
  const [ajout, setAjout] = useState(false);
  const [actifs, setActifs] = useState<number | null>(null);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  // Bumped by an import, so that the Packs tab reads its list again.
  const [lecture, setLecture] = useState(0);
  const compterPacks = useCallback(() => {
    void appeler(commands.listPacks()).then((r) => {
      if (r.ok) setActifs(r.data.filter((p) => p.active).length);
    });
  }, []);
  useEffect(compterPacks, [compterPacks]);
  const apresImport = () => {
    relire();
    void refreshSettings();
    compterPacks();
    setLecture((n) => n + 1);
  };
  const regles = settings?.text_replacements?.length ?? 0;

  return (
    <Page
      large
      titre={tc("rubriques.vocabulaire.titre")}
      sousTitre={tc("rubriques.vocabulaire.sousTitre")}
      actions={
        <>
          <Fichier surImport={apresImport} surBilan={setBilan} />
          <Bouton
            variante="plein"
            onClick={() => {
              setOnglet("termes");
              setAjout(true);
            }}
          >
            {t("ajouter")}
          </Bouton>
        </>
      }
    >
      {erreur && <Bandeau message={erreur} />}
      <Moteur nombre={termes?.length ?? 0} />
      <Resultat bilan={bilan} />
      <Onglets
        id={idOnglets}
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
      <PanneauOnglet
        id={idOnglets}
        valeur={onglet}
        className="flex flex-col gap-large"
      >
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
          <Packs key={lecture} surChange={setActifs} />
        ) : (
          <div className="flex max-w-colonne flex-col gap-moyen">
            <p className="text-corps text-encre-second">
              {t("remplacements.intro")}
            </p>
            <Remplacements />
          </div>
        )}
      </PanneauOnglet>
    </Page>
  );
};

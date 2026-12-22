import { useCallback, useEffect, useId, useRef, useState } from "react";
import { commands } from "@/bindings";
import { appeler } from "@/ecrans/vocabulaire/appel";
import { useTranslation } from "react-i18next";
import { useListSearch } from "@/hooks/useListSearch";
import { useSettings } from "@/hooks/useSettings";
import {
  Bandeau,
  Bouton,
  Icone,
  Onglets,
  Page,
  PanneauOnglet,
  Roue,
} from "@/ui";
import { Fichier } from "./Fichier";
import { Moteur } from "./Moteur";
import { ImportPack } from "./PackFiles";
import { MAX_REMPLACEMENTS } from "@/ecrans/reglages/dictionnaire";
import { Packs } from "./Packs";
import { Remplacements } from "./Remplacements";
import { Resultat, type Bilan } from "./Resultat";
import { useTermDrafts, useRuleDrafts } from "./termDrafts";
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
  const [onglet, setOnglet] = useState<Onglet>(() =>
    useRuleDrafts.getState().selected !== undefined
      ? "remplacements"
      : "termes",
  );
  const [packQuery, setPackQuery] = useListSearch("vocabulaire-packs");
  const [ruleQuery, setRuleQuery] = useListSearch("vocabulaire-remplacements");
  const idOnglets = useId();
  const termKey = useTermDrafts((s) => s.selected);
  const ruleKey = useRuleDrafts((s) => s.selected);
  const selectTerm = useTermDrafts((s) => s.select);
  const selectRule = useRuleDrafts((s) => s.select);
  const selected =
    onglet === "termes"
      ? termKey
      : onglet === "remplacements"
        ? ruleKey
        : undefined;
  const select = onglet === "termes" ? selectTerm : selectRule;
  // A term can disappear while another section is open. Keep edited
  // entries available to copy, but drop an empty selection.
  useEffect(() => {
    if (
      termes &&
      typeof termKey === "string" &&
      !useTermDrafts.getState().drafts.has(termKey) &&
      !termes.some((term) => term.form === termKey)
    )
      selectTerm(undefined);
  }, [termKey, termes, selectTerm]);
  const previous = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const key = previous.current;
    previous.current = selected;
    if (selected !== undefined || key === undefined) return;
    const row =
      key === null
        ? null
        : document.querySelector<HTMLElement>(
            `[data-word="${CSS.escape(key)}"]`,
          );
    (row ?? document.querySelector<HTMLElement>("[data-add-word]"))?.focus();
  }, [selected]);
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
  const regles = settings && (settings.text_replacements?.length ?? 0);

  const title = tc("rubriques.vocabulaire.titre");
  const termPanel = termes ? (
    <Termes termes={termes} enregistrer={enregistrer} relire={relire} />
  ) : (
    <>
      {!erreur && <Roue />}
      <Moteur nombre={null} />
    </>
  );
  const rulePanel = <Remplacements query={ruleQuery} onQuery={setRuleQuery} />;

  if (selected !== undefined && (onglet === "remplacements" || termes)) {
    const name =
      onglet === "termes"
        ? t(selected === null ? "ajouter" : "fiche.modifier")
        : t(
            selected === null
              ? "remplacements.ajouter"
              : "remplacements.modifier",
          );
    return (
      <Page
        titre={name}
        retour={{ libelle: title, action: () => select(undefined) }}
      >
        {onglet === "termes" ? termPanel : rulePanel}
      </Page>
    );
  }

  return (
    <Page
      titre={title}
      sousTitre={tc("rubriques.vocabulaire.sousTitre")}
      actions={
        <>
          <Fichier surImport={apresImport} surBilan={setBilan} />
          {onglet === "packs" ? (
            <ImportPack report={setBilan} refresh={apresImport} />
          ) : (
            <Bouton
              data-add-word
              variante="plein"
              disabled={
                onglet === "remplacements" && (regles ?? 0) >= MAX_REMPLACEMENTS
              }
              icone={<Icone symbole="plus" cote={14} />}
              onClick={() => select(null)}
            >
              {t(onglet === "termes" ? "ajouter" : "remplacements.ajouter")}
            </Bouton>
          )}
        </>
      }
    >
      {erreur && <Bandeau message={erreur} />}
      <Resultat bilan={bilan} />
      <div className="flex flex-col gap-moyen [&_[role=tablist]]:w-full [&_[role=tablist]]:gap-x-[22px] [&_[role=tab]]:text-corps [&_[role=tab]]:font-[520] max-ample:[&_[role=tablist]]:gap-x-moyen max-ample:[&_[role=tab]]:text-meta">
        <Onglets
          id={idOnglets}
          aria-label={t("onglets.nom")}
          valeur={onglet}
          onChange={setOnglet}
          options={[
            {
              valeur: "termes",
              libelle: termes
                ? t("onglets.termes", { n: termes.length })
                : t("onglets.termesSeul"),
            },
            {
              valeur: "remplacements",
              libelle:
                regles === null
                  ? t("onglets.remplacementsSeul")
                  : t("onglets.remplacements", { n: regles }),
            },
            {
              valeur: "packs",
              libelle:
                actifs === null
                  ? t("packs.ongletSeul")
                  : t("packs.onglet", { count: actifs }),
            },
          ]}
        />
        <PanneauOnglet id={idOnglets} valeur={onglet}>
          {onglet === "termes" ? (
            termPanel
          ) : onglet === "packs" ? (
            <Packs
              key={lecture}
              surChange={setActifs}
              query={packQuery}
              onQuery={setPackQuery}
            />
          ) : (
            rulePanel
          )}
        </PanneauOnglet>
      </div>
    </Page>
  );
};

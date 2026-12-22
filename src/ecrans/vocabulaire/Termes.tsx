import { useListSearch } from "@/hooks/useListSearch";
import { useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { commands, type VocabularyTerm } from "@/bindings";
import {
  MAX_VOCABULAIRE,
  termesVocabulaire,
} from "@/ecrans/reglages/dictionnaire";
import { Bouton, ChampRecherche, EtatVide, Icone } from "@/ui";
import { notify } from "@/stores/noticeStore";
import { appeler } from "./appel";
import { sameTerm, useTermDrafts } from "./termDrafts";
import { ExportTerms } from "./PackFiles";
import { WordRow } from "./Trame";
import { Moteur } from "./Moteur";
import { FicheTerme } from "./FicheTerme";
import { avec, dejaLa, filtrer } from "./logique";
import { Resultat, type Bilan } from "./Resultat";

interface Props {
  termes: VocabularyTerm[];
  enregistrer: (liste: VocabularyTerm[]) => Promise<string | null>;
  relire: () => void;
}

/** The terms, searchable, each one opening its form. The trial follows the list. */
export const Termes = ({ termes, enregistrer, relire }: Props) => {
  const { t } = useTranslation("vocabulaire");
  const [recherche, setRecherche] = useListSearch("vocabulaire");
  const { selected, drafts, select, change, discard } = useTermDrafts();
  const ajout = selected === null;
  const draft = selected === undefined ? undefined : drafts.get(selected);
  const actuel = termes.find((term) => term.form === selected);
  const original = draft?.original ?? actuel ?? null;
  const conflict = original !== null && !sameTerm(original, actuel);
  const [erreur, setErreur] = useState<string | null>(null);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const fichier = useRef<HTMLInputElement>(null);
  const kindName = (term: VocabularyTerm) => t(`types.${term.kind ?? "other"}`);
  const visibles = filtrer(termes, recherche, kindName);
  // A term removed while a draft was open no longer has a row to reopen it.
  const missing = [...drafts.keys()].filter(
    (key): key is string =>
      key !== null &&
      key !== selected &&
      !termes.some((term) => term.form === key),
  );

  const fermer = () => {
    if (selected !== undefined) discard(selected, draft);
    setErreur(null);
  };

  const ecrire = async (liste: VocabularyTerm[]) => {
    if (liste.length > MAX_VOCABULAIRE) {
      setErreur(t("termes.trop", { n: liste.length, max: MAX_VOCABULAIRE }));
      return false;
    }
    const refus = await enregistrer(liste);
    if (refus) {
      setErreur(t("termes.echec", { detail: refus }));
      return false;
    }
    return true;
  };

  // set_vocabulary replaces the whole list. Re-read before committing a
  // restored draft so a newly added term survives and a stale row cannot
  // overwrite a different edit or a removal.
  const currentList = async () => {
    const result = await appeler(commands.getVocabulary());
    if (!result.ok) {
      setErreur(t("termes.echec", { detail: result.message }));
      return;
    }
    const index = original
      ? result.data.findIndex((term) => term.form === original.form)
      : null;
    if (original && index !== null && !sameTerm(original, result.data[index])) {
      setErreur(t("fiche.conflit"));
      relire();
      return;
    }
    return { terms: result.data, index };
  };

  const valider = async (terme: VocabularyTerm) => {
    const current = await currentList();
    if (!current) return;
    const { terms, index } = current;
    if (dejaLa(terms, terme.form, index ?? undefined)) {
      setErreur(t("fiche.doublon", { forme: terme.form }));
      return;
    }
    if (await ecrire(avec(terms, terme, index))) fermer();
  };

  /** The toast of a change that took several terms or a whole one, with its "Undo". */
  const annoncer = (titre: string, avant: VocabularyTerm[]) =>
    notify({
      level: "info",
      title: titre,
      action: {
        label: t("annuler"),
        onClick: () =>
          void enregistrer(avant).then((refus) => {
            if (refus) notify({ title: t("termes.echec", { detail: refus }) });
          }),
      },
    });

  // No confirmation: the toast says it and can undo it (audit UX-PE07).
  const retirer = async () => {
    const current = await currentList();
    if (!current || current.index === null) return;
    const { terms: avant, index } = current;
    const forme = avant[index].form;
    if (await ecrire(avant.filter((_, i) => i !== index))) {
      fermer();
      annoncer(t("termes.retire", { forme }), avant);
    }
  };

  const importer = async (e: ChangeEvent<HTMLInputElement>) => {
    const choisi = e.target.files?.[0];
    e.target.value = "";
    if (!choisi) return;
    try {
      const lus = termesVocabulaire(await choisi.text());
      if (!lus.length) {
        setBilan({
          message: t("termes.aucunTerme", { nom: choisi.name }),
          erreur: true,
        });
        return;
      }
      const nouveaux = lus.filter((f) => !dejaLa(termes, f));
      const liste = [
        ...termes,
        ...nouveaux.map((form) => ({
          form,
          aliases: [],
          kind: "other" as const,
        })),
      ];
      if (liste.length > MAX_VOCABULAIRE) {
        setBilan({
          message: t("termes.trop", { n: liste.length, max: MAX_VOCABULAIRE }),
          erreur: true,
        });
        return;
      }
      const avant = termes;
      const refus = await enregistrer(liste);
      if (refus) {
        setBilan({
          message: t("termes.echec", { detail: refus }),
          erreur: true,
        });
        return;
      }
      setBilan(null);
      annoncer(
        t("termes.importe", {
          count: nouveaux.length,
          ecartes: lus.length - nouveaux.length,
        }),
        avant,
      );
    } catch (err) {
      console.error("vocabulary import failed:", err);
      setBilan({
        message: t("termes.illisible", { nom: choisi.name }),
        erreur: true,
      });
    }
  };

  if (ajout || original)
    return (
      <FicheTerme
        detail
        terme={original}
        draft={draft?.fields}
        conflict={conflict}
        onChange={(fields) => {
          setErreur(null);
          change(original, fields);
        }}
        erreur={conflict ? t("fiche.conflit") : erreur}
        onValider={(term) => void valider(term)}
        onAnnuler={fermer}
        onRetirer={original ? () => void retirer() : undefined}
      />
    );

  return (
    <div className="@container flex flex-col gap-moyen">
      <div className="flex flex-wrap items-center gap-demi [&>button]:px-petit">
        <Bouton
          variante="fantome"
          title={t("termes.importerAide")}
          icone={<Icone symbole="doc.text" cote={18} />}
          onClick={() => fichier.current?.click()}
        >
          {t("termes.importer")}
        </Bouton>
        <input
          ref={fichier}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          hidden
          aria-hidden
          tabIndex={-1}
          onChange={(e) => void importer(e)}
        />
        <ExportTerms toolbar report={setBilan} />
      </div>
      <Resultat bilan={bilan} />
      {missing.map((key) => (
        <Bouton key={key} onClick={() => select(key)}>
          <span className="truncate">
            {t("fiche.reprendre", { forme: key })}
          </span>
        </Bouton>
      ))}
      <ChampRecherche
        valeur={recherche}
        onChange={setRecherche}
        suggestions={termes.map(kindName)}
        invite={t("termes.chercher")}
      />
      {!termes.length ? (
        <EtatVide
          titre={t("termes.vide.titre")}
          texte={t("termes.vide.texte")}
          icone={<Icone symbole="character.book.closed" cote={28} />}
        />
      ) : !visibles.length ? (
        <p role="status" className="text-corps text-encre-second">
          {t("termes.aucunResultat", { q: recherche })}
        </p>
      ) : (
        <ul className="mb-petit grid grid-cols-1 gap-x-bloc @[672px]:grid-cols-2 @[672px]:[&>li:nth-child(2)]:border-t-0">
          {visibles.map((term) => {
            const alias = term.aliases?.join(", ");
            return (
              <WordRow
                key={term.form}
                title={term.form}
                draft={drafts.has(term.form)}
                detail={
                  <>
                    <span>{kindName(term)}</span>
                    {alias && <span>{t("termes.seDit", { alias })}</span>}
                  </>
                }
                onClick={() => select(term.form)}
              />
            );
          })}
        </ul>
      )}
      <Moteur nombre={termes.length} />
      <p className="text-meta text-encre-second">
        {t("termes.importerAide")} {t("termes.exporterAide")}
      </p>
    </div>
  );
};

import { useListSearch } from "@/hooks/useListSearch";
import { useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import type { VocabularyTerm } from "@/bindings";
import {
  MAX_VOCABULAIRE,
  termesVocabulaire,
} from "@/ecrans/reglages/dictionnaire";
import {
  Bouton,
  Carte,
  ChampRecherche,
  EtatVide,
  Etiquette,
  Icone,
  cx,
} from "@/ui";
import { notify } from "@/stores/noticeStore";
import { Essai } from "./Essai";
import { FicheTerme } from "./FicheTerme";
import { avec, dejaLa, filtrer } from "./logique";
import { Resultat, type Bilan } from "./Resultat";

interface Props {
  termes: VocabularyTerm[];
  enregistrer: (liste: VocabularyTerm[]) => Promise<string | null>;
  /** The new-term form is open (the header's button opens it). */
  ajout: boolean;
  setAjout: (ouvert: boolean) => void;
}

/** The terms, searchable, each one opening its form; the trial on the side. */
export const Termes = ({ termes, enregistrer, ajout, setAjout }: Props) => {
  const { t } = useTranslation("vocabulaire");
  const [recherche, setRecherche] = useListSearch("vocabulaire");
  const [ouvert, setOuvert] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const fichier = useRef<HTMLInputElement>(null);
  const visibles = filtrer(termes, recherche);

  const fermer = () => {
    setOuvert(null);
    setAjout(false);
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

  const valider = async (terme: VocabularyTerm, index: number | null) => {
    if (dejaLa(termes, terme.form, index ?? undefined)) {
      setErreur(t("fiche.doublon", { forme: terme.form }));
      return;
    }
    if (await ecrire(avec(termes, terme, index))) fermer();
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
  const retirer = async (index: number) => {
    const avant = termes;
    const forme = termes[index]?.form ?? "";
    if (await ecrire(termes.filter((_, i) => i !== index))) {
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

  return (
    <div className="flex flex-wrap items-start gap-page">
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-moyen">
        {ajout && (
          <Carte>
            <FicheTerme
              terme={null}
              erreur={erreur}
              onValider={(terme) => void valider(terme, null)}
              onAnnuler={fermer}
            />
          </Carte>
        )}
        <div className="flex items-center gap-petit max-ample:flex-wrap">
          <ChampRecherche
            valeur={recherche}
            onChange={setRecherche}
            suggestions={termes.slice(0, 3).map((term) => term.form)}
            invite={t("termes.chercher")}
          />
          <Bouton
            icone={<Icone symbole="square.and.arrow.down" cote={14} />}
            onClick={() => fichier.current?.click()}
          >
            {t("termes.importer")}
          </Bouton>
          <input
            ref={fichier}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onChange={(e) => void importer(e)}
          />
        </div>
        <p className="text-corps text-encre-second">
          {t("termes.importerAide")}
        </p>
        <Resultat bilan={bilan} />
        {termes.length === 0 && !ajout ? (
          <Carte>
            <EtatVide
              titre={t("termes.vide.titre")}
              texte={t("termes.vide.texte")}
              icone={<Icone symbole="character.book.closed" cote={28} />}
            />
          </Carte>
        ) : visibles.length === 0 && recherche ? (
          <p className="text-corps text-encre-second">
            {t("termes.aucunResultat", { q: recherche })}
          </p>
        ) : (
          <ul className="surface-taillee overflow-hidden rounded-carte">
            {visibles.map((terme) => {
              const index = termes.indexOf(terme);
              const estOuvert = ouvert === index;
              const alias = (terme.aliases ?? [])
                .map((a) => `« ${a} »`)
                .join(", ");
              return (
                <li
                  key={terme.form}
                  className={cx(
                    "border-t border-arete-filet first:border-t-0",
                    estOuvert && "bg-surface-repos",
                  )}
                >
                  <button
                    type="button"
                    data-search-result
                    aria-expanded={estOuvert}
                    onClick={() => {
                      setErreur(null);
                      setAjout(false);
                      setOuvert(estOuvert ? null : index);
                    }}
                    className="focus-contour mouvement-doux flex w-full cursor-pointer items-center gap-moyen px-large py-moyen text-left transition-colors hover:bg-surface-survol"
                  >
                    {/* Named by what it shows: type and pronunciations
                        too (audit A11Y-04). */}
                    <span className="sr-only">{t("termes.prefixe")} </span>
                    <span className="w-35 max-w-[40%] shrink-0 truncate text-nom text-encre-titre">
                      {terme.form}
                    </span>
                    {/* A fixed column, so "se dit…" starts at one place (UI audit RA9). */}
                    <span className="w-24 shrink-0">
                      <Etiquette>
                        {t(`types.${terme.kind ?? "other"}`)}
                      </Etiquette>
                    </span>
                    <span className="min-w-0 flex-1 truncate text-corps text-encre-second">
                      {alias && t("termes.seDit", { alias })}
                    </span>
                    <Icone
                      symbole={estOuvert ? "chevron.down" : "chevron.right"}
                      cote={13}
                      className="shrink-0 text-encre-second"
                    />
                  </button>
                  {estOuvert && (
                    <div className="px-large pb-moyen">
                      <FicheTerme
                        terme={terme}
                        erreur={erreur}
                        onValider={(t2) => void valider(t2, index)}
                        onAnnuler={fermer}
                        onRetirer={() => void retirer(index)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <aside className="flex w-70 shrink-0 flex-col gap-moyen">
        <Essai termes={termes} />
      </aside>
    </div>
  );
};

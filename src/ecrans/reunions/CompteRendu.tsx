import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { phraseErreur } from "@/lib/erreurs";
import {
  commands,
  type MeetingJob,
  type ProjectDetail,
  type SummaryTemplate,
} from "@/bindings";
import { useNavigation } from "@/app/navigation";
import {
  Bandeau,
  BarreDouce,
  Bouton,
  Groupe,
  Menu,
  useConfirmation,
} from "@/ui";
import { appeler } from "./appel";
import { etapeDe } from "./Enregistrement";
import { libelleErreur } from "./erreurs";
import { decouperCompteRendu, estTitre, texteTitre } from "./liste";
import { nomGabarit } from "@/lib/nomsLivres";
import { Icone } from "@/ui/icones/Icone";

/** The report as the model wrote it, its headings set apart. */
const Texte = ({ texte }: { texte: string }) => (
  <div className="select-text">
    {texte.split("\n").map((ligne, i) =>
      ligne.trim() === "" ? (
        <div key={i} className="h-petit" />
      ) : estTitre(ligne) ? (
        <h3
          key={i}
          className="pt-petit text-corps font-medium text-encre-titre"
        >
          {texteTitre(ligne)}
        </h3>
      ) : (
        <p
          key={i}
          className="whitespace-pre-wrap text-lecture text-encre-corps"
        >
          {ligne}
        </p>
      ),
    )}
  </div>
);

/**
 * Report of a meeting (Mac: the "Compte rendu" and "Actions" of VueFichiers):
 * the text with its checkable actions in place of the "Actions" part, Copy,
 * make or redo with a template, and what to do when no text model is ready.
 */
export const CompteRendu = ({
  projet,
  modeles,
  tache,
  surCoche,
  surChange,
  surErreur,
  surCopie,
}: {
  projet: ProjectDetail;
  modeles: SummaryTemplate[];
  /** The summary being written for this meeting, if any. */
  tache: MeetingJob | undefined;
  surCoche: (index: number, fait: boolean) => void;
  surChange: () => void;
  surErreur: (message: string) => void;
  surCopie: (texte: string) => void;
}) => {
  const { t } = useTranslation("reunions");
  const aller = useNavigation((s) => s.aller);
  const [sansModele, setSansModele] = useState(false);
  const { demander, dialogue } = useConfirmation();

  // A text model that is not ready is said before the user asks for a report.
  useEffect(() => {
    let vivant = true;
    void appeler(commands.getTextModelStatus()).then((r) => {
      if (vivant && r.ok) setSansModele(r.data.problem !== null);
    });
    return () => {
      vivant = false;
    };
  }, []);

  const resume = projet.summary;
  const actions = projet.meeting?.actions ?? [];
  const enCours = tache?.step.state === "summarizing";
  // The app's sentence for its code; Rust's English only folded (audit ET1).
  const echec =
    tache?.step.state === "failed"
      ? {
          phrase: phraseErreur(
            tache.step.code ? { code: tache.step.code } : null,
            "reunions",
          ),
          detail: tache.step.message,
        }
      : null;
  const gabarit = modeles.find((m) => m.id === projet.meeting?.template);
  const { avant, apres } = resume
    ? decouperCompteRendu(resume)
    : { avant: "", apres: "" };

  const resumer = async (modele: string) => {
    const r = await appeler(commands.summarizeMeeting(projet.id, modele));
    if (r.ok) {
      setSansModele(false);
      surChange();
    } else if (r.code === "no_text_model") setSansModele(true);
    else surErreur(libelleErreur(t, r));
  };

  const lignes = (
    <div className="flex flex-col gap-petit">
      {actions.length > 0 && (
        <div className="flex flex-col gap-demi">
          <h3 className="pt-petit text-corps font-medium text-encre-titre">
            {t("fiche.titreActions")}
          </h3>
          <ul className="divide-y divide-arete-filet">
            {actions.map((a, i) => (
              <li key={`${i}-${a.text}`}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={a.done}
                  onClick={() => surCoche(i, !a.done)}
                  className="focus-contour mouvement-doux flex min-h-controle w-full cursor-pointer items-start gap-moyen rounded-controle py-moyen text-left"
                >
                  <span
                    aria-hidden="true"
                    className={
                      a.done
                        ? "mt-fin grid size-4 shrink-0 place-items-center rounded-touche bg-accent-plein text-encre-sur-plein"
                        : "mt-fin grid size-4 shrink-0 place-items-center rounded-touche border border-arete-champ"
                    }
                  >
                    {a.done && <Icone symbole="checkmark" cote={11} />}
                  </span>
                  <span
                    className={
                      a.done
                        ? "text-corps text-encre-second line-through"
                        : "text-corps text-encre-corps"
                    }
                  >
                    {a.text}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-petit">
      <Groupe
        titre={t("fiche.compteRendu")}
        actions={
          <>
            {" "}
            <Menu
              titre={resume ? t("fiche.refaire") : t("fiche.faire")}
              elements={modeles.map((m) => ({
                libelle: nomGabarit(m),
                // Redoing replaces the report and its ticked actions: asked
                // first (audit U17).
                action: () =>
                  resume
                    ? demander({
                        titre: t("fiche.refaireTitre"),
                        texte: t("fiche.refaireTexte", {
                          nom: nomGabarit(m),
                        }),
                        libelle: t("fiche.refaireAction"),
                        annuler: t("fiche.refaireAnnuler"),
                        action: () => void resumer(m.id),
                      })
                    : void resumer(m.id),
                desactive: enCours || sansModele,
              }))}
            />
            {resume && (
              <Bouton onClick={() => surCopie(resume)}>
                {t("fiche.copier")}
              </Bouton>
            )}
          </>
        }
        note={
          resume && gabarit
            ? t("fiche.gabarit", { nom: nomGabarit(gabarit) })
            : undefined
        }
      >
        <div className="flex flex-col gap-large py-moyen">
          {resume ? (
            <>
              {avant && <Texte texte={avant} />}
              {lignes}
              {apres && <Texte texte={apres} />}
            </>
          ) : enCours && tache ? (
            <BarreDouce
              libelle={etapeDe(tache, t).libelle}
              valeur={etapeDe(tache, t).valeur}
            />
          ) : (
            <p className="text-corps text-encre-second">
              {t("fiche.sansCompteRendu")}
            </p>
          )}
          {resume && enCours && tache && (
            <BarreDouce
              libelle={etapeDe(tache, t).libelle}
              valeur={etapeDe(tache, t).valeur}
            />
          )}
        </div>
      </Groupe>
      {dialogue}
      {sansModele && (
        <Bandeau
          message={t("fiche.sansModele")}
          actions={
            <Bouton onClick={() => aller("modeles", "texte")}>
              {t("fiche.ouvrirModeles")}
            </Bouton>
          }
        />
      )}
      {echec && <Bandeau message={echec.phrase} detail={echec.detail} />}
    </div>
  );
};

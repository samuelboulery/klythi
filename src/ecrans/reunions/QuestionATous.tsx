import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, type MeetingsAnswer } from "@/bindings";
import { Bandeau, Bouton, Groupe, Roue } from "@/ui";
import { ChampQuestion } from "./ChampQuestion";
import { appeler } from "./appel";
import { libelleErreur } from "./erreurs";
import { horloge } from "@/lib/duree";
import { titreProjet } from "@/lib/nomsLivres";

/**
 * A question put to every meeting (Mac: `questionATous`): the answer, then
 * the passages it cites, each with its meeting and its time. A click on a
 * passage opens its meeting.
 */
export const QuestionATous = ({
  surOuvrir,
}: {
  surOuvrir: (id: string) => void;
}) => {
  const { t } = useTranslation("reunions");
  const [posee, setPosee] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [reponse, setReponse] = useState<MeetingsAnswer | null>(null);
  const demander = async (q: string) => {
    setEnCours(true);
    setErreur(null);
    const r = await appeler(commands.askMeetings(q));
    setEnCours(false);
    if (r.ok) {
      setReponse(r.data);
      setPosee(q);
    } else {
      setReponse(null);
      setErreur(libelleErreur(t, r));
    }
  };

  return (
    <div className="flex flex-col gap-petit">
      <ChampQuestion
        libelle={t("question.libelle")}
        invite={t("question.invite")}
        demander={t("question.demander")}
        aide={t("question.aide")}
        enCours={enCours}
        surDemander={(q) => void demander(q)}
      />
      {enCours && (
        <div className="text-corps text-encre-second">
          <Roue libelle={t("question.enCours")} />
        </div>
      )}
      {erreur && <Bandeau message={erreur} />}
      {reponse && (
        <Groupe titre={posee}>
          <p className="select-text whitespace-pre-wrap px-large py-moyen text-corps text-encre-corps">
            {reponse.answer}
          </p>
          {reponse.passages.map((p) => (
            <button
              key={p.number}
              type="button"
              title={t("question.ouvrir")}
              onClick={() => surOuvrir(p.meeting_id)}
              className="focus-contour mouvement-doux flex w-full cursor-pointer items-baseline gap-moyen px-large py-petit text-left hover:bg-surface-effleuree"
            >
              <span className="min-w-10 shrink-0 text-corps whitespace-nowrap tabular-nums text-encre-second">
                [{p.number}]
              </span>
              <span className="min-w-0 flex-1 truncate text-corps text-encre-corps">
                {titreProjet(p.title)}
              </span>
              <span className="text-corps tabular-nums text-encre-second">
                {p.position_ms === null
                  ? t("question.compteRendu")
                  : horloge(p.position_ms / 1000)}
              </span>
            </button>
          ))}
          <div className="px-large py-moyen">
            <Bouton onClick={() => setReponse(null)}>
              {t("question.effacer")}
            </Bouton>
          </div>
        </Groupe>
      )}
    </div>
  );
};

import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, type MeetingsAnswer } from "@/bindings";
import {
  Bandeau,
  Bouton,
  ChampRecherche,
  Icone,
  Groupe,
  LigneListe,
  Roue,
} from "@/ui";
import { attributLigne } from "@/app/navigation";
import { appeler } from "./appel";
import { libelleErreur } from "./erreurs";
import { horloge } from "@/lib/duree";
import { titreProjet } from "@/lib/nomsLivres";

/** The exact cited passage to focus when returning from a meeting.
 * This only lives while the Meetings section is mounted. */
export interface SourceContext {
  answer: MeetingsAnswer;
  number: number;
}

/**
 * A question put to every meeting (Mac: `questionATous`): the answer, then
 * the passages it cites, each with its meeting and its time. A click on a
 * passage opens its meeting.
 */
export const QuestionATous = ({
  surOuvrir,
  valeur,
  onChange,
  onAsking,
  source,
  onSource,
}: {
  source: SourceContext | null;
  onSource: (source: SourceContext | null) => void;
  valeur: string;
  onChange: (value: string) => void;
  onAsking: (active: boolean) => void;
  surOuvrir: (id: string) => void;
}) => {
  const { t } = useTranslation("reunions");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [reponse, setReponse] = useState<MeetingsAnswer | null>(
    source?.answer ?? null,
  );
  const [manque, setManque] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  const generation = useRef(0);

  const change = (value: string) => {
    generation.current++;
    setManque(false);
    setErreur(null);
    onSource(null);
    setReponse(null);
    setEnCours(false);
    onAsking(false);
    onChange(value);
  };
  const demander = async (q: string) => {
    if (enCours) return;
    if (!q) {
      setManque(true);
      champ.current?.focus();
      return;
    }
    const request = ++generation.current;
    setEnCours(true);
    setErreur(null);
    onSource(null);
    setReponse(null);
    onAsking(true);
    const r = await appeler(commands.askMeetings(q));
    if (request !== generation.current) return;
    setEnCours(false);
    if (r.ok) {
      setReponse(r.data);
    } else {
      onAsking(false);
      setErreur(libelleErreur(t, r));
    }
  };

  return (
    <div className="flex flex-col gap-petit">
      <ChampRecherche
        inputRef={champ}
        valeur={valeur}
        onChange={change}
        invite={t("recherche")}
        suggestions={[
          t("question.invite"),
          t("question.decisions"),
          t("question.actions"),
        ]}
        onSubmit={(q) => void demander(q)}
        invalidMessage={manque ? t("question.manque") : undefined}
        action={
          <Bouton
            variante="fantome"
            title={t("question.aide")}
            disabled={enCours}
            onClick={() => void demander(valeur.trim())}
            aria-label={t("question.demander")}
            icone={<Icone symbole="bubble.left" cote={17} />}
          >
            <span className="hidden @[420px]:inline">
              {t("question.demander")}
            </span>
          </Bouton>
        }
      />
      {enCours && (
        <div className="text-corps text-encre-second">
          <Roue libelle={t("question.enCours")} />
        </div>
      )}
      {erreur && <Bandeau message={erreur} />}
      {reponse && (
        <Groupe titre={valeur.trim()}>
          <p className="select-text whitespace-pre-wrap px-large py-moyen text-corps text-encre-corps">
            {reponse.answer}
          </p>
          {reponse.passages.map((p) => (
            <LigneListe
              key={p.number}
              compacte
              title={t("question.ouvrir")}
              {...(source?.number === p.number
                ? attributLigne(p.meeting_id)
                : {})}
              onClick={() => {
                onSource({ answer: reponse, number: p.number });
                surOuvrir(p.meeting_id);
              }}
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
            </LigneListe>
          ))}
          <div className="px-large py-moyen">
            <Bouton
              onClick={() => {
                change("");
                champ.current?.focus();
              }}
            >
              {t("question.effacer")}
            </Bouton>
          </div>
        </Groupe>
      )}
    </div>
  );
};

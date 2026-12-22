import { memo } from "react";
import { useTranslation } from "react-i18next";
import type { SegmentView } from "@/bindings";
import { Bouton, Groupe, LigneListe } from "@/ui";
import { filNotesReperes, rangVoix } from "./liste";
import { horloge } from "@/lib/duree";
import { Icone } from "@/ui/icones/Icone";
import { nomVoix } from "@/lib/nomsLivres";

const POINTS = [
  "bg-voix-1",
  "bg-voix-2",
  "bg-voix-3",
  "bg-voix-4",
  "bg-voix-5",
  "bg-voix-6",
];

export const idSegment = (i: number) => `segment-${i}`;

/**
 * Notebook notes and the favorite points ("repères") of the meeting. A click
 * brings the transcript to that moment without playing anything.
 */
export const NotesEtReperes = ({
  notes,
  segments,
  surAller,
}: {
  notes: string | null;
  segments: SegmentView[];
  surAller: (rang: number | null, ms: number | null) => void;
}) => {
  const { t } = useTranslation("reunions");
  const lignes = filNotesReperes(notes, segments, (i) => segments[i].favorite);
  if (lignes.length === 0)
    return <p className="text-corps text-encre-second">{t("notes.empty")}</p>;
  const ligne = (
    cle: string,
    temps: string | null,
    texte: string,
    action: (() => void) | null,
  ) => {
    const contenu = (
      <>
        <span className="w-14 shrink-0 text-corps tabular-nums text-encre-second">
          {temps ?? ""}
        </span>
        <span className="min-w-0 flex-1 text-corps text-encre-corps">
          {texte}
        </span>
      </>
    );
    return action ? (
      <LigneListe key={cle} compacte onClick={action} title={t("notes.aller")}>
        {contenu}
      </LigneListe>
    ) : (
      <div
        key={cle}
        className="flex items-baseline gap-moyen px-large py-petit"
      >
        {contenu}
      </div>
    );
  };
  return (
    <Groupe titre={t("notes.titre")}>
      {lignes.map((l, i) =>
        ligne(
          `${i}`,
          l.ms === null ? null : horloge(l.ms / 1000),
          l.repere === null ? l.texte : `${t("notes.repere")} : ${l.texte}`,
          segments.length === 0 || (l.repere === null && l.ms === null)
            ? null
            : () => surAller(l.repere, l.ms),
        ),
      )}
    </Groupe>
  );
};

/**
 * Transcript with speaker and time (Mac: the segments of VueFichiers).
 * Memoized: the page around it renders again at each meetings state, four
 * times a second while anything records, and the segments of a long meeting
 * cost to draw (audit PERF5).
 */
export const Transcription = memo(function Transcription({
  segments,
  voix,
  actif,
  surCopier,
}: {
  segments: SegmentView[];
  voix: string[];
  /** Segment a note or a point just brought into view. */
  actif: number | null;
  surCopier: () => void;
}) {
  const { t } = useTranslation("reunions");
  return (
    <Groupe titre={t("transcription.titre")}>
      {segments.length === 0 ? (
        <p className="px-large py-moyen text-corps text-encre-second">
          {t("transcription.vide")}
        </p>
      ) : (
        <>
          <div className="flex px-large py-moyen">
            <Bouton onClick={surCopier}>{t("transcription.copier")}</Bouton>
          </div>
          <ol className="divide-y divide-arete-filet select-text">
            {segments.map((s, i) => (
              <li
                key={`${s.start_ms}-${i}`}
                id={idSegment(i)}
                tabIndex={-1}
                className={
                  i === actif
                    ? "focus-contour flex gap-moyen bg-nav-active px-petit py-moyen"
                    : "flex gap-moyen px-petit py-moyen"
                }
              >
                <span className="w-14 shrink-0 pt-fin text-corps tabular-nums text-encre-second">
                  {horloge(s.start_ms / 1000)}
                </span>
                <p className="min-w-0 flex-1 text-corps text-encre-corps">
                  {s.speaker && (
                    <span className="mr-petit inline-flex items-center gap-demi font-medium text-encre-titre">
                      <span
                        aria-hidden="true"
                        className={`size-2 rounded-full ${POINTS[rangVoix(voix, s.speaker) - 1]}`}
                      />
                      {nomVoix(s.speaker)}
                      {t("transcription.separateur")}
                    </span>
                  )}
                  {s.text}
                  {s.favorite && (
                    <>
                      <Icone
                        symbole="flag"
                        cote={14}
                        className="ml-petit inline text-accent"
                      />
                      <span className="sr-only">
                        {" "}
                        {t("transcription.favori")}
                      </span>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ol>
        </>
      )}
    </Groupe>
  );
});

import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { SegmentView } from "@/bindings";
import { Icone, Menu, cx, type ElementMenu } from "@/ui";
import { nomVoix } from "@/lib/nomsLivres";
import {
  caracteresAvant,
  horodatage,
  nomDecalage,
  teinteVoix,
} from "../logique";

/** What the row asks the editor to do. */
export interface ActionsSegment {
  taper: (texte: string) => void;
  valider: () => void;
  lireDepuis: () => void;
  favori: () => void;
  scinder: (texte: string, auCar: number) => void;
  fusionner: () => void;
  inserer: () => void;
  supprimer: () => void;
  supprimerTout: () => void;
  locuteur: (nom: string | null) => void;
  nouveauLocuteur: () => void;
  bord: (bord: "debut" | "fin", deltaMs: number) => void;
}

const DECALAGES = [-1000, -100, 100, 1000];

/**
 * One segment (Mac: the row of `liste` in VueFichiers): time, speaker, text
 * you edit in place, favorite. Enter cuts the text at the caret. The
 * highlight is the row's background, as on the Mac: 0.45 the occurrence
 * aimed at, 0.22 what is heard, 0.14 the other occurrences.
 */
export const LigneSegment = ({
  rang,
  segment,
  texte,
  speakers,
  millisecondes,
  ton,
  lectureSeule,
  focus,
  dernier,
  actions,
}: {
  rang: number;
  segment: SegmentView;
  /** The draft if the field is being edited, else the segment's text. */
  texte: string;
  speakers: string[];
  millisecondes: boolean;
  ton: "vise" | "entendu" | "trouve" | null;
  lectureSeule: boolean;
  focus: boolean;
  dernier: boolean;
  actions: ActionsSegment;
}) => {
  const { t, i18n } = useTranslation("transcriptions");
  const champ = useRef<HTMLTextAreaElement>(null);

  // The field grows with its text: no inner scrollbar, no cut line.
  useLayoutEffect(() => {
    const c = champ.current;
    if (!c) return;
    c.style.height = "auto";
    c.style.height = `${c.scrollHeight}px`;
  });
  useLayoutEffect(() => {
    if (focus) champ.current?.focus();
  }, [focus]);

  const heure = horodatage(segment.start_ms, millisecondes);
  const favoriLibelle = segment.favorite
    ? t("segment.retirerFavori")
    : t("segment.ajouterFavori");

  const locuteurs: ElementMenu[] = [
    ...speakers.slice(0, 9).map((s) => ({
      libelle: nomVoix(s),
      action: () => actions.locuteur(s),
      icone: <span className={cx("size-demi rounded-full", teinteVoix(s))} />,
    })),
    { libelle: t("segment.nouveauLocuteur"), action: actions.nouveauLocuteur },
    {
      libelle: t("segment.retirerLocuteur"),
      action: () => actions.locuteur(null),
      desactive: segment.speaker === null,
    },
  ];
  const nom = (ms: number) => nomDecalage(ms, i18n.language);
  const plus: ElementMenu[] = [
    {
      libelle: t("segment.fusionner"),
      action: actions.fusionner,
      desactive: dernier,
    },
    ...(["debut", "fin"] as const).flatMap((b) =>
      DECALAGES.map((ms) => ({
        libelle: t(`segment.${b}`, { decalage: nom(ms) }),
        action: () => actions.bord(b, ms),
      })),
    ),
    { libelle: t("segment.inserer"), action: actions.inserer },
    { libelle: t("segment.supprimer"), action: actions.supprimer },
    {
      libelle: t("segment.supprimerTout"),
      aide: t("segment.supprimerToutAide"),
      action: actions.supprimerTout,
    },
  ];

  return (
    <div
      data-rang={rang}
      className={cx(
        "group relative flex items-start gap-petit px-moyen py-petit before:absolute before:inset-x-0 before:bottom-0 before:h-px before:bg-arete-filet [--spacing-controle:28px]",
        ton === "vise" && "bg-nav-active inset-ring-2 inset-ring-accent",
        ton === "entendu" && "bg-accent-obsidienne/20",
        ton === "trouve" && "bg-accent-obsidienne/10",
      )}
    >
      <button
        type="button"
        onClick={actions.lireDepuis}
        aria-label={t("segment.lireDepuis", { heure })}
        className="focus-contour mouvement-doux -my-fin h-6 w-14 shrink-0 cursor-pointer rounded-controle text-left text-corps leading-5 text-encre-second tabular-nums hover:text-encre-titre"
      >
        {heure}
      </button>
      <span className="flex h-5 w-22 shrink-0 items-center gap-demi">
        {segment.speaker && (
          <>
            <span
              aria-hidden="true"
              className={cx(
                "size-demi shrink-0 rounded-full",
                teinteVoix(segment.speaker),
              )}
            />
            <span
              title={nomVoix(segment.speaker)}
              className="truncate text-corps leading-5 font-medium text-encre-titre"
            >
              {nomVoix(segment.speaker)}
            </span>
          </>
        )}
      </span>
      <textarea
        ref={champ}
        rows={1}
        value={texte}
        readOnly={lectureSeule}
        aria-label={t("segment.champ", { rang: rang + 1 })}
        onChange={(e) => actions.taper(e.target.value.replace(/\r?\n/g, " "))}
        onBlur={actions.valider}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
            return;
          e.preventDefault();
          if (lectureSeule) return;
          actions.scinder(
            e.currentTarget.value,
            caracteresAvant(
              e.currentTarget.value,
              e.currentTarget.selectionStart,
            ),
          );
        }}
        className="min-h-5 min-w-0 flex-1 resize-none select-text overflow-hidden focus-contour rounded-controle bg-transparent text-lecture text-encre-corps focus:bg-surface-taillee"
      />
      {/* The controls stand on the text's first line, the buttons overflow
          it into the row's padding, so a one-line segment is one line and
          16 px high, not 56 (UI audit HV-05). */}
      <div className="flex h-5 shrink-0 items-center gap-serre">
        <button
          type="button"
          disabled={lectureSeule}
          onClick={actions.favori}
          aria-label={favoriLibelle}
          aria-pressed={segment.favorite}
          title={favoriLibelle}
          className={cx(
            "focus-contour mouvement-doux grid size-6 shrink-0 cursor-pointer place-items-center rounded-controle hover:text-encre-titre disabled:pointer-events-none",
            segment.favorite ? "text-accent-obsidienne" : "text-encre-second",
          )}
        >
          <Icone symbole="star" cote={14} plein={segment.favorite} />
        </button>
        {!lectureSeule && (
          <div className="actions-ligne flex shrink-0 items-center gap-serre mouvement-doux transition-opacity">
            <Menu
              titre={t("segment.locuteur")}
              icone={<Icone symbole="person.2" cote={14} />}
              elements={locuteurs}
              alignement="droite"
            />
            <Menu
              titre={t("segment.plus")}
              icone={<Icone symbole="ellipsis.circle" cote={14} />}
              elements={plus}
              alignement="droite"
            />
          </div>
        )}
      </div>
    </div>
  );
};

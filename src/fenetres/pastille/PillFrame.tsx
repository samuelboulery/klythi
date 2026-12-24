import type {
  CSSProperties,
  MouseEvent,
  PointerEvent,
  ReactNode,
  Ref,
} from "react";
import { useTranslation } from "react-i18next";
import type { PastilleEdge, PastilleShape, ProposalAnswer } from "@/bindings";
import { Icone, cx } from "@/ui";
import { PixelMeter } from "../hud/PixelMeter";
import { useMouvementReduit, type NiveauPiste } from "../niveauxReunion";
import { BoutonPastille } from "../BoutonPastille";

/** The rounded join between the rail and the screen's edge, in px. */
const JOINT = 18;
/** Width of a rail on a side, height of the head on the top edge. */
const RAIL = 56;
/** Space between the rail and a card. */
const ECART = 8;
export const ENREGISTREMENT = [
  "recording",
  "starting",
  "paused",
  "marker",
  "silent",
];

/** Circumference of a circle of radius `r`. */
const tour = (r: number) => 2 * Math.PI * r;

/**
 * One of the two joins: a square whose corner toward the rail is filled,
 * cut by a quarter circle, so the rail flows into the edge of the screen.
 */
const Joint = ({
  coin,
  style,
  encoche,
}: {
  coin: "0 0" | "100% 0" | "0 100%" | "100% 100%";
  style: CSSProperties;
  encoche: boolean;
}) => (
  <span
    aria-hidden
    data-joint
    className="pointer-events-none absolute"
    style={{
      width: JOINT,
      height: JOINT,
      background: `radial-gradient(circle at ${coin}, transparent ${JOINT - 0.5}px, var(${
        encoche ? "--color-encoche" : "--hud-fond"
      }) ${JOINT}px)`,
      ...style,
    }}
  />
);

/** The button that is the pastille at rest: while it records, the sound as the
 * dictation bubble draws it; else a sign in a ring. */
export const MicrophoneButton = ({
  forme,
  niveau,
  pourcent,
  titre,
  aide,
  ouvert,
  onClick,
}: {
  forme: PastilleShape["shape"];
  /** The sound being recorded; nothing before nor after. */
  niveau?: NiveauPiste;
  pourcent: number | null;
  titre: string;
  aide?: string;
  ouvert: boolean | undefined;
  onClick: () => void;
}) => {
  const reduit = useMouvementReduit();
  const c = tour(19.5);
  const enPause = forme === "paused";
  const bleu = ["proposed", "preparing", "ready", "to_transcribe"].includes(
    forme,
  );
  const arc =
    forme === "preparing" && pourcent !== null
      ? `${(c * pourcent) / 100} ${c}`
      : forme === "proposed"
        ? "4 6"
        : `${c} ${c}`;
  const ecoute = niveau && ENREGISTREMENT.includes(forme) && !enPause;
  return (
    <button
      type="button"
      data-puce
      aria-label={titre}
      title={aide ?? titre}
      aria-expanded={ouvert}
      onClick={onClick}
      className={cx(
        "focus-contour relative flex size-11 shrink-0 cursor-pointer items-center justify-center",
        ecoute ? "rounded-controle" : "rounded-full bg-surface-repos",
        bleu ? "text-accent-obsidienne" : "text-encre-titre",
        enPause && "text-encre-second",
      )}
    >
      {!ecoute && (
        <svg
          width="44"
          height="44"
          viewBox="0 0 44 44"
          aria-hidden
          className="absolute inset-0 -rotate-90"
        >
          <circle
            cx="22"
            cy="22"
            r="19.5"
            fill="none"
            strokeWidth="2"
            className="stroke-surface-survol"
          />
          <circle
            cx="22"
            cy="22"
            r="19.5"
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={arc}
            className={cx(
              "mouvement-jauge transition-[stroke-dasharray]",
              bleu
                ? "stroke-accent-obsidienne"
                : enPause
                  ? "stroke-encre-second"
                  : "stroke-ambre-repli",
            )}
          />
        </svg>
      )}
      {ecoute ? (
        <PixelMeter
          samples={niveau.onde}
          level={niveau.niveau}
          still={reduit}
          format="square"
        />
      ) : forme === "paused" ? (
        <Icone symbole="pause" cote={16} />
      ) : forme === "ready" ? (
        <Icone symbole="checkmark" cote={18} epaisseur={2.6} />
      ) : forme === "preparing" ? (
        <span className="font-mono text-second tabular-nums">
          {pourcent === null ? "…" : `${pourcent}`}
        </span>
      ) : (
        <Icone symbole="mic" cote={18} />
      )}
      {forme === "silent" && (
        <span
          aria-hidden
          className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-ambre-repli text-mention font-bold text-fond-obsidienne"
        >
          !
        </span>
      )}
    </button>
  );
};

/** A card beside the rail: what needs an answer, or a passing word. */
export const Carte = ({
  children,
  libelle,
}: {
  children: ReactNode;
  libelle: string;
}) => (
  <div
    role="group"
    aria-label={libelle}
    data-carte
    className="surface-taillee flex w-max max-w-75 flex-col gap-petit rounded-carte p-moyen text-second text-encre-corps shadow-flottant"
  >
    {children}
  </div>
);

export const Ligne = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-serre">{children}</div>
);

/** The live window and the illustrated preview share the very same proposal. */
export const ProposalCard = ({
  name,
  onAnswer,
}: {
  name: string;
  onAnswer: (answer: ProposalAnswer) => void;
}) => {
  const { t } = useTranslation("fenetres");
  return (
    <Carte libelle={t("pastille.nom")}>
      <span className="font-semibold text-encre-titre">
        {t("pastille.utiliseLeMicro", { nom: name })}
      </span>
      <Ligne>
        <BoutonPastille
          titre={t("pastille.enregistrer")}
          principal
          onClick={() => onAnswer("record")}
        />
        <BoutonPastille
          titre={t("pastille.toujours")}
          aide={t("pastille.toujoursAide")}
          onClick={() => onAnswer("always_for_app")}
        />
        <BoutonPastille
          titre={t("pastille.jamais")}
          aide={t("pastille.jamaisAide")}
          onClick={() => onAnswer("never_for_app")}
        />
        <BoutonPastille
          symbole="xmark"
          titre={t("pastille.ignorer")}
          onClick={() => onAnswer("ignore")}
        />
      </Ligne>
    </Carte>
  );
};

/** The dock, its joins and its card. Only the native window can be dragged. */
export const PillFrame = ({
  ref,
  edge,
  shape,
  interactions,
  dragging = false,
  encoche = false,
  highContrast = false,
  card,
  controls,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  edge: PastilleEdge;
  shape: PastilleShape["shape"];
  interactions?: {
    onPointerDown: (event: PointerEvent) => void;
    /** Before the buttons: the click that ends a drag is not theirs. */
    onClickCapture: (event: MouseEvent) => void;
    onEnter: () => void;
    onLeave: () => void;
  };
  dragging?: boolean;
  encoche?: boolean;
  highContrast?: boolean;
  card: ReactNode;
  controls?: ReactNode;
  children: ReactNode;
}) => {
  const { t } = useTranslation("fenetres");
  const top = edge === "top";
  // The dictation bubble's navy, the same in every theme.
  const fond = encoche ? "bg-encoche" : "bg-(--hud-fond)";
  const joints: {
    coin: Parameters<typeof Joint>[0]["coin"];
    style: CSSProperties;
  }[] = dragging
    ? []
    : top
      ? [
          { coin: "0 100%", style: { top: 0, left: -JOINT } },
          { coin: "100% 100%", style: { top: 0, right: -JOINT } },
        ]
      : edge === "right"
        ? [
            { coin: "0 0", style: { top: -JOINT, right: 0 } },
            { coin: "0 100%", style: { bottom: -JOINT, right: 0 } },
          ]
        : [
            { coin: "100% 0", style: { top: -JOINT, left: 0 } },
            { coin: "100% 100%", style: { bottom: -JOINT, left: 0 } },
          ];

  const rail = (
    <div
      data-rail
      // Navy, or the notch's black: dark inks, including with a light theme.
      data-theme={highContrast ? "contraste-sombre" : "obsidienne"}
      onPointerDown={interactions?.onPointerDown}
      onClickCapture={interactions?.onClickCapture}
      onMouseEnter={interactions?.onEnter}
      onMouseLeave={interactions?.onLeave}
      onFocus={interactions?.onEnter}
      onBlur={interactions?.onLeave}
      className={cx(
        "relative flex shrink-0 select-none flex-col items-center gap-demi border-arete-controle",
        fond,
        dragging ? "cursor-grabbing" : "cursor-grab",
        dragging
          ? "rounded-[28px] border"
          : top
            ? cx(
                "rounded-b-[22px] px-petit pb-petit pt-demi",
                !encoche && "border-x border-b",
              )
            : edge === "right"
              ? "rounded-l-[20px] border-y border-l"
              : "rounded-r-[20px] border-y border-r",
        !top && "w-14 pb-petit pt-demi",
      )}
      style={{ minWidth: top ? undefined : RAIL }}
    >
      {joints.map((j) => (
        <Joint key={j.coin} coin={j.coin} style={j.style} encoche={encoche} />
      ))}
      <div
        className={cx(
          "flex items-center gap-demi",
          top ? "flex-row" : "flex-col",
        )}
      >
        {children}
      </div>
      {controls}
    </div>
  );

  return (
    <div
      ref={ref}
      data-fenetre={interactions ? "pastille" : undefined}
      data-forme={shape}
      data-cote={edge}
      aria-label={t("pastille.nom")}
      role="group"
      className={cx(
        "inline-flex min-w-0 items-start text-second text-encre-corps",
        top
          ? "flex-col items-center"
          : edge === "right"
            ? "flex-row-reverse"
            : "flex-row",
      )}
      style={{
        gap: ECART,
        padding: top ? `0 ${JOINT}px ${ECART}px` : `${JOINT}px 0`,
      }}
    >
      {rail}
      {card}
    </div>
  );
};

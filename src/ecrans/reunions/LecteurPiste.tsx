import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bouton } from "@/ui";
import { PixelTrack } from "@/ui/PixelTrack";
import { urlFichier } from "./appel";
import { horloge } from "@/lib/duree";
import { Icone } from "@/ui/icones/Icone";

/**
 * Player of one audio track of a meeting: play and pause, a seek bar, the
 * time. The file is loaded only when played (`preload="none"`); a failure to
 * read it is said, not swallowed.
 */
export const LecteurPiste = ({
  piste,
  chemin,
  dureeSecs,
}: {
  piste: string;
  chemin: string;
  dureeSecs: number | null;
}) => {
  const { t } = useTranslation("reunions");
  const audio = useRef<HTMLAudioElement>(null);
  const [joue, setJoue] = useState(false);
  const [temps, setTemps] = useState(0);
  const [duree, setDuree] = useState(dureeSecs ?? 0);
  const [erreur, setErreur] = useState(false);

  const basculer = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch((e: unknown) => {
        console.error("audio play failed:", e);
        setErreur(true);
      });
    } else el.pause();
  };

  return (
    <div className="flex items-center gap-moyen px-large py-petit">
      <span className="w-16 shrink-0 text-corps text-encre-corps">{piste}</span>
      <Bouton
        variante="plein"
        className="w-controle rounded-full! p-0!"
        aria-label={t(joue ? "audio.pause" : "audio.lire", { piste })}
        onClick={basculer}
        icone={
          joue ? (
            <Icone symbole="pause" cote={14} />
          ) : (
            <Icone symbole="play" cote={14} />
          )
        }
      />
      <span className="shrink-0 font-mono text-corps tabular-nums text-encre-second">
        {horloge(temps)}
      </span>
      <PixelTrack
        label={t("audio.position", { piste })}
        duration={duree}
        position={temps}
        seek={(seconds) => {
          if (audio.current) audio.current.currentTime = seconds;
          setTemps(seconds);
        }}
      />
      <span className="shrink-0 font-mono text-corps tabular-nums text-encre-second">
        {horloge(duree)}
      </span>
      {erreur && (
        <span role="alert" className="text-corps text-encre-titre">
          {t("audio.erreur")}
        </span>
      )}
      <audio
        ref={audio}
        preload="none"
        src={urlFichier(chemin) || undefined}
        onPlay={() => setJoue(true)}
        onPause={() => setJoue(false)}
        onEnded={() => setJoue(false)}
        onError={() => setErreur(true)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration))
            setDuree(e.currentTarget.duration);
        }}
        onTimeUpdate={(e) => setTemps(e.currentTarget.currentTime)}
      />
    </div>
  );
};

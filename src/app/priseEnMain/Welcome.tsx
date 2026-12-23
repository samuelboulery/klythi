import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import { ListeningBar, HudFrame } from "@/fenetres/hud/ListeningBar";
import { CLOCHE } from "@/fenetres/regles";
import { useTitreFenetre } from "@/lib/titreFenetre";
import { prefersReducedMotion } from "@/lib/utils/motion";
import { Bouton, Feuille, Groupe, Icone, Marque, cx } from "@/ui";
import { ChoixLangue } from "../ChoixLangue";
import { LigneInfo } from "./Cadre";
import { WelcomeSign } from "./WelcomeSign";

function subscribeMotion(change: () => void) {
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function Privacy({ close }: { close: () => void }) {
  const { t } = useTranslation("accueil");
  const title = useId();
  return (
    <Feuille trame idTitre={title} onFermer={close}>
      <div className="flex flex-col gap-large">
        <h2 id={title} className="text-titre-section text-encre-titre">
          {t(type() === "macos" ? "bienvenue.localMac" : "bienvenue.local")}
        </h2>
        <p className="text-chapeau text-encre-second">
          {t("bienvenue.localAide")}
        </p>
        <Groupe liste titre={t("bienvenue.ecoute")}>
          <LigneInfo
            icone={<Icone symbole="mic" cote={20} />}
            titre={t("bienvenue.micro")}
            aide={t("bienvenue.microAide")}
          />
          <LigneInfo
            icone={<Icone symbole="waveform" cote={20} />}
            titre={t("bienvenue.son")}
            aide={t("bienvenue.sonAide")}
          />
        </Groupe>
        <Bouton className="self-end" onClick={close}>
          {t("commun:fenetre.fermer")}
        </Bouton>
      </div>
    </Feuille>
  );
}

// A three-second sample, independent of the recorder, system shortcuts and paste.
const FRAMES = 60;
function exampleLevels(frame: number) {
  return CLOCHE.map((_, i) => {
    const a = (frame - CLOCHE.length + 1 + i) * 0.164;
    return (
      0.112 +
      0.83 *
        (0.5 + 0.5 * Math.sin(2.6 * a) * Math.cos(1.47 * a)) *
        (0.63 + 0.37 * Math.sin(Math.PI * a))
    );
  });
}

export function Welcome({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation("accueil");
  const [privacy, setPrivacy] = useState(false);
  const [start, setStart] = useState<number | null>(null);
  const [frame, setFrame] = useState(0);
  const still = useSyncExternalStore(subscribeMotion, prefersReducedMotion);
  const playing = start !== null;
  const closeFromSign = playing && still;
  const sentence = t("bienvenue.phrase");
  const complete = frame === FRAMES || still;
  const typed = complete
    ? sentence
    : sentence.slice(
        0,
        Math.floor((sentence.length * Math.max(0, frame - 7)) / 51),
      );
  useTitreFenetre(t("rail.etapes.bienvenue"));

  const play = () => {
    setFrame(0);
    setStart(performance.now());
  };
  useEffect(() => {
    if (start === null || still) return;
    const timer = window.setInterval(() => {
      const current = Math.min(
        FRAMES,
        Math.floor((performance.now() - start) / 50),
      );
      setFrame(current);
      if (current === FRAMES) window.clearInterval(timer);
    }, 50);
    return () => window.clearInterval(timer);
  }, [start, still]);
  useEffect(() => {
    if (!playing || privacy) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setStart(null);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [playing, privacy]);

  return (
    <main className="welcome relative grid min-w-0 flex-1 grid-rows-[auto_1fr_auto] overflow-y-auto">
      <header className="flex items-center justify-between gap-petit pt-titre">
        <Marque className="text-marque" />
        <div className="flex items-center text-encre-second [&_select]:border-transparent [&_select]:bg-transparent [&_select:hover]:bg-surface-survol">
          <Icone symbole="globe" cote={18} />
          <ChoixLangue largeur={0} />
        </div>
      </header>
      <div className="min-w-0 self-center pb-[clamp(20px,4svh,72px)] text-center">
        <div className="welcome-stage relative px-serre">
          <button
            type="button"
            className={cx(
              "focus-contour mouvement-ample mx-auto block size-full cursor-pointer transition-transform",
              playing && "welcome-playing",
            )}
            aria-label={t(
              closeFromSign
                ? "bienvenue.masquer"
                : playing
                  ? "bienvenue.rejouer"
                  : "bienvenue.animer",
            )}
            onClick={closeFromSign ? () => setStart(null) : play}
          >
            <WelcomeSign still={still} start={start} />
          </button>
          {playing && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -bottom-1 flex justify-center px-moyen"
            >
              <HudFrame preview>
                <ListeningBar
                  samples={exampleLevels(still ? FRAMES : frame)}
                  level={0.7}
                  still={still}
                  modeName={t("commun:modesLivres.message")}
                  seconds={still ? 3 : frame / 20}
                />
              </HudFrame>
            </div>
          )}
        </div>
        <h1
          className={cx(
            "px-large font-display text-balance text-encre-titre",
            playing ? "text-welcome-example" : "text-welcome-title",
          )}
        >
          <span className="sr-only">
            {playing ? sentence : t("bienvenue.titre")}
          </span>
          <span aria-hidden="true">
            {playing ? typed : t("bienvenue.titre")}
            <span className="ml-[.09em] inline-block h-[.94em] w-[.052em] bg-accent align-[-.062em]" />
          </span>
        </h1>
        <p className="sr-only" role="status">
          {playing && complete ? sentence : ""}
        </p>
        <p className="mt-[clamp(13px,2.2svh,24px)] px-large text-welcome-copy text-balance text-encre-second">
          {t(playing ? "bienvenue.insertion" : "bienvenue.texte")}
          <span className="block">
            {t(playing ? "bienvenue.simulation" : "bienvenue.reunions")}
          </span>
        </p>
        <div className="welcome-actions flex flex-wrap items-center justify-center">
          <Bouton
            icone={<Icone symbole={playing ? "xmark" : "play"} cote={18} />}
            onClick={playing ? () => setStart(null) : play}
          >
            {t(playing ? "bienvenue.fermer" : "bienvenue.exemple")}
          </Bouton>
          <Bouton variante="plein" autoFocus onClick={onStart}>
            {t("pied.commencer")}
            <Icone symbole="arrow.right" cote={18} />
          </Bouton>
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-x-large text-encre-second">
        <button
          type="button"
          className="focus-contour inline-flex min-h-11 cursor-pointer items-center gap-petit rounded-controle text-left hover:text-accent"
          onClick={(event) => {
            event.currentTarget.focus();
            setPrivacy(true);
          }}
        >
          <Icone symbole="lock" cote={17} />
          {t(type() === "macos" ? "bienvenue.gardeMac" : "bienvenue.garde")}
          <Icone symbole="chevron.right" cote={12} />
        </button>
        <span className="inline-flex items-center gap-petit">
          <Icone symbole="clock" cote={17} />
          {t("bienvenue.duree")}
        </span>
      </footer>
      {privacy && <Privacy close={() => setPrivacy(false)} />}
    </main>
  );
}

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, events, type EngineState } from "@/bindings";
import { useOsType } from "@/hooks/useOsType";
import { useSettings } from "@/hooks/useSettings";
import { useModelStore } from "@/stores/modelStore";
import { libelleRaccourci } from "@/lib/utils/keyboard";
import { Bandeau, BarreDouce, Bouton, Touches } from "@/ui";
import { EnteteEtape } from "./Cadre";

/** The dictation shortcut as keys, and how it is pressed. */
export const useRaccourci = () => {
  const { i18n } = useTranslation("commun");
  const os = useOsType();
  const { settings } = useSettings();
  const binding = settings?.bindings?.transcribe?.current_binding ?? "";
  return {
    libelle: libelleRaccourci(binding, os === "macos", i18n.language) ?? "",
    activation: settings?.shortcut_activation ?? "hold_or_toggle",
  };
};

/** Where the transcription model stands, kept up to date. */
const useMoteur = () => {
  const [moteur, setMoteur] = useState<EngineState | null>(null);
  useEffect(() => {
    let vivant = true;
    commands
      .getEngineState()
      .then((r) => {
        if (vivant && r.status === "ok") setMoteur(r.data);
      })
      .catch((e) => console.error("get_engine_state failed:", e));
    const ecoute = events.engineState.listen((e) => setMoteur(e.payload));
    return () => {
      vivant = false;
      void ecoute.then((f) => f());
    };
  }, []);
  return moteur;
};

/** How long after Rust says "typed" the text may still take to land. */
const DELAI_ARRIVEE_MS = 3000;

/**
 * Calls `onReussie` once a dictation landed in the box: Rust says it typed a
 * text (`TranscriptionCompleteEvent`, whatever the paste method: a `paste`
 * event would miss direct typing and count the person's own Ctrl+V), and
 * the box changed since the recording started. Either may come first. A
 * text only copied (macOS without the automatic paste) has no deadline: the
 * person pastes it. Returns what to call when the box's text changes, and
 * whether a copied text waits for that.
 */
const useDicteeArrivee = (onReussie: () => void) => {
  const texte = useRef("");
  const auDepart = useRef("");
  const ecriteA = useRef<number | null>(null);
  const [aColler, setAColler] = useState(false);
  const rappel = useRef(onReussie);
  rappel.current = onReussie;

  useEffect(() => {
    const depart = events.recordingStateEvent.listen(({ payload }) => {
      if (payload.phase !== "started") return;
      auDepart.current = texte.current;
      ecriteA.current = null;
      setAColler(false);
    });
    const fin = events.transcriptionCompleteEvent.listen(({ payload }) => {
      if (payload.outcome === "copied") return setAColler(true);
      if (payload.outcome !== "typed") return;
      if (texte.current.trim() && texte.current !== auDepart.current)
        rappel.current();
      else ecriteA.current = Date.now();
    });
    return () => {
      void depart.then((f) => f());
      void fin.then((f) => f());
    };
  }, []);

  const surTexte = (valeur: string) => {
    texte.current = valeur;
    if (aColler && valeur.trim()) {
      setAColler(false);
      rappel.current();
    } else if (
      valeur.trim() &&
      ecriteA.current !== null &&
      Date.now() - ecriteA.current < DELAI_ARRIVEE_MS
    )
      rappel.current();
  };
  return { surTexte, aColler };
};

/**
 * A real dictation into a box of this window: the shortcut records, the
 * model transcribes, Klythi pastes here as it would anywhere. Text typed by
 * hand is not a success, and holds nobody: Continue and Skip stay open.
 */
export const EtapeDictee = ({
  reussie,
  onReussie,
}: {
  reussie: boolean;
  onReussie: () => void;
}) => {
  const { t } = useTranslation("accueil");
  const { libelle, activation } = useRaccourci();
  const moteur = useMoteur();
  const [texte, setTexte] = useState("");
  const { surTexte, aColler } = useDicteeArrivee(onReussie);
  const etat = moteur?.status.state;

  return (
    <>
      <EnteteEtape
        titre={t("dictee.titre")}
        texte={t(`dictee.consigne.${activation}`, { touche: libelle })}
      />
      <section className="flex flex-col gap-petit rounded-controle bg-fond p-5">
        <p className="font-mono text-legende uppercase text-encre-second">
          {t("dictee.exemple")}
        </p>
        <p className="text-titre-section font-normal text-encre-corps">
          {t("dictee.phrase")}
        </p>
      </section>
      <label className="flex flex-col gap-petit">
        <span className="font-mono text-legende uppercase text-encre-second">
          {t("dictee.champ")}
        </span>
        <textarea
          // The box the paste lands in: focused at once, as a first try
          // should need nothing but the shortcut.
          autoFocus
          rows={3}
          value={texte}
          placeholder={t("dictee.placeholder")}
          onChange={(e) => {
            setTexte(e.target.value);
            surTexte(e.target.value);
          }}
          className="focus-contour w-full resize-none select-text rounded-controle border border-arete-champ bg-surface-taillee px-large py-moyen text-titre-section font-normal text-encre-titre placeholder:text-encre-second focus-visible:border-accent"
        />
      </label>
      <div className="flex min-h-controle items-center gap-moyen">
        {libelle && <Touches libelle={libelle} />}
        <p aria-live="polite" className="text-corps text-encre-second">
          {aColler
            ? t("dictee.copiee")
            : reussie
              ? t("dictee.reussie")
              : etat === "missing"
                ? null
                : etat === "loading"
                  ? t("dictee.chargement")
                  : null}
        </p>
      </div>
      {etat === "missing" && <EnAttente />}
      {moteur?.status.state === "failed" && (
        <Bandeau
          message={t("dictee.echec")}
          detail={moteur.status.message}
          actions={
            <Bouton
              onClick={() =>
                void useModelStore
                  .getState()
                  .selectModel(useModelStore.getState().currentModel)
              }
            >
              {t("dictee.reessayer")}
            </Bouton>
          }
        />
      )}
    </>
  );
};

/** No model yet: one is downloading, or none was chosen. */
const EnAttente = () => {
  const { t } = useTranslation("accueil");
  const telechargements = useModelStore((s) => s.downloadingModels);
  const progres = useModelStore((s) => s.downloadProgress);
  const id = Object.keys(telechargements)[0];
  if (!id) return <Bandeau message={t("dictee.sansModele")} />;
  const p = progres[id];
  return (
    <BarreDouce
      libelle={t("dictee.attente")}
      valeur={p && p.total > 0 ? p.downloaded / p.total : undefined}
    />
  );
};

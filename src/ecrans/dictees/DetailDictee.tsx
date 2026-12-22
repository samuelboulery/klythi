import { phraseLocale } from "@/lib/erreurs";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, type Dictation, type Mode } from "@/bindings";
import { useNavigation } from "@/app/navigation";
import { Bouton, Menu, Roue } from "@/ui";
import { Capture, selectionDans } from "@/ecrans/vocabulaire/Capture";
import { appeler } from "./appel";
import { Feuille } from "@/ui/Feuille";
import { mesures } from "./liste";
import { duree } from "@/lib/duree";
import { nomMode } from "@/lib/nomsLivres";
import { Icone } from "@/ui/icones/Icone";

/**
 * Detail of a dictation (Mac: DetailDictee in VueHistorique.swift): full
 * text, origin, measures, and "Process again with…", which shows another
 * mode's result without touching the history unless asked.
 */
export const DetailDictee = ({
  entree,
  surFermer,
  surSupprimer,
  surRemplace,
}: {
  entree: Dictation;
  surFermer: () => void;
  surSupprimer: () => void;
  /** The text was replaced in the history: the new entry as Rust kept it. */
  surRemplace: (entree: Dictation) => void;
}) => {
  const { t, i18n } = useTranslation("dictees");
  const { t: tv } = useTranslation("vocabulaire");
  const idTitre = useId();
  const [modes, setModes] = useState<Mode[]>([]);
  const [enCours, setEnCours] = useState(false);
  const aller = useNavigation((s) => s.aller);
  const [alerte, setAlerteEtat] = useState<string | null>(null);
  /** The failure is a missing text model: the way to Models goes with it. */
  const [sansModele, setSansModele] = useState(false);
  const setAlerte = (message: string | null, modeleAbsent = false) => {
    setAlerteEtat(message);
    setSansModele(modeleAbsent);
  };
  const [retraite, setRetraite] = useState<{
    mode: string;
    texte: string;
  } | null>(null);
  const [remplace, setRemplace] = useState(false);
  const zoneTexte = useRef<HTMLDivElement>(null);
  const [entendu, setEntendu] = useState<string | null>(null);
  const lireSelection = () => {
    const choisi = selectionDans(zoneTexte.current);
    if (choisi) setEntendu(choisi);
  };

  useEffect(() => {
    let vivant = true;
    void appeler(commands.listModes()).then((r) => {
      if (!vivant) return;
      // Listed only to offer "Process again": a failure is said, not hidden.
      if (r.ok) setModes(r.data.modes.filter((m) => m.processing !== "raw"));
      else setAlerte(r.message);
    });
    return () => {
      vivant = false;
    };
  }, []);

  const copier = async (brut: boolean) => {
    const r = await appeler(commands.copyDictation(entree.id, brut));
    if (!r.ok) setAlerte(r.message);
  };

  const copierTexte = async (texte: string) => {
    try {
      await navigator.clipboard.writeText(texte);
    } catch (e) {
      console.error("clipboard write failed:", e);
      setAlerte(phraseLocale("pressePapiers"));
    }
  };

  const retraiter = async (mode: Mode) => {
    setEnCours(true);
    setAlerte(null);
    setRemplace(false);
    const r = await appeler(commands.reprocessDictation(entree.id, mode.id));
    setEnCours(false);
    if (r.ok) setRetraite({ mode: nomMode(mode.name), texte: r.data });
    else {
      setRetraite(null);
      setAlerte(r.message, r.code === "no_text_model");
    }
  };

  const remplacer = async (texte: string) => {
    const r = await appeler(commands.setDictationText(entree.id, texte));
    if (r.ok) {
      setRemplace(true);
      surRemplace(r.data);
    } else setAlerte(r.message);
  };

  const date = new Date(entree.timestamp * 1000);
  const quand = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "full",
    timeStyle: "short",
  }).format(date);
  const m = mesures(entree.text, entree.audio_ms);
  const parties = [
    t("detail.mots", { count: m.mots }),
    t("detail.caracteres", { count: m.caracteres }),
    ...(m.secondes !== null && m.debit !== null
      ? [
          t("detail.audio", { duree: duree(m.secondes, i18n.language) }),
          t("detail.debit", { count: m.debit }),
        ]
      : []),
  ];

  return (
    <Feuille large idTitre={idTitre} onFermer={surFermer}>
      <div className="flex flex-col gap-large p-page max-ample:p-large">
        <div className="flex items-center gap-moyen">
          <span className="grid size-[42px] shrink-0 place-items-center rounded-controle bg-nav-active text-accent">
            <Icone symbole="waveform" cote={21} />
          </span>
          <div className="flex min-w-0 flex-col">
            <h2 id={idTitre} className="text-titre-section text-encre-titre">
              {entree.app_name
                ? t("detail.titreApp", { app: entree.app_name })
                : t("detail.titre")}
            </h2>
            <p className="text-corps text-encre-second">
              {quand}
              {entree.mode_name &&
                ` · ${t("detail.mode", { mode: nomMode(entree.mode_name) })}`}
            </p>
          </div>
        </div>

        <div className="carte-trame grain-trame rounded-carte border border-arete-filet p-large">
          <div
            ref={zoneTexte}
            onMouseUp={lireSelection}
            onKeyUp={lireSelection}
            className="max-h-65 overflow-y-auto select-text whitespace-pre-wrap wrap-anywhere text-extrait text-encre-titre"
          >
            {entree.text}
          </div>
        </div>

        {entendu !== null ? (
          <Capture
            key={entendu}
            entendu={entendu}
            texte={entree.text}
            corriger={async (texte) => {
              if (texte !== entree.text) await remplacer(texte);
            }}
            onFermer={() => setEntendu(null)}
          />
        ) : (
          // Selecting needs a mouse: the button opens the same form from
          // the keyboard, the misspelt word typed in.
          <div className="flex flex-wrap items-center gap-petit">
            <p className="min-w-0 flex-1 text-corps text-encre-second">
              {tv("capture.astuce")}
            </p>
            <Bouton onClick={() => setEntendu("")}>
              {tv("capture.corrigerMot")}
            </Bouton>
          </div>
        )}

        {entree.raw_text && (
          <div className="flex flex-col gap-serre">
            <p className="text-corps text-encre-second">{t("detail.brut")}</p>
            <p className="line-clamp-4 select-text whitespace-pre-wrap text-corps text-encre-second">
              {entree.raw_text}
            </p>
          </div>
        )}

        <p className="text-corps text-encre-second">{parties.join(", ")}</p>
        {entree.audio_file && (
          <p className="truncate text-corps text-encre-second">
            {t("detail.audioGarde", { fichier: entree.audio_file })}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-petit">
          {modes.length > 0 && (
            <Menu
              titre={t("detail.retraiter")}
              elements={modes.map((mode) => ({
                libelle: nomMode(mode.name),
                action: () => void retraiter(mode),
                desactive: enCours,
              }))}
            />
          )}
          {enCours && <Roue libelle={t("detail.retraitementEnCours")} />}
          {alerte && (
            <p
              role="alert"
              className="line-clamp-2 text-corps text-encre-titre"
            >
              {alerte}
            </p>
          )}
          {sansModele && (
            <Bouton onClick={() => aller("modeles", "texte")}>
              {t("detail.ouvrirModeles")}
            </Bouton>
          )}
        </div>

        {retraite && (
          <div className="flex flex-col gap-serre">
            <div className="flex items-center justify-between gap-petit">
              <p className="text-corps text-encre-second">
                {t(
                  remplace ? "detail.modeRetraiteGarde" : "detail.modeRetraite",
                  {
                    mode: retraite.mode,
                  },
                )}
              </p>
              <div className="flex gap-petit">
                <Bouton
                  disabled={remplace}
                  onClick={() => void remplacer(retraite.texte)}
                >
                  {t("detail.remplacer")}
                </Bouton>
                <Bouton onClick={() => void copierTexte(retraite.texte)}>
                  {t("detail.copierCeTexte")}
                </Bouton>
              </div>
            </div>
            <div className="max-h-40 min-h-15 overflow-y-auto select-text whitespace-pre-wrap text-corps text-encre-corps">
              {retraite.texte}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-petit border-t border-arete-filet pt-large">
          <Menu
            titre={t("actions")}
            elements={[
              ...(entree.raw_text
                ? [
                    {
                      libelle: t("detail.copierBrut"),
                      action: () => void copier(true),
                    },
                  ]
                : []),
              { libelle: t("detail.supprimer"), action: surSupprimer },
            ]}
          />
          <span className="flex-1" />
          <Bouton variante="plein" onClick={() => void copier(false)}>
            {t("detail.copier")}
          </Bouton>
          <Bouton onClick={surFermer}>{t("detail.fermer")}</Bouton>
        </div>
      </div>
    </Feuille>
  );
};

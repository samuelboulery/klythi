import { useCallback, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import {
  commands,
  type LocalTextModel,
  type TextModelStatus,
} from "@/bindings";
import { formatOctets } from "@/ecrans/modeles/format";
import { Ligne } from "@/ecrans/modeles/Ligne";
import { useTelechargements } from "@/ecrans/modeles/telechargements";
import { libelleErreur } from "@/ecrans/reglages/erreur";
import { useKlythi, useKlythiStore } from "@/ecrans/reglages/useKlythi";
import { Bandeau, BarreDouce, Bouton, Groupe, Icone, Selecteur } from "@/ui";
import { EnteteEtape } from "./Cadre";
import { ChoixModele, type useChoixModele } from "./ChoixModele";

/** The text model as the modes see it: usable (`problem` null) or not. */
export const useModeleTexte = () => {
  const [statut, setStatut] = useState<TextModelStatus | null>(null);
  const [locaux, setLocaux] = useState<LocalTextModel[]>([]);
  const recharger = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([
        commands.getTextModelStatus(),
        commands.listLocalTextModels(),
      ]);
      if (s.status === "ok") setStatut(s.data);
      else console.error("get_text_model_status refused:", s.error);
      if (l.status === "ok") setLocaux(l.data);
      else console.error("list_local_text_models refused:", l.error);
    } catch (e) {
      console.error("text model status failed:", e);
    }
  }, []);
  useEffect(() => {
    void recharger();
  }, [recharger]);
  return { statut, locaux, recharger, pret: statut?.problem === null };
};

// Only the active source reports availability. Keep a working non-Apple
// source in place and skip Apple if it already reported a problem.
const offerApple = (status: TextModelStatus) =>
  type() === "macos" &&
  (status.source === "apple"
    ? status.problem === null
    : status.problem !== null);

/** Preview a choice without touching the model already in use. */
const ModeleTexteFacultatif = ({
  id,
  autoFocus,
  textModel,
}: {
  id: string;
  autoFocus: boolean;
  textModel: ReturnType<typeof useModeleTexte>;
}) => {
  const { t, i18n } = useTranslation("accueil");
  const { t: models } = useTranslation("modeles");
  const { reglages, modifier } = useKlythi();
  const { statut, locaux, recharger, pret } = textModel;
  const recharge = useCallback(() => void recharger(), [recharger]);
  const { etats, demarre, oublie } = useTelechargements("text", recharge);
  const [erreur, setErreur] = useState<string | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const revealError = useCallback((element: HTMLDivElement | null) => {
    element?.scrollIntoView({ block: "nearest" });
  }, []);

  if (!statut || !reglages) return null;

  const appleProblem = statut.source === "apple" ? statut.problem : null;
  const config = reglages.text_model;
  const local = locaux.find((m) => m.id === config.local_model);
  const options = locaux.map((m) => ({
    valeur: m.id,
    libelle: `${m.label} · ${formatOctets(m.size_bytes, i18n.language)}`,
  }));
  if (offerApple(statut))
    options.unshift({ valeur: "apple", libelle: t("modele.texteApple") });

  // Preserve a working Ollama or a custom GGUF when revisiting this step.
  const active =
    statut.source === "apple"
      ? "apple"
      : statut.source === "local" && local
        ? local.id
        : "current";
  if (pret && active === "current")
    options.unshift({ valeur: active, libelle: statut.model });
  const appleError =
    appleProblem === "apple_needs_newer_macos"
      ? t("modele.texteAppleIndisponible")
      : appleProblem && models(`texte.problemes.${appleProblem}`);
  if (!options.length)
    return appleError ? <Bandeau message={appleError} /> : null;
  const value =
    selection && options.some((o) => o.valeur === selection)
      ? selection
      : pret
        ? active
        : (local?.id ?? options[0].valeur);
  const modele = locaux.find((m) => m.id === value);
  const etat = etats[value];
  const enCours =
    modele?.downloading ||
    etat?.state === "downloading" ||
    etat?.state === "verifying";
  const toDownload = modele && !modele.installed;
  const ready = pret && active === value && !toDownload && !enCours;
  const problem =
    active === value && !enCours && statut.problem !== "not_downloaded"
      ? statut.problem
      : null;
  const message =
    erreur ??
    (etat?.state === "failed" && modele
      ? models("texte.local.echec", { nom: modele.label })
      : appleError || (problem && models(`texte.problemes.${problem}`)));
  const downloadLabel = toDownload
    ? t("modele.texteTelecharger", {
        nom: modele.label,
        taille: formatOctets(modele.size_bytes, i18n.language),
      })
    : undefined;

  const choisir = async () => {
    if (!modele && value !== "apple") return;
    setErreur(null);
    setSaving(true);
    try {
      // The first download becomes the default. A replacement is
      // activated only by Use, once the new file is actually installed.
      if (!pret || !toDownload) {
        await modifier((s) => {
          if (modele) {
            s.text_model.source = "local";
            s.text_model.local_model = modele.id;
          } else {
            s.text_model.source = "apple";
          }
        });
        const { erreur: error } = useKlythiStore.getState();
        if (error) {
          setErreur(libelleErreur(models, error));
          return;
        }
      }
      if (!toDownload) return;
      demarre(modele.id);
      const result = await commands.downloadTextModel(modele.id);
      if (result.status === "error") {
        oublie(modele.id);
        setErreur(libelleErreur(models, result.error));
      }
    } catch (e) {
      if (modele) oublie(modele.id);
      setErreur(libelleErreur(models, e));
    } finally {
      await recharger();
      setSaving(false);
    }
  };

  return (
    <Groupe titre={t("modele.texteTitre")}>
      <Ligne
        nom={t("modele.texteNom")}
        detail={
          value === "apple" && !ready
            ? t("modele.texteAppleAide")
            : t("modele.texteAide")
        }
        bas={
          <div className="flex flex-col gap-moyen">
            <div className="flex flex-wrap items-center justify-between gap-x-large gap-y-petit">
              <Selecteur
                id={id}
                autoFocus={autoFocus}
                aria-label={t("modele.texteNom")}
                largeur={260}
                options={options}
                valeur={value}
                disabled={saving}
                onChange={(id) => {
                  setErreur(null);
                  setSelection(id);
                }}
              />
              <span
                role="status"
                className="inline-flex items-center gap-demi text-corps text-succes empty:sr-only"
              >
                {ready && (
                  <>
                    <Icone symbole="checkmark" cote={16} />
                    {t("modele.textePret")}
                  </>
                )}
              </span>
              {enCours && modele && (
                <div className="min-w-0 flex-1 basis-60">
                  <BarreDouce
                    libelle={t("modele.texteTelechargement", {
                      nom: modele.label,
                    })}
                    valeur={
                      etat?.state === "downloading" && etat.total_bytes > 0
                        ? etat.downloaded_bytes / etat.total_bytes
                        : undefined
                    }
                  />
                </div>
              )}
              {!ready && !enCours && (
                <Bouton
                  disabled={saving}
                  onClick={() => void choisir()}
                  aria-label={downloadLabel}
                >
                  {toDownload
                    ? models("texte.local.telecharger")
                    : t("modele.texteChoisir")}
                </Bouton>
              )}
            </div>
            {message && (
              <div ref={selection ? revealError : undefined}>
                <Bandeau
                  message={message}
                  detail={etat?.state === "failed" ? etat.message : undefined}
                />
              </div>
            )}
          </div>
        }
      />
    </Groupe>
  );
};

/**
 * The transcription model, required, chosen by use with the measurements
 * that tell them apart, and the text model, optional.
 */
export const EtapeModele = ({
  choix,
  focusTextModel = false,
}: {
  choix: ReturnType<typeof useChoixModele>;
  focusTextModel?: boolean;
}) => {
  const { t } = useTranslation("accueil");
  const textModel = useModeleTexte();
  const id = useId();
  const settingsReady = useKlythiStore((state) => state.reglages !== null);
  const canChooseText =
    settingsReady &&
    textModel.statut &&
    (textModel.pret ||
      textModel.locaux.length > 0 ||
      offerApple(textModel.statut));
  return (
    <>
      <EnteteEtape titre={t("modele.titre")} texte={t("modele.texte")} />
      <ChoixModele
        choisi={choix.id}
        onChoisir={choix.setSelection}
        textModelId={canChooseText ? id : undefined}
      />
      <ModeleTexteFacultatif
        id={id}
        autoFocus={focusTextModel}
        textModel={textModel}
      />
    </>
  );
};

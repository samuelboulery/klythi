import { useCallback, useEffect, useState } from "react";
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
import { useKlythi } from "@/ecrans/reglages/useKlythi";
import { Bandeau, BarreDouce, Bouton, Groupe } from "@/ui";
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

/**
 * The optional text model of the modes, in one row: ready, Apple
 * Intelligence where the Mac has it, or the first local one to download.
 * The full choice stays in Models.
 */
const ModeleTexteFacultatif = () => {
  const { t, i18n } = useTranslation("accueil");
  const { reglages, modifier } = useKlythi();
  const { statut, locaux, recharger, pret } = useModeleTexte();
  const recharge = useCallback(() => void recharger(), [recharger]);
  const { etats, demarre, oublie } = useTelechargements("text", recharge);
  const [erreur, setErreur] = useState<string | null>(null);

  if (!statut || !reglages) return null;

  let ligne;
  if (pret) {
    ligne = (
      <Ligne
        nom={t("modele.texteNom")}
        detail={t("modele.textePret", { nom: statut.model })}
      />
    );
  } else if (
    type() === "macos" &&
    reglages.text_model.source !== "apple" &&
    statut.source !== "apple"
  ) {
    // Apple Intelligence offered first on the Mac, as Models does.
    ligne = (
      <Ligne nom={t("modele.texteApple")} detail={t("modele.texteAppleAide")}>
        <Bouton
          onClick={() =>
            void modifier((s) => {
              s.text_model.source = "apple";
            }).then(recharger)
          }
        >
          {t("modele.texteChoisir")}
        </Bouton>
      </Ligne>
    );
  } else {
    const modele =
      locaux.find((m) => m.id === reglages.text_model.local_model) ?? locaux[0];
    if (!modele) return null;
    const etat = etats[modele.id];
    const enCours =
      modele.downloading ||
      etat?.state === "downloading" ||
      etat?.state === "verifying";
    const taille = formatOctets(modele.size_bytes, i18n.language);
    const choisir = () =>
      modifier((s) => {
        s.text_model.source = "local";
        s.text_model.local_model = modele.id;
      });
    ligne = (
      <Ligne
        nom={`${t("modele.texteNom")} ${modele.label}`}
        detail={t("modele.texteAide")}
        bas={
          enCours && (
            <BarreDouce
              libelle={t("modele.texteTelechargement", { nom: modele.label })}
              valeur={
                etat?.state === "downloading" && etat.total_bytes > 0
                  ? etat.downloaded_bytes / etat.total_bytes
                  : undefined
              }
            />
          )
        }
      >
        {!enCours &&
          (modele.installed ? (
            <Bouton onClick={() => void choisir().then(recharger)}>
              {t("modele.texteChoisir")}
            </Bouton>
          ) : (
            <Bouton
              onClick={async () => {
                setErreur(null);
                await choisir();
                demarre(modele.id);
                try {
                  const r = await commands.downloadTextModel(modele.id);
                  if (r.status === "error") {
                    oublie(modele.id);
                    setErreur(r.error.message);
                  }
                } catch (e) {
                  oublie(modele.id);
                  setErreur(String(e));
                }
              }}
            >
              {t("modele.texteTelecharger", { taille })}
            </Bouton>
          ))}
      </Ligne>
    );
  }

  return (
    <>
      {erreur && <Bandeau message={erreur} />}
      <Groupe titre={t("modele.texteTitre")}>{ligne}</Groupe>
    </>
  );
};

/**
 * The transcription model, required, chosen by use with the measurements
 * that tell them apart, and the text model, optional.
 */
export const EtapeModele = ({
  choix,
}: {
  choix: ReturnType<typeof useChoixModele>;
}) => {
  const { t } = useTranslation("accueil");
  return (
    <>
      <EnteteEtape
        legende={t("modele.legende")}
        titre={t("modele.titre")}
        texte={t("modele.texte")}
      />
      <ChoixModele choisi={choix.id} onChoisir={choix.setSelection} />
      <ModeleTexteFacultatif />
    </>
  );
};

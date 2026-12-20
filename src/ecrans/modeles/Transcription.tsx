import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ModelInfo } from "@/bindings";
import { useSettings } from "@/hooks/useSettings";
import { downloadStateOf } from "@/lib/models/downloadState";
import { useModelStore } from "@/stores/modelStore";
import {
  Bandeau,
  BarreDouce,
  Bouton,
  Groupe,
  Roue,
  useConfirmation,
} from "@/ui";
import { formatOctets } from "./format";
import { Ligne } from "./Ligne";
import { attente, erreurDans, motsSur, secondes, SYSTEME } from "./profils";
import type { TFunction } from "i18next";

const VISIBLES = 4;

export { SYSTEME };

/**
 * A model is recommended only when it understands the language of Réglages
 * (the interface's when that one is "auto"): "fr" matches "fr" and "fr-FR".
 */
export const recommande = (info: ModelInfo, langue: string) =>
  info.is_recommended &&
  info.supported_languages.some(
    (l) => l.split("-")[0].toLowerCase() === langue.split("-")[0].toLowerCase(),
  );

/** Languages, speed and accuracy in words, to choose between models (audit
 * U18): the catalog's measurements in the spoken language where it has them
 * (as the getting-started says them), else the 0 to 1 scores. */
export const apercuModele = (
  info: ModelInfo,
  langue: string,
  t: TFunction<"modeles">,
) => {
  const base = (l: string) => l.split("-")[0].toLowerCase();
  const noms = new Intl.DisplayNames([langue], { type: "language" });
  const langues = [...new Set(info.supported_languages.map(base))];
  const la = base(langue);
  const parle =
    langues.length === 0
      ? null
      : langues.length <= 2
        ? langues.map((l) => noms.of(l) ?? l).join(", ")
        : langues.includes(la)
          ? t("transcription.languesDont", {
              count: langues.length,
              langue: noms.of(la) ?? la,
            })
          : t("transcription.langues", { count: langues.length });
  const cpu = attente(info);
  const erreur = erreurDans(info, langue);
  const vitesse =
    cpu !== null
      ? t("transcription.pretEn", { duree: secondes(cpu, langue) })
      : info.speed_score >= 0.75
        ? t("transcription.tresRapide")
        : info.speed_score >= 0.5
          ? t("transcription.rapide")
          : t("transcription.lent");
  const precision =
    erreur !== null
      ? t("transcription.motsSur", { n: motsSur(erreur) })
      : info.accuracy_score >= 0.8
        ? t("transcription.tresPrecis")
        : info.accuracy_score >= 0.6
          ? t("transcription.precis")
          : t("transcription.moinsPrecis");
  const phrase = [parle, vitesse, precision].filter(Boolean).join(" · ");
  return phrase.charAt(0).toLocaleUpperCase(langue) + phrase.slice(1);
};

export const Modele = ({
  info,
  courant,
  conseille,
}: {
  info: ModelInfo;
  courant: boolean;
  conseille: boolean;
}) => {
  const { t, i18n } = useTranslation("modeles");
  const { demander, dialogue } = useConfirmation();
  const models = useModelStore((s) => s.models);
  const downloadingModels = useModelStore((s) => s.downloadingModels);
  const verifyingModels = useModelStore((s) => s.verifyingModels);
  const downloadProgress = useModelStore((s) => s.downloadProgress);
  const etat = downloadStateOf(
    { models, downloadingModels, verifyingModels, downloadProgress },
    info.id,
  );
  const store = useModelStore.getState;
  const taille = formatOctets(info.size_mb * 1_000_000, i18n.language);
  const systeme = info.id === SYSTEME;
  const detail = [
    courant ? t("transcription.utilise") : null,
    conseille ? t("transcription.recommande") : null,
    systeme ? t("transcription.apple.detail") : taille,
  ]
    .filter(Boolean)
    .join(" · ");

  let actions;
  let bas;
  if (etat.state === "downloading") {
    actions = (
      <Bouton onClick={() => void store().cancelDownload(info.id)}>
        {t("transcription.annuler")}
      </Bouton>
    );
    bas = (
      <BarreDouce
        libelle={t("transcription.telechargement", { nom: info.name })}
        valeur={etat.total > 0 ? etat.progress : undefined}
        detail={
          etat.total > 0
            ? `${formatOctets(etat.downloaded, i18n.language)} / ${formatOctets(etat.total, i18n.language)}`
            : undefined
        }
      />
    );
  } else if (systeme) {
    actions = !courant && (
      <Bouton onClick={() => void store().selectModel(info.id)}>
        {t("transcription.choisir")}
      </Bouton>
    );
  } else if (etat.state === "checking") {
    actions = <Roue libelle={t("transcription.verification")} />;
  } else if (etat.state === "ready") {
    actions = (
      <>
        {!courant && (
          <Bouton onClick={() => void store().selectModel(info.id)}>
            {t("transcription.choisir")}
          </Bouton>
        )}
        {/* The model in use can't go: the row says why instead of a
            greyed-out button whose tooltip never shows (audit U18). */}
        {!courant && (
          <Bouton
            onClick={() =>
              demander({
                titre: t("confirmer.titre", { nom: info.name }),
                texte: t("confirmer.texte"),
                libelle: t("transcription.supprimer"),
                annuler: t("confirmer.annuler"),
                action: () => void store().deleteModel(info.id),
              })
            }
          >
            {t("transcription.supprimer")}
          </Bouton>
        )}
      </>
    );
  } else {
    actions = (
      <Bouton
        aria-label={t("transcription.telechargerNom", { nom: info.name })}
        onClick={() => void store().downloadModel(info.id)}
      >
        {t("transcription.telecharger")}
      </Bouton>
    );
  }
  return (
    <>
      {dialogue}
      <Ligne
        nom={systeme ? t("transcription.apple.nom") : info.name}
        detail={detail}
        apercu={
          systeme
            ? undefined
            : courant && etat.state === "ready"
              ? `${apercuModele(info, i18n.language, t)}. ${t("transcription.supprimerUtilise")}`
              : apercuModele(info, i18n.language, t)
        }
        bas={bas}
      >
        {actions}
      </Ligne>
    </>
  );
};

/** The speech-to-text models of Handy: download, choose, delete. */
export const Transcription = () => {
  const { t, i18n } = useTranslation("modeles");
  const { settings } = useSettings();
  const choisie = settings?.selected_language;
  const langue = !choisie || choisie === "auto" ? i18n.language : choisie;
  const models = useModelStore((s) => s.models);
  const courant = useModelStore((s) => s.currentModel);
  const erreur = useModelStore((s) => s.error);
  const [tous, setTous] = useState(false);

  const surDisque = models.filter((m) => m.is_downloaded || m.is_downloading);
  const autres = models
    .filter((m) => !m.is_downloaded && !m.is_downloading)
    .sort(
      (a, b) => Number(recommande(b, langue)) - Number(recommande(a, langue)),
    );
  const montres = tous ? autres : autres.slice(0, VISIBLES);

  return (
    <div className="flex flex-col gap-large">
      {erreur && <Bandeau message={erreur} />}
      <Groupe titre={t("transcription.titre")} intro={t("transcription.note")}>
        {surDisque.length === 0 && (
          <p className="px-large py-moyen text-corps text-encre-second">
            {t("transcription.aucun")}
          </p>
        )}
        {surDisque.map((m) => (
          <Modele
            key={m.id}
            info={m}
            courant={m.id === courant}
            conseille={recommande(m, langue)}
          />
        ))}
      </Groupe>
      {autres.length > 0 && (
        <Groupe titre={t("transcription.disponibles")}>
          {montres.map((m) => (
            <Modele
              key={m.id}
              info={m}
              courant={false}
              conseille={recommande(m, langue)}
            />
          ))}
          {autres.length > VISIBLES && (
            <div className="px-large py-moyen">
              <Bouton variante="fantome" onClick={() => setTous((v) => !v)}>
                {tous
                  ? t("transcription.moins")
                  : t("transcription.plus", {
                      count: autres.length - VISIBLES,
                    })}
              </Bouton>
            </div>
          )}
        </Groupe>
      )}
    </div>
  );
};

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, events, type ModelInfo } from "@/bindings";
import { useSettings } from "@/hooks/useSettings";
import { downloadStateOf } from "@/lib/models/downloadState";
import { useModelStore } from "@/stores/modelStore";
import {
  Bandeau,
  BarreDouce,
  Bouton,
  DetailTechnique,
  Groupe,
  Roue,
  useConfirmation,
} from "@/ui";
import { formatOctets } from "./format";
import { Ligne } from "./Ligne";
import {
  attente,
  erreurDans,
  motsSur,
  parle,
  profils,
  secondes,
  SYSTEME,
  type Profil,
} from "./profils";
import type { TFunction } from "i18next";

const VISIBLES = 4;

/**
 * Why the transcription engine failed to load its model, or null: Dictations
 * sends here when it did, so this screen says it too (audit ET4).
 */
const useEchecMoteur = () => {
  const [echec, setEchec] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    commands
      .getEngineState()
      .then((r) => {
        if (vivant && r.status === "ok")
          setEchec(
            r.data.status.state === "failed" ? r.data.status.message : null,
          );
      })
      .catch((e) => console.error("get_engine_state failed:", e));
    const ecoute = events.engineState.listen(({ payload }) =>
      setEchec(
        payload.status.state === "failed" ? payload.status.message : null,
      ),
    );
    return () => {
      vivant = false;
      void ecoute.then((retirer) => retirer()).catch(() => undefined);
    };
  }, []);
  return echec;
};

export { SYSTEME };

/** Languages, speed and accuracy in words, to choose between models (audit
 * U18): the catalog's measurements in the spoken language `parlee` where it
 * has them (as the getting-started says them), else the 0 to 1 scores;
 * names and numbers in the interface's `langue`. */
export const apercuModele = (
  info: ModelInfo,
  langue: string,
  parlee: string,
  t: TFunction<"modeles">,
) => {
  const base = (l: string) => l.split("-")[0].toLowerCase();
  const noms = new Intl.DisplayNames([langue], { type: "language" });
  const langues = [...new Set(info.supported_languages.map(base))];
  const la = base(parlee);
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
  const erreur = erreurDans(info, parlee);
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
  usage,
  parlee,
  echecMoteur = null,
}: {
  info: ModelInfo;
  courant: boolean;
  /** The spoken language the measurements are given in, as the cards'. */
  parlee: string;
  /** The engine's English reason when this model, in use, did not load. */
  echecMoteur?: string | null;
  /** Its use in the getting-started's cards, if it fills one: only the
   * "accurate and fast" one is recommended, so the word still means
   * something (FON-21, RED-09). */
  usage?: Profil;
}) => {
  const { t, i18n } = useTranslation("modeles");
  const { demander, dialogue } = useConfirmation();
  const models = useModelStore((s) => s.models);
  const downloadingModels = useModelStore((s) => s.downloadingModels);
  const verifyingModels = useModelStore((s) => s.verifyingModels);
  const downloadProgress = useModelStore((s) => s.downloadProgress);
  const failedDownloads = useModelStore((s) => s.failedDownloads);
  const etat = downloadStateOf(
    {
      models,
      downloadingModels,
      verifyingModels,
      downloadProgress,
      failedDownloads,
    },
    info.id,
  );
  const store = useModelStore.getState;
  const taille = formatOctets(info.size_mb * 1_000_000, i18n.language);
  const systeme = info.id === SYSTEME;
  const etiquettes = [
    courant ? t("transcription.utilise") : null,
    usage === "precis" ? t("transcription.recommande") : null,
  ].filter((e): e is string => e !== null);
  const detail = [
    courant && echecMoteur !== null
      ? t("transcription.echecMoteurCourt")
      : null,
    usage && usage !== "systeme" ? t(`transcription.usages.${usage}`) : null,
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
  } else if (etat.state === "failed") {
    actions = (
      <Bouton
        aria-label={t("transcription.telechargerNom", { nom: info.name })}
        onClick={() => void store().downloadModel(info.id)}
      >
        {t("transcription.reessayer")}
      </Bouton>
    );
    bas = (
      <div role="alert" className="flex flex-col gap-serre">
        <p className="text-corps text-encre-titre">
          {t("transcription.echecTelechargement", { nom: info.name })}
        </p>
        <DetailTechnique texte={failedDownloads[info.id] ?? ""} />
      </div>
    );
  } else if (etat.state === "ready") {
    if (courant && echecMoteur !== null)
      bas = (
        <div role="alert" className="flex flex-col gap-serre">
          <p className="text-corps text-encre-titre">
            {t("transcription.echecMoteur", { nom: info.name })}
          </p>
          <DetailTechnique texte={echecMoteur} />
        </div>
      );
    actions = (
      <>
        {courant && echecMoteur !== null && (
          <Bouton onClick={() => void store().selectModel(info.id)}>
            {t("transcription.reessayer")}
          </Bouton>
        )}
        {!courant && (
          <Bouton onClick={() => void store().selectModel(info.id)}>
            {t("transcription.choisir")}
          </Bouton>
        )}
        {/* The model in use can't go: the row says why instead of a
            greyed-out button whose tooltip never shows (audit U18). */}
        {!courant && (
          <Bouton
            aria-label={t("confirmer.supprimerNom", { nom: info.name })}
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
        etiquettes={etiquettes}
        detail={detail}
        apercu={
          systeme ? undefined : apercuModele(info, i18n.language, parlee, t)
        }
        bas={
          bas ??
          // Why there is no Delete, on its own line: not mixed with the
          // model's facts (U18, FON-21).
          (!systeme && courant && etat.state === "ready" && (
            <p className="text-corps text-encre-second">
              {t("transcription.supprimerUtilise")}
            </p>
          ))
        }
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
  const chargement = useModelStore((s) => s.loading);
  const echecMoteur = useEchecMoteur();
  const [tous, setTous] = useState(false);

  const usages = profils(models, langue);
  const usage = (m: ModelInfo) => usages.find((u) => u.info.id === m.id);
  const echecs = useModelStore((s) => s.failedDownloads);
  const rang = (m: ModelInfo) => {
    // A download that stopped comes first, where its Try again is seen.
    if (echecs[m.id] !== undefined) return -1;
    const i = usages.findIndex((u) => u.info.id === m.id);
    if (i >= 0) return i;
    // One that doesn't understand the spoken language is never among the few
    // offered first. An own model says no language: it may.
    return m.supported_languages.length === 0 || parle(m, langue)
      ? usages.length
      : usages.length + 1;
  };
  const surDisque = models.filter((m) => m.is_downloaded || m.is_downloading);
  const autres = models
    .filter((m) => !m.is_downloaded && !m.is_downloading)
    .sort((a, b) => rang(a) - rang(b));
  const montres = tous ? autres : autres.slice(0, VISIBLES);

  return (
    <div className="flex flex-col gap-large">
      {erreur && <Bandeau message={erreur} />}
      <Groupe titre={t("transcription.titre")} intro={t("transcription.note")}>
        {/* Not "no model" while the list is still being read (audit ET11). */}
        {chargement && models.length === 0 ? (
          <div className="flex items-center gap-petit px-large py-moyen text-corps text-encre-second">
            <Roue libelle={t("transcription.chargement")} />
            {t("transcription.chargement")}
          </div>
        ) : (
          surDisque.length === 0 && (
            <p className="px-large py-moyen text-corps text-encre-second">
              {t("transcription.aucun")}
            </p>
          )
        )}
        {surDisque.map((m) => (
          <Modele
            key={m.id}
            info={m}
            courant={m.id === courant}
            usage={usage(m)?.profil}
            parlee={langue}
            echecMoteur={m.id === courant ? echecMoteur : null}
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
              usage={usage(m)?.profil}
              parlee={langue}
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

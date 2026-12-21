import { useEffect, useId, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useTranslation } from "react-i18next";
import { formatOctets } from "@/ecrans/modeles/format";
import {
  attente,
  attenteCarte,
  erreurDans,
  motsSur,
  profils,
  secondes,
  SYSTEME,
  type ModeleProfil,
} from "@/ecrans/modeles/profils";
import { useSettings } from "@/hooks/useSettings";
import { downloadStateOf } from "@/lib/models/downloadState";
import { useModelStore } from "@/stores/modelStore";
import { Bandeau, BarreDouce, Icone, cx } from "@/ui";

/** Above this wait, the graphics card's time is told too. */
const ATTENTE_LONGUE_S = 5;

/** The language the models are judged in: the spoken one, else the UI's. */
export const useLangueParlee = () => {
  const { i18n } = useTranslation();
  const { settings } = useSettings();
  const choisie = settings?.selected_language;
  return !choisie || choisie === "auto" ? i18n.language : choisie;
};

/** A fact that names itself ("1 mot sur 21 à reprendre"): no caption to
 * repeat in every card (HIE-07, HIE-08). */
const Fait = ({ valeur }: { valeur: string }) => (
  <span className="min-w-0 text-corps text-encre-corps">{valeur}</span>
);

/** One use, its model and three facts: errors, wait, download. */
const CarteProfil = ({
  p,
  langue,
  nom,
  choisi,
  onChoisir,
}: {
  p: ModeleProfil;
  langue: string;
  nom: string;
  choisi: boolean;
  onChoisir: () => void;
}) => {
  const { t, i18n } = useTranslation("accueil");
  const models = useModelStore((s) => s.models);
  const downloadingModels = useModelStore((s) => s.downloadingModels);
  const verifyingModels = useModelStore((s) => s.verifyingModels);
  const downloadProgress = useModelStore((s) => s.downloadProgress);
  const { info, profil } = p;
  const etat = downloadStateOf(
    { models, downloadingModels, verifyingModels, downloadProgress },
    info.id,
  );
  const systeme = info.id === SYSTEME;
  const langueNom =
    new Intl.DisplayNames([i18n.language], { type: "language" }).of(
      langue.split("-")[0],
    ) ?? langue;

  const erreur = erreurDans(info, langue);
  const cpu = attente(info);
  const carte = attenteCarte(info);
  const vitesse =
    cpu === null
      ? t("modele.faits.vitesseNonMesuree")
      : cpu > ATTENTE_LONGUE_S && carte !== null
        ? t("modele.faits.pretCarte", {
            duree: secondes(cpu, i18n.language),
            carte: secondes(carte, i18n.language),
          })
        : t("modele.faits.pret", { duree: secondes(cpu, i18n.language) });

  return (
    <label
      className={cx(
        "mouvement-doux flex cursor-pointer items-start gap-moyen rounded-carte border p-large transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-obsidienne",
        choisi
          ? "border-surface-contour bg-surface-choisie"
          : "border-arete-controle bg-surface-effleuree hover:border-arete-survol",
      )}
    >
      <input
        type="radio"
        name={nom}
        checked={choisi}
        onChange={onChoisir}
        className="mt-fin accent-accent-plein"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-moyen">
        <span className="flex flex-col gap-fin">
          <span className="flex flex-wrap items-baseline gap-x-petit">
            <span className="text-nom text-encre-titre">
              {t(`modele.profils.${profil}.nom`)}
            </span>
            {profil === "precis" && (
              // A label, not a link: neutral, the accent is for what acts (COU-12).
              <span className="rounded-full bg-surface-selection px-demi py-fin text-corps text-encre-titre">
                {t("modele.conseille")}
              </span>
            )}
            {!systeme && (
              <span className="text-corps text-encre-second">{info.name}</span>
            )}
          </span>
          <span className="text-corps text-encre-second">
            {t(`modele.profils.${profil}.pour`, {
              langue: langueNom,
              count: info.supported_languages.length,
            })}
          </span>
        </span>
        <span className="grid grid-cols-3 gap-moyen">
          <Fait
            valeur={
              erreur === null
                ? t("modele.faits.erreursNonMesurees")
                : t("modele.faits.motsSur", { n: motsSur(erreur) })
            }
          />
          <Fait valeur={vitesse} />
          <Fait
            valeur={
              systeme
                ? t("modele.faits.rien")
                : info.is_downloaded
                  ? t("modele.faits.deja")
                  : t("modele.faits.taille", {
                      taille: formatOctets(
                        info.size_mb * 1_000_000,
                        i18n.language,
                      ),
                    })
            }
          />
        </span>
        {etat.state === "downloading" && (
          <BarreDouce
            libelle={t("modele.telechargement", { nom: info.name })}
            valeur={etat.total > 0 ? etat.progress : undefined}
          />
        )}
        {etat.state === "checking" && (
          <BarreDouce libelle={t("modele.verification")} />
        )}
      </span>
    </label>
  );
};

/** What helps to choose, folded: size, meetings, errors, changing later. */
const CommentChoisir = ({
  liste,
  langue,
}: {
  liste: ModeleProfil[];
  langue: string;
}) => {
  const { t, i18n } = useTranslation("accueil");
  const [ouvert, setOuvert] = useState(false);
  const id = useId();
  const langueNom =
    new Intl.DisplayNames([i18n.language], { type: "language" }).of(
      langue.split("-")[0],
    ) ?? langue;
  const reunions = new Intl.ListFormat(i18n.language, {
    type: "conjunction",
  }).format(
    liste.flatMap(({ info }) => {
      const s = attente(info, 3600);
      return s === null || info.id === SYSTEME
        ? []
        : [
            t("modele.aide.reunionModele", {
              minutes: Math.max(1, Math.round(s / 60)),
              nom: info.name,
            }),
          ];
    }),
  );
  const points = [
    ["lourdTitre", "lourd"],
    ["reunionsTitre", "reunions"],
    ["erreursTitre", "erreurs"],
    ["changerTitre", "changer"],
  ] as const;

  return (
    <div className="flex flex-col gap-petit">
      <button
        type="button"
        aria-expanded={ouvert}
        aria-controls={id}
        onClick={() => setOuvert(!ouvert)}
        className="focus-contour flex cursor-pointer items-center gap-demi self-start rounded-controle text-corps text-accent-obsidienne"
      >
        <span
          className={cx(
            "mouvement-doux transition-transform",
            ouvert && "rotate-90",
          )}
        >
          <Icone symbole="chevron.right" cote={12} />
        </span>
        {t("modele.aide.titre")}
      </button>
      {ouvert && (
        <div
          id={id}
          className="surface-taillee grid grid-cols-2 gap-x-page gap-y-moyen rounded-carte px-large py-moyen text-corps text-encre-second"
        >
          {points.map(([titre, texte]) => (
            <p key={texte}>
              <span className="text-encre-titre">
                {t(`modele.aide.${titre}`)}
              </span>{" "}
              {t(`modele.aide.${texte}`, { liste: reunions })}
            </p>
          ))}
          <p className="col-span-2 text-legende text-encre-second">
            {t("modele.aide.source", { langue: langueNom })}
          </p>
        </div>
      )}
    </div>
  );
};

/**
 * The card picked, and what Continue does with it: a card only selects, the
 * download starts on Continue ("Télécharger et continuer"), as in Models
 * where downloading is its own gesture (UX-PE12). Starts on the model in use,
 * or the one already downloading.
 */
export const useChoixModele = () => {
  const models = useModelStore((s) => s.models);
  const courant = useModelStore((s) => s.currentModel);
  const telechargements = useModelStore((s) => s.downloadingModels);
  const [selection, setSelection] = useState<string | null>(null);
  const enCours = Object.keys(telechargements)[0] ?? null;
  const id = selection ?? enCours ?? (courant || null);
  const modele = models.find((m) => m.id === id) ?? null;
  const aTelecharger =
    modele !== null && !modele.is_downloaded && !telechargements[modele.id];

  // The card confirmed: chosen when its download ends, even with another
  // model already chosen (Rust only picks one when none is).
  const voulu = useRef<string | null>(null);
  useEffect(() => {
    let retirer: (() => void) | undefined;
    let fini = false;
    listen<string>("model-download-complete", (e) => {
      if (e.payload !== voulu.current) return;
      voulu.current = null;
      void useModelStore.getState().selectModel(e.payload);
    })
      .then((r) => (fini ? r() : (retirer = r)))
      .catch((err: unknown) =>
        console.error("model-download-complete listener failed:", err),
      );
    return () => {
      fini = true;
      retirer?.();
    };
  }, []);

  /** Starts what the card asks for: the download goes on in the background. */
  const valider = async () => {
    if (!modele) return;
    voulu.current = modele.id;
    const store = useModelStore.getState();
    for (const autre of Object.keys(store.downloadingModels)) {
      if (autre !== modele.id) await store.cancelDownload(autre);
    }
    if (modele.is_downloaded) {
      if (modele.id !== store.currentModel) await store.selectModel(modele.id);
    } else if (!store.downloadingModels[modele.id]) {
      void store.downloadModel(modele.id);
    }
  };

  return { id, setSelection, choisi: modele !== null, aTelecharger, valider };
};

/**
 * The transcription model, chosen by use: the cards of `profils`. A click
 * only selects (`useChoixModele`). Shared by the getting-started and the
 * relaunch step.
 */
export const ChoixModele = ({
  choisi,
  onChoisir,
}: {
  /** The model id of the card picked. */
  choisi: string | null;
  onChoisir: (id: string) => void;
}) => {
  const { t } = useTranslation("accueil");
  const langue = useLangueParlee();
  const nom = useId();
  const models = useModelStore((s) => s.models);
  const courant = useModelStore((s) => s.currentModel);
  const erreur = useModelStore((s) => s.error);
  const liste = profils(models, langue);
  const actuel = models.find((m) => m.id === courant);

  return (
    <>
      {erreur && <Bandeau message={erreur} />}
      <div className="flex flex-col gap-moyen">
        <div
          role="radiogroup"
          aria-label={t("modele.legende")}
          className="flex flex-col gap-moyen"
        >
          {liste.map((p) => (
            <CarteProfil
              key={p.info.id}
              p={p}
              langue={langue}
              nom={nom}
              choisi={choisi === p.info.id}
              onChoisir={() => onChoisir(p.info.id)}
            />
          ))}
        </div>
        {actuel && !liste.some((p) => p.info.id === actuel.id) && (
          <p className="text-corps text-encre-second">
            {t("modele.actuel", { nom: actuel.name })}
          </p>
        )}
        <CommentChoisir liste={liste} langue={langue} />
      </div>
    </>
  );
};

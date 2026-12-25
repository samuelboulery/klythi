import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import { useTranslation } from "react-i18next";
import { formatOctets, speechBytes } from "@/ecrans/modeles/format";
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
import {
  Bandeau,
  BarreDouce,
  Choix,
  Etiquette,
  Icone,
  cx,
  type Symbole,
} from "@/ui";

/** The length the meeting times are told for. */
const REUNION_S = 3600;

/** The language the models are judged in: the spoken one, else the UI's. */
export const useLangueParlee = () => {
  const { i18n } = useTranslation();
  const { settings } = useSettings();
  const choisie = settings?.selected_language;
  return !choisie || choisie === "auto" ? i18n.language : choisie;
};

const Fait = ({ icone, valeur }: { icone: Symbole; valeur: string }) => (
  <span className="inline-flex min-w-0 items-center gap-demi">
    <Icone symbole={icone} cote={14} />
    {valeur}
  </span>
);

/** One use, its model and three facts: errors, wait, download. */
const CarteProfil = ({ p, langue }: { p: ModeleProfil; langue: string }) => {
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
  const vitesse =
    cpu === null
      ? t("modele.faits.vitesseNonMesuree")
      : t("modele.faits.pret", { duree: secondes(cpu, i18n.language) });

  return (
    <span className="@container flex min-w-0 flex-col gap-petit">
      <span className="flex flex-col gap-fin">
        <span className="flex flex-wrap items-baseline gap-x-petit gap-y-fin">
          <span className="text-nom font-semibold text-encre-titre">
            {t(`modele.profils.${profil}.nom`)}
          </span>
          {profil === "precis" && (
            <Etiquette>{t("modele.conseille")}</Etiquette>
          )}
          <span className="ml-auto text-meta text-encre-second">
            {systeme ? t("modele.faits.rien") : info.name}
          </span>
        </span>
        <span className="text-corps text-encre-corps">
          {t(`modele.profils.${profil}.pour`, {
            langue: langueNom,
            count: info.supported_languages.length,
          })}
        </span>
      </span>
      {!systeme && (
        <span className="flex flex-wrap gap-x-large gap-y-serre text-meta text-encre-second @lg:grid @lg:grid-cols-[1.1fr_1fr_1fr]">
          <Fait
            icone="pencil"
            valeur={
              erreur === null
                ? t("modele.faits.erreursNonMesurees")
                : t("modele.faits.motsSur", { n: motsSur(erreur) })
            }
          />
          <Fait icone="waveform" valeur={vitesse} />
          <Fait
            icone={info.is_downloaded ? "checkmark" : "square.and.arrow.down"}
            valeur={
              info.is_downloaded
                ? t("modele.faits.deja")
                : t("modele.faits.taille", {
                    taille: formatOctets(
                      speechBytes(info.size_mb),
                      i18n.language,
                    ),
                  })
            }
          />
        </span>
      )}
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
  );
};

/** One thing to weigh: its name on the left, what to know on the right. */
const Repere = ({
  icone,
  nom,
  children,
}: {
  icone: Symbole;
  nom: string;
  children: ReactNode;
}) => (
  <div className="grid gap-x-large gap-y-serre py-moyen @xl:grid-cols-[var(--spacing-libelle)_1fr]">
    <dt className="flex items-center gap-petit self-start font-semibold text-encre-titre">
      <span className="text-encre-second">
        <Icone symbole={icone} cote={14} />
      </span>
      {nom}
    </dt>
    <dd className="flex min-w-0 flex-col gap-petit">{children}</dd>
  </div>
);

/** One hour of meeting with each model, without and with a graphics card. */
const DureesReunion = ({ liste }: { liste: ModeleProfil[] }) => {
  const { t } = useTranslation("accueil");
  const lignes = liste.flatMap(({ info }) => {
    const cpu = attente(info, REUNION_S);
    return cpu === null || info.id === SYSTEME
      ? []
      : [{ info, cpu, carte: attenteCarte(info, REUNION_S) }];
  });
  if (lignes.length === 0) return null;
  const avecCarte = lignes.some((l) => l.carte !== null);
  const minutes = (s: number | null) =>
    s === null
      ? t("modele.aide.nonMesure")
      : t("modele.aide.minutes", { minutes: Math.max(1, Math.round(s / 60)) });
  const colonne = "py-serre pl-large text-right";

  return (
    <table className="w-full">
      <caption className="sr-only">{t("modele.aide.tableau")}</caption>
      <thead className="text-meta text-encre-second">
        <tr>
          <th scope="col" className="py-serre text-left font-normal">
            {t("modele.aide.reunion")}
          </th>
          <th scope="col" className={cx(colonne, "font-normal")}>
            {t("modele.aide.sansCarte")}
          </th>
          {avecCarte && (
            <th scope="col" className={cx(colonne, "font-normal")}>
              {t("modele.aide.avecCarte")}
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {lignes.map(({ info, cpu, carte }) => (
          <tr key={info.id}>
            <th scope="row" className="py-serre text-left font-normal">
              {info.name}
            </th>
            <td className={colonne}>{minutes(cpu)}</td>
            {avecCarte && <td className={colonne}>{minutes(carte)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/**
 * What helps to choose, folded: the cards' three facts in their order and
 * with their icons, then changing later.
 */
const CommentChoisir = ({
  liste,
  langue,
  textModelId,
}: {
  textModelId?: string;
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

  return (
    <div className="flex flex-col gap-petit">
      <div className="flex flex-wrap items-center justify-between gap-x-large gap-y-serre">
        <button
          type="button"
          aria-expanded={ouvert}
          aria-controls={ouvert ? id : undefined}
          onClick={() => setOuvert(!ouvert)}
          className="focus-contour flex min-h-8 cursor-pointer items-center gap-demi self-start rounded-controle text-corps text-accent-obsidienne"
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
        {textModelId && (
          <button
            type="button"
            className="focus-contour flex min-h-8 cursor-pointer items-center gap-demi rounded-controle text-corps text-accent-obsidienne"
            onClick={() => {
              const picker = document.getElementById(textModelId);
              picker?.focus({ preventScroll: true });
              picker?.scrollIntoView({ block: "center" });
            }}
          >
            {t("modele.texteAcces")}
            <Icone symbole="arrow.down" cote={14} />
          </button>
        )}
      </div>
      {ouvert && (
        <div
          id={id}
          className="surface-taillee @container flex flex-col rounded-carte px-large text-pretty text-corps text-encre-corps"
        >
          <dl className="divide-y divide-arete-filet">
            <Repere icone="pencil" nom={t("modele.aide.erreursTitre")}>
              <p>{t("modele.aide.erreurs")}</p>
            </Repere>
            <Repere icone="waveform" nom={t("modele.aide.vitesseTitre")}>
              <p>{t("modele.aide.vitesse")}</p>
              <DureesReunion liste={liste} />
            </Repere>
            <Repere
              icone="square.and.arrow.down"
              nom={t("modele.aide.tailleTitre")}
            >
              <p>{t("modele.aide.taille")}</p>
            </Repere>
            <Repere
              icone="arrow.counterclockwise"
              nom={t("modele.aide.changerTitre")}
            >
              <p>{t("modele.aide.changer")}</p>
            </Repere>
          </dl>
          <p className="border-t border-arete-filet py-moyen text-meta text-encre-second">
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
  textModelId,
}: {
  textModelId?: string;
  /** The model id of the card picked. */
  choisi: string | null;
  onChoisir: (id: string) => void;
}) => {
  const { t } = useTranslation("accueil");
  const langue = useLangueParlee();
  const models = useModelStore((s) => s.models);
  const courant = useModelStore((s) => s.currentModel);
  const erreur = useModelStore((s) => s.error);
  const liste = profils(models, langue);
  const actuel = models.find((m) => m.id === courant);

  return (
    <>
      {erreur && <Bandeau message={erreur} />}
      <div className="flex flex-col gap-moyen">
        <Choix
          compacte
          aria-label={t("modele.legende")}
          className="flex flex-col gap-moyen"
          valeur={choisi}
          onChange={onChoisir}
          options={liste.map((p) => ({
            valeur: p.info.id,
            contenu: <CarteProfil p={p} langue={langue} />,
          }))}
        />
        {actuel && !liste.some((p) => p.info.id === actuel.id) && (
          <p className="text-corps text-encre-second">
            {t("modele.actuel", { nom: actuel.name })}
          </p>
        )}
        <CommentChoisir
          liste={liste}
          langue={langue}
          textModelId={textModelId}
        />
      </div>
    </>
  );
};

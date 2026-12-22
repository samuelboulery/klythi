import { useListSearch } from "@/hooks/useListSearch";
import { nomMode } from "@/lib/nomsLivres";
import { phraseLocale } from "@/lib/erreurs";
import { save } from "@tauri-apps/plugin-dialog";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, events, type Dictation, type EngineState } from "@/bindings";
import {
  Bandeau,
  Bouton,
  Carte,
  ChampRecherche,
  Dialogue,
  EtatVide,
  Groupe,
  Icone,
  Legende,
  Menu,
  Page,
  Roue,
  type ElementMenu,
  useConfirmation,
} from "@/ui";
import { useNavigation, useQuickAction } from "@/app/navigation";
import { notify } from "@/stores/noticeStore";
import { useEphemere } from "@/hooks/useEphemere";
import { useOsType } from "@/hooks/useOsType";
import { useSettings } from "@/hooks/useSettings";
import { useMinute } from "@/hooks/useMinute";
import { libelleRaccourci } from "@/lib/utils/keyboard";
import { appeler, type Resultat } from "./appel";
import { DetailDictee } from "./DetailDictee";
import { LigneDictee } from "./LigneDictee";
import {
  ilYa,
  joursRestants,
  motsDe,
  parJour,
  retirer,
  titreJour,
} from "./liste";
import { useListeDictees } from "./useListeDictees";
import { useSuiteAuDefilement } from "./useSuiteAuDefilement";

/** The Mac's default, until the settings say otherwise (Reglages.joursCorbeille). */
const JOURS_CORBEILLE = 30;
/** The search waits for the typing to pause before asking Rust. */
const ATTENTE_RECHERCHE_MS = 250;

/**
 * Dictations screen (Mac: VueDictees in VuePrincipale.swift and VueHistorique):
 * the latest dictation in full, then the history grouped by day with its
 * search, its trash and its export.
 */
export const Dictees = () => {
  const { t, i18n } = useTranslation("dictees");
  const { t: tc } = useTranslation("commun");
  const os = useOsType();
  const { getSetting } = useSettings();
  const [saisie, setSaisie] = useListSearch("dictees");
  const [recherche, setRecherche] = useState(saisie.trim());
  const [corbeilleOuverte, setCorbeilleOuverte] = useState(false);
  const [derniere, setDerniere] = useState<Dictation | null>(null);
  const [nbCorbeille, setNbCorbeille] = useState(0);
  const [joursCorbeille, setJoursCorbeille] = useState(JOURS_CORBEILLE);
  const [detail, setDetail] = useState<Dictation | null>(null);
  const [confirmation, setConfirmation] = useState<"tout" | "vider" | null>(
    null,
  );
  const [erreurAction, setErreurAction] = useState<string | null>(null);
  useQuickAction((action) => {
    if (action === "corbeille") setCorbeilleOuverte(true);
    else if (typeof action === "number") {
      setCorbeilleOuverte(false);
      void appeler(commands.getDictation(action)).then((r) => {
        if (r.ok) setDetail(r.data);
        else setErreurAction(r.message);
      });
    }
  });

  useEffect(() => {
    const attente = setTimeout(
      () => setRecherche(saisie.trim()),
      saisie.trim() === "" ? 0 : ATTENTE_RECHERCHE_MS,
    );
    return () => clearTimeout(attente);
  }, [saisie]);

  // The latest dictation and the trash count live outside the list: they do
  // not follow its search.
  const [erreurAnnexes, setErreurAnnexes] = useState<string | null>(null);
  const rafraichirAnnexes = useCallback(async () => {
    const lire = (trashed: boolean) =>
      appeler(
        commands.listDictations({
          search: null,
          trashed,
          cursor: null,
          limit: 1,
        }),
      );
    const [vivantes, corbeille] = await Promise.all([lire(false), lire(true)]);
    if (vivantes.ok) setDerniere(vivantes.data.entries[0] ?? null);
    if (corbeille.ok) setNbCorbeille(corbeille.data.total);
    const echec = [vivantes, corbeille].find((r) => !r.ok);
    setErreurAnnexes(echec && !echec.ok ? echec.message : null);
  }, []);

  const {
    loadedSearch,
    liste,
    setListe,
    erreur,
    setErreur,
    plusEnCours,
    plus,
    recharger,
  } = useListeDictees({ trashed: corbeilleOuverte, search: recherche }, () => {
    void rafraichirAnnexes();
  });
  const finDeListe = useSuiteAuDefilement(
    liste?.next != null && !plusEnCours,
    liste?.entries.length ?? 0,
    () => void plus(),
  );

  useEffect(() => {
    void rafraichirAnnexes();
  }, [rafraichirAnnexes]);

  useEffect(() => {
    const lire = async () => {
      const r = await appeler(commands.getKlythiSettings());
      if (r.ok) setJoursCorbeille(r.data.dictation.trash_days);
      else setErreurAction(r.message);
    };
    void lire();
    const ecoute = events.klythiSettingsChanged.listen(() => void lire());
    return () => void ecoute.then((retirerEcoute) => retirerEcoute());
  }, []);

  // The engine's state: no model, or a model that did not load.
  const [moteur, setMoteur] = useState<EngineState | null>(null);
  useEffect(() => {
    const lire = async () => {
      const r = await appeler(commands.getEngineState());
      if (r.ok) setMoteur(r.data);
      else setErreurAction(r.message);
    };
    void lire();
    const ecoute = events.engineState.listen((e) => setMoteur(e.payload));
    return () => void ecoute.then((retirerEcoute) => retirerEcoute());
  }, []);

  /** Runs a command; its failure is shown, its success applied by `suite`. */
  const agir = async <T,>(
    commande: Promise<Resultat<T>>,
    suite: (data: T) => void,
  ) => {
    const r = await appeler(commande);
    if (r.ok) {
      setErreurAction(null);
      suite(r.data);
      void rafraichirAnnexes();
    } else setErreurAction(r.message);
  };

  // Put in the trash at once, with an "Undo" in the toast: the trash keeps
  // it anyway, a confirmation would only slow down (audit UX-PE06).
  const mettreALaCorbeille = (id: number) =>
    agir(commands.trashDictations([id]), () => {
      setListe((l) => (l ? retirer(l, id) : l));
      setDetail((d) => (d?.id === id ? null : d));
      notify({
        level: "info",
        title: t("corbeille.misEnCorbeille"),
        action: {
          label: t("corbeille.annulerCorbeille"),
          onClick: () =>
            void agir(commands.restoreDictation(id), () => void recharger()),
        },
      });
    });
  const restaurer = (id: number) =>
    agir(commands.restoreDictation(id), () => {
      setListe((l) => (l ? retirer(l, id) : l));
      notify({ level: "info", title: t("corbeille.restauree") });
    });
  const supprimerDefinitivement = (id: number) =>
    agir(commands.purgeDictation(id), () =>
      setListe((l) => (l ? retirer(l, id) : l)),
    );
  const [copiee, setCopiee] = useEphemere<number>();
  const copier = (id: number) =>
    agir(commands.copyDictation(id, false), () => setCopiee(id));

  const exporter = async (format: "txt" | "json") => {
    let chemin: string | null;
    try {
      chemin = await save({
        defaultPath: `${t("nomFichier")}.${format}`,
        filters: [{ name: format, extensions: [format] }],
      });
    } catch (e) {
      console.error("save dialog failed:", e);
      return setErreurAction(phraseLocale("dialogue"));
    }
    if (!chemin) return;
    await agir(
      commands.exportDictations(
        {
          search: recherche || null,
          trashed: false,
          cursor: null,
          limit: null,
        },
        format,
        chemin,
      ),
      () => {},
    );
  };

  const maintenant = new Date(useMinute());
  const langue = i18n.language;
  const heure = (e: Dictation) =>
    new Intl.DateTimeFormat(langue, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(e.timestamp * 1000));
  const groupes = useMemo(
    () => (liste && !corbeilleOuverte ? parJour(liste.entries) : []),
    [liste, corbeilleOuverte],
  );

  const total = liste?.total ?? 0;
  const elements: ElementMenu[] = [
    ...(corbeilleOuverte
      ? [
          {
            libelle: t("viderCorbeille"),
            action: () => setConfirmation("vider"),
            desactive: nbCorbeille === 0,
          },
        ]
      : [
          ...(["txt", "json"] as const).map((format) => ({
            libelle: t("exporter", { count: total, format }),
            action: () => void exporter(format),
            desactive: total === 0,
          })),
          {
            libelle: t("toutMettreCorbeille"),
            action: () => setConfirmation("tout"),
            desactive: !derniere,
          },
        ]),
  ];

  // No model to dictate with, or one that did not load: say so, and lead to
  // Models.
  const etatMoteur = moteur?.status.state;
  const alerteMoteur =
    etatMoteur === "missing"
      ? t("sansModele.message")
      : etatMoteur === "failed"
        ? t("echecModele.message")
        : null;
  const aller = useNavigation((s) => s.aller);

  const message = erreur ?? erreurAction ?? erreurAnnexes;
  const { demander, dialogue } = useConfirmation();
  const rechercheVide = liste !== null && liste.total === 0 && recherche !== "";
  // Worded like the panneau's: the real gesture and the real shortcut.
  const touche =
    libelleRaccourci(
      getSetting("bindings")?.transcribe?.current_binding,
      os === "macos",
      i18n.language,
    ) ?? tc("rubriques.dictees.laTouche");
  const sousTitre =
    getSetting("shortcut_activation") === "toggle"
      ? tc("rubriques.dictees.sousTitreBascule", { touche })
      : tc("rubriques.dictees.sousTitre", { touche });

  return (
    <Page
      titre={
        corbeilleOuverte ? t("corbeille.groupe") : tc("rubriques.dictees.titre")
      }
      sousTitre={
        corbeilleOuverte
          ? t("corbeille.sousTitre", { count: joursCorbeille })
          : sousTitre
      }
      actions={
        <>
          <Menu
            titre={t("actions")}
            icone={<Icone symbole="ellipsis" cote={20} />}
            elements={elements}
            alignement="droite"
          />
          {!corbeilleOuverte && (
            <Bouton
              aria-label={t("voirCorbeille", { count: nbCorbeille })}
              icone={<Icone symbole="trash" cote={18} />}
              onClick={() => setCorbeilleOuverte(true)}
            >
              {t("corbeille.groupe")} · {nbCorbeille}
            </Bouton>
          )}
        </>
      }
      retour={
        corbeilleOuverte
          ? {
              libelle: tc("rubriques.dictees.titre"),
              action: () => setCorbeilleOuverte(false),
            }
          : undefined
      }
    >
      <p role="status" className="sr-only">
        {copiee !== null ? t("annonceCopie") : ""}
      </p>
      <ChampRecherche
        invite={t("search")}
        valeur={saisie}
        onChange={setSaisie}
        loadedSearch={loadedSearch}
        suggestions={liste?.entries.map((e) => e.app_name ?? "") ?? []}
      />

      {derniere && !corbeilleOuverte && (
        <DerniereDictee
          entree={derniere}
          langue={langue}
          copiee={copiee === derniere.id}
          surCopier={() => void copier(derniere.id)}
          surDetails={() => setDetail(derniere)}
        />
      )}

      {alerteMoteur && !corbeilleOuverte && (
        <Bandeau
          message={alerteMoteur}
          actions={
            <Bouton onClick={() => aller("modeles")}>
              {t("sansModele.action")}
            </Bouton>
          }
        />
      )}

      {message && (
        <Bandeau
          message={message}
          actions={
            <Bouton
              onClick={() => {
                setErreurAction(null);
                setErreur(null);
                void recharger();
                void rafraichirAnnexes();
              }}
            >
              {t("reessayer")}
            </Bouton>
          }
        />
      )}

      {liste === null ? (
        !erreur && (
          <div className="flex justify-center py-bloc">
            <Roue cote={18} libelle={t("chargement")} />
          </div>
        )
      ) : corbeilleOuverte ? (
        liste.entries.length === 0 && !rechercheVide ? (
          <EtatVide
            titre={t("corbeille.vide.titre")}
            texte={t("corbeille.vide.texte", { count: joursCorbeille })}
            icone={<Icone symbole="trash" cote={28} />}
          />
        ) : rechercheVide ? (
          <AucunResultat recherche={recherche} />
        ) : (
          <Groupe liste titre={t("corbeille.groupe")}>
            {liste.entries.map((e) => {
              const jours = joursRestants(
                e.deleted_at,
                joursCorbeille,
                Date.now() / 1000,
              );
              return (
                <div
                  key={e.id}
                  className="group flex items-start gap-moyen px-petit py-moyen"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-serre">
                    <p className="line-clamp-3 text-corps text-encre-corps">
                      {e.text}
                    </p>
                    <p className="text-corps text-encre-second">
                      {t("corbeille.efface", { count: jours })}
                    </p>
                  </div>
                  <Bouton
                    className="actions-ligne"
                    variante="icone"
                    data-search-result
                    aria-label={t("corbeille.restaurer")}
                    title={t("corbeille.restaurerAide")}
                    onClick={() => void restaurer(e.id)}
                    icone={<Icone symbole="arrow.counterclockwise" cote={14} />}
                  />
                  <Bouton
                    className="actions-ligne"
                    variante="icone"
                    aria-label={t("corbeille.supprimerDefinitivement")}
                    title={t("corbeille.supprimerDefinitivement")}
                    onClick={() =>
                      demander({
                        titre: t("corbeille.confirmer.titre"),
                        texte: t("corbeille.confirmer.texte"),
                        libelle: t("corbeille.supprimerDefinitivement"),
                        annuler: t("corbeille.confirmer.annuler"),
                        action: () => void supprimerDefinitivement(e.id),
                      })
                    }
                    icone={<Icone symbole="trash" cote={14} />}
                  />
                </div>
              );
            })}
          </Groupe>
        )
      ) : rechercheVide ? (
        <AucunResultat recherche={recherche} />
      ) : liste.entries.length === 0 ? (
        <EtatVide
          titre={t("vide.titre")}
          texte={t("vide.texte")}
          icone={<Icone symbole="waveform" cote={28} />}
        />
      ) : (
        groupes.map((groupe) => (
          <Groupe
            liste
            key={groupe.cle}
            titre={titreJour(groupe.jour, maintenant, langue, {
              aujourdhui: t("jours.aujourdhui"),
              hier: t("jours.hier"),
            })}
          >
            {groupe.entries.map((e) => (
              <LigneDictee
                key={e.id}
                entree={e}
                heure={heure(e)}
                copiee={copiee === e.id}
                surOuvrir={() => setDetail(e)}
                surCopier={() => void copier(e.id)}
                surSupprimer={() => void mettreALaCorbeille(e.id)}
              />
            ))}
          </Groupe>
        ))
      )}

      {liste?.next != null && (
        <div ref={finDeListe} className="flex justify-center">
          <Bouton disabled={plusEnCours} onClick={() => void plus()}>
            {plusEnCours && <Roue libelle={t("chargementPlus")} />}
            {t("afficherPlus")}
          </Bouton>
        </div>
      )}

      {detail && (
        <DetailDictee
          entree={detail}
          surFermer={() => setDetail(null)}
          surSupprimer={() => void mettreALaCorbeille(detail.id)}
          surRemplace={(e) => {
            setDetail(e);
            setListe((l) =>
              l
                ? {
                    ...l,
                    entries: l.entries.map((x) => (x.id === e.id ? e : x)),
                  }
                : l,
            );
            void rafraichirAnnexes();
          }}
        />
      )}

      {dialogue}
      <Dialogue
        ouvert={confirmation === "tout"}
        titre={t("confirmer.toutTitre")}
        texte={t("confirmer.toutTexte", { count: joursCorbeille })}
        annuler={t("confirmer.annuler")}
        onFermer={() => setConfirmation(null)}
        confirmer={{
          libelle: t("confirmer.toutAction", { count: total }),
          action: () => {
            setConfirmation(null);
            void agir(commands.trashAllDictations(), () => {
              setListe((l) =>
                l && !corbeilleOuverte
                  ? { entries: [], total: 0, next: null }
                  : l,
              );
            });
          },
        }}
      />
      <Dialogue
        ouvert={confirmation === "vider"}
        titre={t("confirmer.viderTitre")}
        texte={t("confirmer.viderTexte")}
        annuler={t("confirmer.annuler")}
        onFermer={() => setConfirmation(null)}
        confirmer={{
          libelle: t("confirmer.viderAction", { count: nbCorbeille }),
          action: () => {
            setConfirmation(null);
            void agir(commands.emptyDictationTrash(), () => {
              setListe((l) =>
                l && corbeilleOuverte
                  ? { entries: [], total: 0, next: null }
                  : l,
              );
            });
          },
        }}
      />
    </Page>
  );
};

const AucunResultat = ({ recherche }: { recherche: string }) => {
  const { t } = useTranslation("dictees");
  return (
    <EtatVide
      titre={t("aucunResultat.titre", { recherche })}
      texte={t("aucunResultat.texte")}
      icone={<Icone symbole="magnifyingglass" cote={28} />}
    />
  );
};

/** The latest dictation in full, to reread or copy right after speaking. */
const DerniereDictee = ({
  entree,
  langue,
  copiee,
  surCopier,
  surDetails,
}: {
  entree: Dictation;
  langue: string;
  copiee: boolean;
  surCopier: () => void;
  surDetails: () => void;
}) => {
  const { t } = useTranslation("dictees");
  const { valeur, unite } = ilYa(useMinute() / 1000 - entree.timestamp);
  return (
    <Carte
      marge={false}
      className="grain-trame carte-trame p-page max-ample:p-moyen"
    >
      <div className="flex flex-wrap items-center gap-x-petit gap-y-serre [&>h2]:text-accent">
        <Icone symbole="waveform" className="text-accent" cote={19} />
        <Legende>{t("derniere.legende")}</Legende>
        <span className="font-mono text-legende text-encre-second">
          {new Intl.RelativeTimeFormat(langue, { numeric: "always" }).format(
            valeur,
            unite,
          )}
        </span>
      </div>
      <p className="my-5 line-clamp-4 max-w-[min(80%,64ch)] max-ample:max-w-full select-text whitespace-pre-wrap wrap-anywhere text-extrait font-[465] text-encre-titre">
        {entree.text}
      </p>
      <div className="flex flex-wrap items-center gap-petit">
        <span className="mr-auto min-w-0 truncate text-meta text-encre-second">
          {entree.app_name && <>{entree.app_name} · </>}
          {entree.mode_name && <>{nomMode(entree.mode_name)} · </>}
          {t("derniere.mots", { count: motsDe(entree.text) })}
        </span>
        <Bouton variante="fantome" onClick={surDetails}>
          {t("derniere.details")}
        </Bouton>
        <Bouton
          onClick={surCopier}
          className="text-accent!"
          icone={
            <Icone symbole={copiee ? "checkmark" : "doc.on.doc"} cote={18} />
          }
        >
          {copiee ? t("derniere.copie") : t("derniere.copier")}
        </Bouton>
      </div>
    </Carte>
  );
};

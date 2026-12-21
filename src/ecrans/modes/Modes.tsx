import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, events, type Mode } from "@/bindings";
import { useOsType } from "@/hooks/useOsType";
import { libelleRaccourci } from "@/lib/utils/keyboard";
import {
  Bandeau,
  Bouton,
  Dialogue,
  EtatVide,
  Groupe,
  Icone,
  Page,
  Roue,
  cx,
} from "@/ui";
import { appeler, type Resultat } from "./appel";
import { EditeurMode } from "./EditeurMode";
import { useBrouillons } from "./brouillons";
import { IconeMode } from "./IconeMode";
import { copieDe, deplacer, MAX_MODES, nouveauMode, resume } from "./logique";
import { nomMode } from "@/lib/nomsLivres";

interface Etat {
  modes: Mode[];
  /** Id chosen by hand; null: the first of the list. */
  actif: string | null;
}

/**
 * Modes screen (Mac: VueModes.swift): the modes in their order on the left,
 * the editor of the chosen one on the right. Every change goes to Rust at
 * once, and the list follows `ModesChanged`.
 */
export const Modes = () => {
  const { t, i18n } = useTranslation("modes");
  const { t: tc } = useTranslation("commun");
  const brouillons = useBrouillons((s) => s.brouillons);
  const os = useOsType();
  const [etat, setEtat] = useState<Etat | null>(null);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<Mode | null>(null);
  const [langue, setLangue] = useState<string | null>(null);
  const choisiRef = useRef(choisi);
  choisiRef.current = choisi;

  const appliquer = useCallback((modes: Mode[], actif: string | null) => {
    setEtat({ modes, actif });
    setChoisi((c) =>
      c && modes.some((m) => m.id === c) ? c : (actif ?? modes[0]?.id ?? null),
    );
  }, []);

  const lire = useCallback(async () => {
    const r = await appeler(commands.listModes());
    if (r.ok) {
      setErreur(null);
      appliquer(r.data.modes, r.data.active_id);
    } else setErreur(r.message);
  }, [appliquer]);

  useEffect(() => {
    void lire();
    const ecoute = events.modesChanged.listen(({ payload }) =>
      appliquer(payload.modes, payload.active_id),
    );
    return () => void ecoute.then((retirer) => retirer());
  }, [lire, appliquer]);

  // The language the text model answers in, named in the editor's footer.
  useEffect(() => {
    void appeler(commands.getAppSettings()).then((r) => {
      const code = r.ok ? r.data.selected_language : null;
      if (!r.ok) return setErreur(r.message);
      try {
        setLangue(
          code && code !== "auto"
            ? (new Intl.DisplayNames(i18n.language, { type: "language" }).of(
                code,
              ) ?? null)
            : null,
        );
      } catch (e) {
        console.error("language name failed:", code, e);
      }
    });
  }, [i18n.language]);

  /** Runs a command, shows its failure, reads the list again on success. */
  const agir = async <T,>(
    commande: Promise<Resultat<T>>,
    suite?: (data: T) => void,
  ) => {
    const r = await appeler(commande);
    if (r.ok) {
      setErreur(null);
      suite?.(r.data);
      await lire();
    } else setErreur(r.message);
  };

  if (!etat) {
    return (
      <Page
        titre={tc("rubriques.modes.titre")}
        sousTitre={tc("rubriques.modes.sousTitre")}
        large
      >
        {erreur ? (
          <Bandeau
            message={erreur}
            actions={
              <Bouton onClick={() => void lire()}>{t("reessayer")}</Bouton>
            }
          />
        ) : (
          <div className="flex justify-center py-bloc">
            <Roue cote={18} libelle={t("chargement")} />
          </div>
        )}
      </Page>
    );
  }

  const { modes } = etat;
  const idActif = etat.actif ?? modes[0]?.id ?? null;
  const mode = modes.find((m) => m.id === choisi) ?? null;
  const ids = modes.map((m) => m.id);
  const plein = modes.length >= MAX_MODES;

  const ajouter = () =>
    agir(commands.createMode(nouveauMode(t("nouveau"))), (m) =>
      setChoisi(m.id),
    );
  const dupliquer = (m: Mode) =>
    agir(
      commands.createMode(copieDe(m, t("copie", { nom: nomMode(m.name) }))),
      (c) => setChoisi(c.id),
    );
  const bouger = (m: Mode, pas: -1 | 1) =>
    agir(commands.reorderModes(deplacer(ids, m.id, pas)));

  const mots = {
    apps: (n: number) => t("liste.apps", { count: n }),
    raccourci: (s: string) =>
      libelleRaccourci(s, os === "macos", i18n.language) ?? "",
  };

  return (
    <Page
      titre={tc("rubriques.modes.titre")}
      sousTitre={tc("rubriques.modes.sousTitre")}
      large
      actions={
        <Bouton
          variante="plein"
          disabled={plein}
          onClick={() => void ajouter()}
          icone={<Icone symbole="plus" cote={14} />}
        >
          {t("ajouter")}
        </Bouton>
      }
    >
      {erreur && (
        <Bandeau
          message={erreur}
          actions={
            <Bouton onClick={() => setErreur(null)}>{t("fermer")}</Bouton>
          }
        />
      )}
      {/* Narrow (large text on Windows, a small window): the editor goes
          under the list (audit A11Y-01). */}
      <div className="grid grid-cols-[260px_minmax(0,640px)] items-start gap-bloc @max-[600px]:grid-cols-1">
        <div className="flex flex-col gap-moyen">
          {modes.length === 0 ? (
            <p className="text-corps text-encre-second">{t("liste.vide")}</p>
          ) : (
            <>
              <Groupe titre={t("liste.ordre")}>
                {modes.map((m) => {
                  const selectionne = m.id === choisi;
                  const parDefaut = m.id === idActif;
                  const sousTitre = resume(
                    { ...m, name: nomMode(m.name) },
                    {
                      ...mots,
                      traitement: t(
                        `traitements.${m.processing ?? "raw"}.libelle`,
                      ),
                    },
                  );
                  return (
                    <div key={m.id} className="p-serre">
                      <button
                        type="button"
                        aria-pressed={selectionne}
                        onClick={() => setChoisi(m.id)}
                        className={cx(
                          "focus-contour mouvement-doux relative flex min-h-12 w-full cursor-pointer gap-petit rounded-ligne px-moyen py-petit text-left transition-colors",
                          sousTitre ? "items-start" : "items-center",
                          selectionne
                            ? "bg-surface-choisie after:absolute after:inset-y-petit after:left-0 after:w-fil after:rounded-full after:bg-accent-obsidienne"
                            : "hover:bg-surface-effleuree",
                        )}
                      >
                        {/* Named by what it shows, after "Mode": default,
                            unsaved, apps and shortcut (audit A11Y-04). */}
                        <span className="sr-only">{t("liste.prefixe")} </span>
                        {/* Centred on the name's line, not on name and
                            subtitle together. */}
                        <span className="flex h-(--text-nom--line-height) shrink-0 items-center">
                          <IconeMode
                            icone={m.icon ?? "mic"}
                            teinte={m.tint ?? "blue"}
                          />
                        </span>
                        <span className="flex min-w-0 flex-col gap-fin">
                          <span className="flex items-center gap-petit">
                            <span
                              className={cx(
                                "truncate text-nom",
                                selectionne
                                  ? "font-medium text-encre-titre"
                                  : "text-encre-corps",
                              )}
                            >
                              {nomMode(m.name)}
                            </span>
                            {parDefaut && (
                              <span className="shrink-0 text-corps text-encre-second">
                                {t("liste.parDefaut")}
                              </span>
                            )}
                            {m.id in brouillons && (
                              <span className="shrink-0 text-corps text-encre-second">
                                {t("liste.nonEnregistre")}
                              </span>
                            )}
                          </span>
                          {sousTitre && (
                            <span className="truncate text-corps text-encre-second">
                              {sousTitre}
                            </span>
                          )}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </Groupe>
              {mode && (
                <div className="flex items-center gap-petit">
                  <Bouton
                    variante="icone"
                    aria-label={t("actions.monter")}
                    title={t("actions.monter")}
                    disabled={ids[0] === mode.id}
                    onClick={() => void bouger(mode, -1)}
                    icone={<Icone symbole="chevron.up" cote={14} />}
                  />
                  <Bouton
                    variante="icone"
                    aria-label={t("actions.descendre")}
                    title={t("actions.descendre")}
                    disabled={ids[ids.length - 1] === mode.id}
                    onClick={() => void bouger(mode, 1)}
                    icone={<Icone symbole="chevron.down" cote={14} />}
                  />
                  <Bouton
                    variante="icone"
                    aria-label={t("actions.dupliquer")}
                    title={t("actions.dupliquer")}
                    disabled={plein}
                    onClick={() => void dupliquer(mode)}
                    icone={<Icone symbole="doc.on.doc" cote={14} />}
                  />
                  <span className="flex-1" />
                  <Bouton
                    variante="icone"
                    aria-label={t("actions.supprimer")}
                    title={t("actions.supprimer")}
                    disabled={modes.length <= 1}
                    onClick={() => setASupprimer(mode)}
                    icone={<Icone symbole="trash" cote={14} />}
                  />
                </div>
              )}
            </>
          )}
        </div>

        {mode ? (
          <EditeurMode
            key={mode.id}
            mode={mode}
            actif={mode.id === idActif}
            langue={langue}
            surEnregistre={() => void lire()}
            surActiver={() => void agir(commands.setActiveMode(mode.id))}
          />
        ) : (
          <EtatVide
            titre={t("liste.choisir")}
            icone={<Icone symbole="wand.and.sparkles" cote={28} />}
          />
        )}
      </div>

      <Dialogue
        ouvert={aSupprimer !== null}
        titre={t("suppression.titre", { nom: nomMode(aSupprimer?.name ?? "") })}
        texte={t("suppression.texte")}
        annuler={t("suppression.annuler")}
        onFermer={() => setASupprimer(null)}
        confirmer={{
          libelle: t("suppression.confirmer"),
          action: () => {
            const cible = aSupprimer;
            setASupprimer(null);
            if (cible) {
              useBrouillons.getState().oublier(cible.id);
              void agir(commands.deleteMode(cible.id));
            }
          },
        }}
      />
    </Page>
  );
};

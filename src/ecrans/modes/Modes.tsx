import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigation, useRetourALaLigne } from "@/app/navigation";
import { commands, events, type AppRef, type Mode } from "@/bindings";
import { useOsType } from "@/hooks/useOsType";
import { nomMode } from "@/lib/nomsLivres";
import { Bandeau, Bouton, Dialogue, Groupe, Icone, Page, Roue } from "@/ui";
import { appeler, type Resultat } from "./appel";
import { EditeurMode } from "./EditeurMode";
import { useBrouillons } from "./brouillons";
import { LigneMode } from "./LigneMode";
import { copieDe, deplacer, MAX_MODES, nouveauMode } from "./logique";

interface Etat {
  modes: Mode[];
  /** Id chosen by hand; null: the first of the list. */
  actif: string | null;
}

export const Modes = () => {
  const { t, i18n } = useTranslation("modes");
  const { t: tc } = useTranslation("commun");
  const os = useOsType();
  const choisi = useNavigation((s) => s.element);
  const ouvrir = useNavigation((s) => s.ouvrir);
  const fermer = useNavigation((s) => s.fermer);
  const [etat, setEtat] = useState<Etat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<Mode | null>(null);
  const [langue, setLangue] = useState<string | null>(null);
  const [apps, setApps] = useState<AppRef[]>([]);
  const [nouveau, setNouveau] = useState<string | null>(null);
  const [focus, setFocus] = useState<{
    id: string;
    bouton?: HTMLButtonElement;
  } | null>(null);
  const [position, setPosition] = useState("");

  const lire = useCallback(async () => {
    const r = await appeler(commands.listModes());
    if (r.ok) {
      setErreur(null);
      setEtat({ modes: r.data.modes, actif: r.data.active_id });
    } else setErreur(r.message);
  }, []);

  useEffect(() => {
    void lire();
    const ecoute = events.modesChanged.listen(({ payload }) =>
      setEtat({ modes: payload.modes, actif: payload.active_id }),
    );
    return () => void ecoute.then((retirer) => retirer());
  }, [lire]);

  // Windows supplies display names for app ids. Unsupported systems keep
  // their ids and show an explanation on an explicit request in the editor.
  useEffect(() => {
    if (choisi || os !== "windows") return;
    let vivant = true;
    void appeler(commands.listRunningApps()).then((r) => {
      if (vivant && r.ok) setApps(r.data);
    });
    return () => {
      vivant = false;
    };
  }, [choisi, os]);
  const nomApp = (id: string) => apps.find((a) => a.id === id)?.name ?? id;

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

  const mode = etat?.modes.find((m) => m.id === choisi);
  useRetourALaLigne(etat !== null && !mode);
  // A move may disable the action at the new boundary. After a deletion
  // there is no action to restore; take the next row or the previous one.
  useLayoutEffect(() => {
    if (!focus) return;
    if (focus.bouton?.isConnected && !focus.bouton.disabled)
      focus.bouton.focus();
    else
      document
        .querySelector<HTMLElement>(`[data-element="${CSS.escape(focus.id)}"]`)
        ?.focus();
    setFocus(null);
  }, [focus]);

  const agir = async <T,>(
    commande: Promise<Resultat<T>>,
    suite: (data: T) => void,
  ) => {
    const r = await appeler(commande);
    if (!r.ok) return setErreur(r.message);
    await lire();
    if (
      useNavigation.getState().rubrique === "modes" &&
      useNavigation.getState().element === choisi
    )
      suite(r.data);
  };

  const titre = tc("rubriques.modes.titre");
  const sousTitre = tc("rubriques.modes.sousTitre");
  if (!etat) {
    return (
      <Page titre={titre} sousTitre={sousTitre}>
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
  const ids = modes.map((m) => m.id);
  if (mode) {
    const retour = () => {
      setNouveau(null);
      fermer();
    };
    return (
      <EditeurMode
        key={mode.id}
        titre={mode.id === nouveau ? t("nouveau") : t("modifier")}
        retour={{ libelle: titre, action: retour }}
        mode={mode}
        actif={mode.id === idActif}
        langue={langue}
        nomApp={nomApp}
        surEnregistre={async (quitter) => {
          await lire();
          if (
            quitter &&
            useNavigation.getState().element === mode.id &&
            useNavigation.getState().rubrique === "modes"
          )
            retour();
        }}
      />
    );
  }

  const creer = (m?: Mode) => {
    const draft = m
      ? copieDe(m, t("copie", { nom: nomMode(m.name) }))
      : nouveauMode(t("nouveau"));
    void agir(commands.createMode(draft), (cree) => {
      setNouveau(cree.id);
      ouvrir(cree.id);
    });
  };
  return (
    <Page
      titre={titre}
      sousTitre={sousTitre}
      actions={
        <Bouton
          variante="plein"
          disabled={modes.length >= MAX_MODES}
          onClick={() => creer()}
          icone={<Icone symbole="plus" cote={14} />}
        >
          {t("nouveau")}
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
      <span className="sr-only" role="status">
        {position}
      </span>
      {modes.length === 0 ? (
        <p className="text-corps text-encre-second">{t("liste.vide")}</p>
      ) : (
        <Groupe
          liste
          titre={t("liste.ordre")}
          note={<span className="block pt-moyen">{t("liste.note")}</span>}
        >
          {modes.map((m, index) => (
            <LigneMode
              key={m.id}
              mode={m}
              actif={m.id === idActif}
              index={index}
              total={modes.length}
              nomApp={nomApp}
              deplacer={(pas, bouton) =>
                void agir(
                  commands.reorderModes(deplacer(ids, m.id, pas)),
                  () => {
                    setFocus({ id: m.id, bouton });
                    setPosition(
                      t("liste.position", {
                        position: index + pas + 1,
                        total: modes.length,
                      }),
                    );
                  },
                )
              }
              dupliquer={() => creer(m)}
              supprimer={() => setASupprimer(m)}
            />
          ))}
        </Groupe>
      )}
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
            if (!cible) return;
            const index = ids.indexOf(cible.id);
            void agir(commands.deleteMode(cible.id), () => {
              useBrouillons.getState().oublier(cible.id);
              setFocus({ id: ids[index + 1] ?? ids[index - 1] });
            });
          },
        }}
      />
    </Page>
  );
};

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import {
  commands,
  events,
  type ApiError,
  type DictationPage,
  type ModesChanged,
  type Result,
} from "@/bindings";
import { sansAccent } from "@/ecrans/reunions/liste";
import { useEtatReunions } from "@/ecrans/reunions/useEtat";
import { modificateur } from "@/ecrans/transcriptions/logique";
import { useOsType } from "@/hooks/useOsType";
import { useSettings } from "@/hooks/useSettings";
import { phraseErreur } from "@/lib/erreurs";
import { nomMode } from "@/lib/nomsLivres";
import {
  CAPTURE_ATTRIBUTE,
  isComposingKeyEvent,
  libelleRaccourci,
} from "@/lib/utils/keyboard";
import { notify } from "@/stores/noticeStore";
import {
  Bandeau,
  Bouton,
  ChampRecherche,
  Feuille,
  Icone,
  Legende,
  Selecteur,
  Touches,
  type Symbole,
} from "@/ui";
import { RUBRIQUES, SYMBOLES_RUBRIQUES, useNavigation } from "./navigation";

export const AccesRapide = () => {
  const { t } = useTranslation("accesRapide");
  const mac = useOsType() === "macos";
  const [ouvert, ouvrir] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const raccourci = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() !== "k" ||
        !modificateur(e, mac) ||
        e.shiftKey ||
        e.defaultPrevented ||
        isComposingKeyEvent(e) ||
        document.querySelector(
          `dialog[open], [${CAPTURE_ATTRIBUTE}], [role="menu"]`,
        )
      )
        return;
      e.preventDefault();
      if (e.repeat) return;
      if (document.activeElement === document.body) bouton.current?.focus();
      ouvrir(true);
    };
    window.addEventListener("keydown", raccourci);
    return () => window.removeEventListener("keydown", raccourci);
  }, [mac]);

  return (
    <>
      <Bouton
        ref={bouton}
        aria-haspopup="dialog"
        aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}
        aria-label={t("titre")}
        title={t("titre")}
        icone={<Icone symbole="magnifyingglass" cote={18} />}
        className="mx-moyen mt-moyen justify-start! gap-demi! px-petit! text-encre-second! max-ample:mx-auto max-ample:size-11 max-ample:justify-center!"
        onClick={() => ouvrir(true)}
      >
        <span className="text-corps max-ample:sr-only">{t("titre")}</span>
        <span
          className="ml-auto max-ample:hidden [&_kbd]:px-serre"
          aria-hidden="true"
        >
          <Touches compacte libelle={mac ? "⌘K" : "Ctrl+K"} />
        </span>
      </Bouton>
      {ouvert && <Panneau onFermer={() => ouvrir(false)} />}
    </>
  );
};

// A failed query must not take down unrelated commands. Never log the payload.
const lire = async <T,>(
  requete: Promise<Result<T, ApiError>>,
): Promise<Result<T, string>> => {
  try {
    const r = await requete;
    return r.status === "ok"
      ? r
      : { status: "error", error: phraseErreur(r.error) };
  } catch (e) {
    return { status: "error", error: phraseErreur(e) };
  }
};

/** Only subscribe while the sheet is open. An event supersedes pending snapshots. */
const useRecents = () => {
  const [resultat, publier] = useState<Result<DictationPage, string> | null>(
    null,
  );
  useEffect(() => {
    let generation = 0;
    const relire = async () => {
      const g = ++generation;
      const r = await lire(
        commands.listDictations({
          search: null,
          trashed: false,
          cursor: null,
          limit: 3,
        }),
      );
      if (g === generation) publier(r);
    };
    const ecoute = events.dictationHistoryChanged.listen(() => void relire());
    void relire();
    return () => {
      generation++;
      void ecoute.then((retirer) => retirer());
    };
  }, []);
  return resultat;
};

const ModeActif = () => {
  const { t } = useTranslation("accesRapide");
  const [liste, publier] = useState<Result<ModesChanged, string> | null>(null);
  const [erreur, signaler] = useState<string | null>(null);
  const [occupe, patienter] = useState(false);
  useEffect(() => {
    let lireEtat = true;
    const ecoute = events.modesChanged.listen(({ payload }) => {
      lireEtat = false;
      publier({ status: "ok", data: payload });
    });
    void lire(commands.listModes()).then((r) => {
      if (lireEtat) publier(r);
    });
    return () => {
      lireEtat = false;
      void ecoute.then((retirer) => retirer());
    };
  }, []);
  if (!liste) return null;
  if (liste.status === "error")
    return (
      <Bandeau message={t("modesIndisponibles", { raison: liste.error })} />
    );
  const { modes, active_id } = liste.data;
  if (!modes.length) return null;
  const choisir = async (id: string) => {
    patienter(true);
    const r = await lire(commands.setActiveMode(id));
    patienter(false);
    if (r.status === "error") return signaler(r.error);
    signaler(null);
    publier((courant) =>
      courant === liste
        ? { status: "ok", data: { modes, active_id: id } }
        : courant,
    );
  };
  return (
    <>
      <label className="flex flex-wrap items-center justify-between gap-petit text-corps font-medium [&>span]:max-w-full">
        {t("mode")}
        <Selecteur
          largeur={156}
          options={modes.map((m) => ({
            valeur: m.id,
            libelle: nomMode(m.name),
          }))}
          valeur={active_id ?? modes[0].id}
          disabled={occupe}
          onChange={(id) => void choisir(id)}
        />
      </label>
      {erreur && <Bandeau message={erreur} />}
    </>
  );
};

/** Traverse real buttons, leaving Tab, the clear button and the native select alone. */
const naviguer = (e: ReactKeyboardEvent<HTMLDivElement>) => {
  if (
    !["Enter", "ArrowDown", "ArrowUp"].includes(e.key) ||
    e.defaultPrevented ||
    isComposingKeyEvent(e.nativeEvent) ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey
  )
    return;
  const cible = e.target;
  if (
    !(cible instanceof HTMLElement) ||
    !cible.matches("input[type=search], [data-commande]")
  )
    return;
  const touches = Array.from(
    e.currentTarget.querySelectorAll<HTMLElement>(
      "input[type=search], [data-commande]",
    ),
  );
  if (e.key === "Enter" && cible === touches[0]) {
    e.preventDefault();
    touches[1]?.click();
  }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const pas = e.key === "ArrowDown" ? 1 : -1;
    const position =
      (touches.indexOf(cible) + pas + touches.length) % touches.length;
    touches[position].focus();
  }
};

interface Commande {
  id?: number;
  libelle: string;
  symbole: Symbole;
  executer: () => void;
}

const Panneau = ({ onFermer }: { onFermer: () => void }) => {
  const { t, i18n } = useTranslation("accesRapide");
  const { t: tc } = useTranslation("commun");
  const id = useId();
  const [recherche, saisir] = useState("");
  const liste = useRef<HTMLDivElement>(null);
  const aller = useNavigation((s) => s.aller);
  const raccourci = useNavigation((s) => s.raccourci);
  const { etat, erreur } = useEtatReunions();
  const recents = useRecents();
  const entrees = recents?.status === "ok" ? recents.data.entries : [];
  const { getSetting } = useSettings();
  const dicter = libelleRaccourci(
    getSetting("bindings")?.transcribe?.current_binding,
    useOsType() === "macos",
    i18n.language,
  );
  const heure = new Intl.DateTimeFormat(i18n.language, {
    hour: "2-digit",
    minute: "2-digit",
  });

  const lancer = async (
    requete: Promise<Result<unknown, ApiError>>,
    confirmation?: string,
  ) => {
    const r = await lire(requete);
    if (r.status === "error") notify({ title: r.error });
    else if (confirmation) notify({ level: "info", title: confirmation });
  };
  const actions: Commande[] = [];
  if (entrees.length)
    actions.push({
      libelle: t("copier"),
      symbole: "doc.on.doc",
      executer: () =>
        void lancer(commands.copyDictation(entrees[0].id, false), t("copie")),
    });
  if (etat?.recording) {
    actions.push(
      {
        libelle: t("repere"),
        symbole: "flag",
        executer: () =>
          void lancer(commands.addMeetingMarker(), t("reperePose")),
      },
      {
        libelle: t("carnet"),
        symbole: "note.text",
        executer: () => void lancer(commands.openWindow("carnet")),
      },
      {
        libelle: t("retourReunion"),
        symbole: SYMBOLES_RUBRIQUES.reunions,
        executer: () => aller("reunions"),
      },
    );
  } else if (etat) {
    actions.push({
      libelle: t("enregistrer"),
      symbole: "record.circle",
      executer: () => raccourci("reunions"),
    });
  }
  actions.push({
    libelle: t("transcrire"),
    symbole: "doc.badge.plus",
    executer: () => raccourci("transcriptions"),
  });
  const groupes: { titre: string; commandes: Commande[] }[] = [
    { titre: t("actions"), commandes: actions },
    {
      titre: tc("rubriques.nom"),
      commandes: RUBRIQUES.map((r) => ({
        libelle: tc(`rubriques.${r}.titre`),
        symbole: SYMBOLES_RUBRIQUES[r],
        executer: () => aller(r),
      })),
    },
    {
      titre: t("autres"),
      commandes: [
        {
          libelle: t("corbeille"),
          symbole: "trash",
          executer: () => raccourci("corbeille"),
        },
      ],
    },
    {
      titre: t("recentes"),
      commandes: entrees.map((e) => ({
        id: e.id,
        libelle: `${heure.format(e.timestamp * 1000)} · ${e.text.slice(0, 100)}`,
        symbole: "waveform",
        executer: () => raccourci(e.id),
      })),
    },
  ];
  const mots = sansAccent(recherche.trim()).split(/\s+/);
  const visibles = groupes
    .map((g) => ({
      ...g,
      commandes: g.commandes.filter((c) =>
        mots.every((m) => sansAccent(c.libelle).includes(m)),
      ),
    }))
    .filter((g) => g.commandes.length);

  return (
    <Feuille idTitre={id} onFermer={onFermer}>
      <div className="relative flex flex-col gap-moyen" onKeyDown={naviguer}>
        <h2
          id={id}
          className="flex min-h-11 items-center pr-12 font-display text-titre-section font-semibold text-encre-titre"
        >
          {t("titre")}
        </h2>
        <ChampRecherche
          valeur={recherche}
          onChange={(s) => {
            saisir(s);
            if (liste.current) liste.current.scrollTop = 0;
          }}
          invite={t("rechercher")}
        />
        <Bouton
          variante="icone"
          className="absolute top-0 right-0"
          aria-label={tc("fenetre.fermer")}
          icone={<Icone symbole="xmark" cote={18} />}
          onClick={onFermer}
        />
        <ModeActif />
        {erreur && <Bandeau message={erreur} />}
        {recents?.status === "error" && (
          <Bandeau
            message={t("historiqueIndisponible", { raison: recents.error })}
          />
        )}
        {dicter && (
          <p className="flex flex-wrap items-center justify-between gap-petit text-corps text-encre-second">
            {tc("raccourcis.dicter")}
            <Touches libelle={dicter} />
          </p>
        )}
        <div
          ref={liste}
          className="max-h-[39vh] overflow-y-auto overscroll-contain"
        >
          {visibles.map((g) => (
            <section
              key={g.titre}
              className="border-t border-arete-filet py-petit first:border-0"
            >
              <div className="px-petit pb-serre">
                <Legende>{g.titre}</Legende>
              </div>
              {g.commandes.map((c) => (
                <button
                  key={c.id ?? c.libelle}
                  type="button"
                  data-commande
                  onClick={() => {
                    onFermer();
                    c.executer();
                  }}
                  className="focus-contour mouvement-vif flex min-h-11 w-full cursor-pointer items-center gap-moyen rounded-controle px-petit text-left text-corps text-encre-titre transition-colors hover:bg-surface-survol focus-visible:bg-surface-choisie focus-visible:-outline-offset-2!"
                >
                  <Icone
                    symbole={c.symbole}
                    cote={18}
                    className="shrink-0 text-encre-second"
                  />
                  <span className="truncate">{c.libelle}</span>
                  {recherche.trim() && c === visibles[0].commandes[0] && (
                    <Icone
                      symbole="arrow.uturn.backward"
                      cote={16}
                      className="ml-auto shrink-0 text-encre-second"
                    />
                  )}
                </button>
              ))}
            </section>
          ))}
          {!visibles.length && (
            <p
              role="status"
              className="px-petit py-moyen text-corps text-encre-second"
            >
              {t("aucune")}
            </p>
          )}
        </div>
      </div>
    </Feuille>
  );
};

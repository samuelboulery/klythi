import { useListSearch } from "@/hooks/useListSearch";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { useOsType } from "@/hooks/useOsType";
import { useSettings } from "@/hooks/useSettings";
import { useNavigation } from "@/app/navigation";
import { ChampRecherche, cx, NiveauTitres, Page, Selecteur } from "@/ui";
import {
  SECTIONS,
  libellesDe,
  plier,
  repond,
  type SectionReglages,
} from "./recherche";
import { APropos } from "./sections/APropos";
import { Apparence } from "./sections/Apparence";
import { Avance } from "./sections/Avance";
import { Dictee } from "./sections/Dictee";
import { Fichiers } from "./sections/Fichiers";
import { Historique } from "./sections/Historique";
import { Notifications } from "./sections/Notifications";
import { Raccourcis } from "./sections/Raccourcis";
import { Reunions } from "./sections/Reunions";
import { Texte } from "./sections/Texte";
import { Debogage } from "./sections/Debogage";

const CORPS: Record<SectionReglages, () => ReactNode> = {
  dictee: () => <Dictee />,
  raccourcis: () => <Raccourcis />,
  texte: () => <Texte />,
  fichiers: () => <Fichiers />,
  reunions: () => <Reunions />,
  historique: () => <Historique />,
  notifications: () => <Notifications />,
  apparence: () => <Apparence />,
  avance: () => <Avance />,
  apropos: () => <APropos />,
};

const estSection = (v: string | null): v is SectionReglages =>
  SECTIONS.some((s) => s === v);

/**
 * The Mac's Settings page: a fixed contents on the left with its search, the
 * sections one after the other on the right. Everything saves as it is
 * changed. Debug tools, when debug mode is on, close the page.
 */
export const EcranReglages = () => {
  const { t } = useTranslation("reglages");
  const { t: tc } = useTranslation("commun");
  const { settings } = useSettings();
  const element = useNavigation((s) => s.element);
  const [cherche, setCherche] = useListSearch("reglages");
  const [courante, setCourante] = useState<SectionReglages>("dictee");
  const defilement = useRef<HTMLDivElement>(null);
  const ancres = useRef(new Map<string, HTMLElement>());
  const pause = useRef(false);

  // "Avancé" holds what Windows needs and the Mac does not have.
  const os = useOsType();
  const visibles = useMemo(
    () => SECTIONS.filter((s) => s !== "avance" || os !== "macos"),
    [os],
  );
  const sections = useMemo(
    () => [...visibles, ...(settings?.debug_mode ? (["debug"] as const) : [])],
    [visibles, settings?.debug_mode],
  );

  const aller = (id: string) => {
    const ancre = ancres.current.get(id);
    if (!ancre || !defilement.current) return;
    // The click decides the highlight: the scroll that follows must not undo it.
    pause.current = true;
    setCourante(id as SectionReglages);
    defilement.current.scrollTo({
      top: ancre.offsetTop - defilement.current.offsetTop,
      // A window in the background never plays the smooth scroll (WebKit).
      behavior:
        !document.hasFocus() ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
    });
    window.setTimeout(() => (pause.current = false), 600);
  };

  const surDefilement = () => {
    const zone = defilement.current;
    if (!zone || pause.current) return;
    let choisie: string = visibles[0];
    for (const id of sections) {
      const ancre = ancres.current.get(id);
      if (ancre && ancre.offsetTop - zone.offsetTop <= zone.scrollTop + 96)
        choisie = id;
    }
    if (zone.scrollTop + zone.clientHeight >= zone.scrollHeight - 2)
      choisie = sections[sections.length - 1];
    setCourante(choisie as SectionReglages);
  };

  /** A label or its search words; "" for a setting without words. */
  const texte = useCallback((cle: string) => t(cle, { defaultValue: "" }), [t]);

  const trouvees = useMemo(() => {
    const c = plier(cherche);
    return visibles.flatMap((s) => {
      if (!c) return [{ id: s, reglages: [] as string[] }];
      const reglages = libellesDe(s, os === "macos")
        .filter((cle) => repond(cle, c, texte))
        .map((cle) => t(cle));
      return reglages.length || plier(t(`sections.${s}.nom`)).includes(c)
        ? [{ id: s, reglages }]
        : [];
    });
  }, [cherche, t, texte, visibles, os]);

  // Explicit links take priority. Restore the first search match when
  // coming back to the settings page, including its compact selector.
  const restore = useEffectEvent(() => {
    if (estSection(element)) {
      if (!trouvees.some(({ id }) => id === element)) setCherche("");
      aller(element);
    }
  });
  const first = trouvees[0]?.id;
  useEffect(() => {
    if (plier(cherche) && first) aller(first);
  }, [cherche, first]);
  useEffect(() => {
    restore();
  }, [element]);

  return (
    <Page
      titre={tc("rubriques.reglages.titre")}
      sousTitre={tc("rubriques.reglages.sousTitre")}
      large
      fixe
    >
      {/* Narrow (large text on Windows, a small window): the contents
          becomes a picker above the sections (audit A11Y-01). */}
      <div className="flex min-h-0 flex-1 gap-page @max-[640px]:flex-col @max-[640px]:gap-moyen">
        <nav
          aria-label={t("sommaire.nom")}
          className="flex min-h-0 w-55 shrink-0 flex-col gap-fin overflow-y-auto @max-[640px]:w-auto @max-[640px]:flex-row @max-[640px]:flex-wrap @max-[640px]:items-center @max-[640px]:gap-petit @max-[640px]:overflow-visible"
        >
          <div className="pb-petit @max-[640px]:pb-0">
            <ChampRecherche
              valeur={cherche}
              onChange={setCherche}
              invite={t("sommaire.chercher")}
              suggestions={visibles
                .slice(0, 3)
                .map((s) => t("sections." + s + ".nom"))}
              largeur={220}
            />
          </div>
          {trouvees.length > 0 && (
            <span className="hidden @max-[640px]:contents">
              <Selecteur
                data-search-result
                aria-label={t("sommaire.section")}
                valeur={courante}
                onChange={(v) => aller(v)}
                options={trouvees.map(({ id }) => ({
                  valeur: id,
                  libelle: t(`sections.${id}.nom`),
                }))}
                largeur={160}
              />
            </span>
          )}
          {trouvees.length === 0 && (
            <p className="px-petit py-demi text-corps text-encre-second">
              {t("sommaire.aucun")}
            </p>
          )}
          {trouvees.map(({ id, reglages }) => {
            const active = courante === id;
            return (
              <button
                key={id}
                type="button"
                data-search-result
                aria-current={active ? "true" : undefined}
                onClick={() => aller(id)}
                className={cx(
                  "focus-contour mouvement-doux flex w-full cursor-pointer flex-col items-start rounded-controle px-petit py-demi text-start @max-[640px]:hidden",
                  active ? "bg-surface-choisie" : "hover:bg-surface-effleuree",
                )}
              >
                <span
                  className={cx(
                    "text-corps",
                    active
                      ? "font-medium text-encre-titre"
                      : "text-encre-corps",
                  )}
                >
                  {t(`sections.${id}.nom`)}
                </span>
                {reglages.length === 0 ? (
                  <span
                    className={cx(
                      "max-w-full truncate text-corps text-encre-second",
                      // Windows' larger text and its one section more need
                      // 806 px of window for two lines each: below, the
                      // names alone, the rest still read (UX-MW-16).
                      os !== "macos" && "[@media(max-height:805px)]:sr-only",
                    )}
                  >
                    {/* Windows has no "Version" row under Notifications. */}
                    {os === "macos"
                      ? t(`sections.${id}.detail`)
                      : t(`sections.${id}.detailWindows`, {
                          defaultValue: t(`sections.${id}.detail`),
                        })}
                  </span>
                ) : (
                  reglages.slice(0, 3).map((r) => (
                    <span
                      key={r}
                      className="pt-fin text-corps text-encre-second"
                    >
                      {r}
                    </span>
                  ))
                )}
              </button>
            );
          })}
        </nav>
        <div
          ref={defilement}
          onScroll={surDefilement}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="flex max-w-160 flex-col gap-chapitre pr-page pb-[40vh]">
            {sections.map((id) => (
              <section
                key={id}
                aria-labelledby={`reglages-${id}`}
                ref={(el) => {
                  if (el) ancres.current.set(id, el);
                  else ancres.current.delete(id);
                }}
                className="flex flex-col gap-bloc"
              >
                <h2
                  id={`reglages-${id}`}
                  className="text-titre-section text-encre-titre"
                >
                  {t(`sections.${id}.nom`)}
                </h2>
                <div className="flex flex-col gap-large">
                  <NiveauTitres value={3}>
                    {id === "debug" ? <Debogage /> : CORPS[id]()}
                  </NiveauTitres>
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </Page>
  );
};

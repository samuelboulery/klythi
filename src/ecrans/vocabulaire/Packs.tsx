import { useCallback, useEffect, useState } from "react";
import { PixelTile } from "@/ui/PixelTile";
import { ExportTerms } from "./PackFiles";
import { plier } from "./logique";
import { useTranslation } from "react-i18next";
import { commands, type CataloguePack, type PackInfo } from "@/bindings";
import { appeler } from "@/ecrans/vocabulaire/appel";
import { Bouton, ChampRecherche, Interrupteur, Legende } from "@/ui";
import { Resultat, type Bilan } from "./Resultat";

const SOURCE = {
  included: "packs.inclus",
  imported: "packs.importeSource",
  downloaded: "packs.telechargeSource",
} as const;

/** The catalogue on klythi.app, asked once the tab opens. */
type EnLigne =
  | { etat: "attente" }
  | { etat: "panne" }
  | { etat: "pret"; offres: CataloguePack[] };

/**
 * The vocabulary packs: the trade words that come with the app, the ones
 * imported from a `.klythipack` and the ones downloaded from klythi.app. A pack's terms are matched by their
 * spellings only, after the person's own.
 */
export const Packs = ({
  surChange,
  query,
  onQuery,
}: {
  query: string;
  onQuery: (value: string) => void;
  /** The list changed: how many are on. */
  surChange: (actifs: number) => void;
}) => {
  const { t, i18n } = useTranslation("vocabulaire");
  const [packs, setPacks] = useState<PackInfo[] | null>(null);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const [enLigne, setEnLigne] = useState<EnLigne>({ etat: "attente" });
  const [enCours, setEnCours] = useState<string | null>(null);
  const anglais = i18n.language.startsWith("en");

  const recevoir = useCallback(
    (liste: PackInfo[]) => {
      setPacks(liste);
      surChange(liste.filter((p) => p.active).length);
    },
    [surChange],
  );

  useEffect(() => {
    void appeler(commands.listPacks()).then((r) => {
      if (r.ok) recevoir(r.data);
      else setBilan({ message: r.message, erreur: true });
    });
  }, [recevoir]);

  const chercher = useCallback(() => {
    setEnLigne({ etat: "attente" });
    void appeler(commands.listPackCatalogue()).then((r) =>
      setEnLigne(r.ok ? { etat: "pret", offres: r.data } : { etat: "panne" }),
    );
  }, []);

  useEffect(chercher, [chercher]);

  const telecharger = async (offre: CataloguePack) => {
    setEnCours(offre.id);
    const r = await appeler(commands.downloadPack(offre.id));
    setEnCours(null);
    const nom = anglais ? offre.name.en : offre.name.fr;
    if (!r.ok) {
      setBilan({
        message: t("packs.telechargementEchec", { nom }),
        erreur: true,
      });
      return;
    }
    setBilan({
      message: t(
        offre.state === "update" ? "packs.misAJour" : "packs.telecharge",
        { nom, version: r.data.version, count: r.data.term_count },
      ),
      erreur: false,
    });
    setEnLigne((avant) =>
      avant.etat === "pret"
        ? {
            etat: "pret",
            offres: avant.offres.map((o) =>
              o.id === offre.id ? { ...o, state: "installed" } : o,
            ),
          }
        : avant,
    );
    const liste = await appeler(commands.listPacks());
    if (liste.ok) recevoir(liste.data);
  };

  const basculer = async (pack: PackInfo) => {
    const r = await appeler(commands.setPackActive(pack.id, !pack.active));
    if (r.ok) recevoir(r.data);
    else setBilan({ message: r.message, erreur: true });
  };

  const retirer = async (pack: PackInfo) => {
    const r = await appeler(commands.removePack(pack.id));
    if (r.ok) recevoir(r.data);
    else setBilan({ message: r.message, erreur: true });
  };

  const q = plier(query);
  const title = (p: PackInfo | CataloguePack) =>
    anglais ? p.name.en : p.name.fr;
  const source = (p: PackInfo) => t(SOURCE[p.source], { count: p.term_count });
  const description = (p: CataloguePack) =>
    anglais ? p.description.en : p.description.fr;
  const online =
    enLigne.etat === "pret"
      ? enLigne.offres.filter((p) => p.state !== "installed")
      : [];
  const installed = (packs ?? []).filter((p) =>
    plier([title(p), source(p), p.version, ...p.sample].join(" ")).includes(q),
  );
  const offered = online.filter((p) =>
    plier([title(p), description(p), p.version].join(" ")).includes(q),
  );

  return (
    <div className="flex flex-col gap-large pt-demi">
      <div className="flex flex-wrap items-center justify-between gap-moyen">
        <p className="text-corps font-medium text-encre-titre">
          {t("packs.priorite")}
        </p>
        <ExportTerms report={setBilan} />
      </div>
      <Resultat bilan={bilan} />
      <ChampRecherche
        valeur={query}
        onChange={onQuery}
        invite={t("packs.chercher")}
        suggestions={[...(packs ?? []), ...online].map(title)}
      />
      {q &&
        !installed.length &&
        !offered.length &&
        enLigne.etat !== "attente" && (
          <p className="text-corps text-encre-second">
            {t("aucunResultat", { q: query })}
          </p>
        )}
      <section aria-labelledby="packs-installes">
        <Legende id="packs-installes">{t("packs.installes")}</Legende>
        <ul className="divide-y divide-arete-filet border-b border-arete-filet">
          {installed.map((pack, index) => {
            const nom = title(pack);
            return (
              <li
                key={pack.id}
                className="flex min-h-[106px] flex-wrap items-center gap-large py-large pr-serre max-ample:gap-petit"
              >
                <PixelTile seed={index} />
                <span className="flex min-w-0 flex-[1_1_170px] flex-col gap-serre wrap-anywhere">
                  <span className="text-nom font-medium text-encre-titre">
                    {nom}
                  </span>
                  <span className="text-corps text-encre-second">
                    {t("packs.version", {
                      source: source(pack),
                      version: pack.version,
                    })}
                  </span>
                  {pack.sample.length > 0 && (
                    <span className="text-corps text-encre-second">
                      {pack.sample.join(", ")}
                    </span>
                  )}
                </span>
                <div className="ml-auto flex items-center gap-moyen">
                  {pack.source !== "included" && (
                    <Bouton
                      variante="fantome"
                      onClick={() => void retirer(pack)}
                    >
                      {t("packs.retirer")}
                    </Bouton>
                  )}
                  <Interrupteur
                    data-search-result
                    actif={pack.active}
                    aria-label={t("packs.activer", { nom })}
                    onChange={() => void basculer(pack)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <section
        aria-labelledby="packs-en-ligne"
        className="flex flex-col gap-petit"
      >
        <Legende id="packs-en-ligne">{t("packs.enLigne")}</Legende>
        {enLigne.etat === "attente" && (
          <p className="text-corps text-encre-second">{t("packs.recherche")}</p>
        )}
        {enLigne.etat === "panne" && (
          <div className="flex flex-wrap items-center gap-petit">
            <p className="text-corps text-encre-second">
              {t("packs.horsLigne")}
            </p>
            <Bouton variante="fantome" onClick={chercher}>
              {t("packs.reessayer")}
            </Bouton>
          </div>
        )}
        {enLigne.etat === "pret" && !online.length && (
          <p className="text-corps text-encre-second">{t("packs.toutEstLa")}</p>
        )}
        <ul className="divide-y divide-arete-filet border-b border-arete-filet">
          {offered.map((offre, index) => {
            const nom = title(offre);
            const maj = offre.state === "update";
            return (
              <li
                key={offre.id}
                className="flex min-h-[106px] flex-wrap items-center gap-large py-large max-ample:gap-petit"
              >
                <PixelTile seed={installed.length + index} />
                <span className="flex min-w-0 flex-[1_1_185px] flex-col gap-serre wrap-anywhere">
                  <span className="text-nom font-medium text-encre-titre">
                    {nom}
                  </span>
                  <span className="text-corps text-encre-second">
                    {t(maj ? "packs.versionNeuve" : "packs.offre", {
                      count: offre.term_count,
                      version: offre.version,
                      ko: Math.max(1, Math.round(offre.size / 1024)),
                    })}
                  </span>
                  {description(offre) && (
                    <span className="text-corps text-encre-second">
                      {description(offre)}
                    </span>
                  )}
                </span>
                <Bouton
                  data-search-result
                  className="ml-auto"
                  disabled={enCours !== null}
                  aria-label={t(
                    maj ? "packs.mettreAJourNom" : "packs.telechargerNom",
                    { nom },
                  )}
                  onClick={() => void telecharger(offre)}
                >
                  {t(
                    enCours === offre.id
                      ? "packs.telechargement"
                      : maj
                        ? "packs.mettreAJour"
                        : "packs.telecharger",
                  )}
                </Bouton>
              </li>
            );
          })}
        </ul>
      </section>
      <div className="flex flex-col gap-petit text-meta text-encre-second">
        <p>{t("packs.intro")}</p>
        <p>{t("packs.fichiersAide")}</p>
        <p>{t("packs.note")}</p>
      </div>
    </div>
  );
};

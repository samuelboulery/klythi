import { useCallback, useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { commands, type CataloguePack, type PackInfo } from "@/bindings";
import { appeler } from "@/ecrans/vocabulaire/appel";
import { Bouton, Interrupteur, Legende } from "@/ui";
import { Resultat, type Bilan } from "./Resultat";

/** Two or three capitals standing for the pack. */
const sigle = (nom: string) =>
  nom
    .split(/[\s-]+/)
    .filter((m) => m.length > 2 || /^[A-Z]{2,}$/.test(m))
    .map((m) => m[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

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
}: {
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

  const importer = async () => {
    try {
      const choisi = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "Klythi", extensions: ["klythipack", "json"] }],
      });
      if (typeof choisi !== "string") return;
      const r = await appeler(commands.importPack(choisi), { fichier: true });
      if (!r.ok) {
        setBilan({
          message: t("packs.importEchec", { detail: r.message }),
          erreur: true,
        });
        return;
      }
      const nom = anglais ? r.data.name.en : r.data.name.fr;
      setBilan({
        message: t("packs.importe", { nom, count: r.data.term_count }),
        erreur: false,
      });
      const liste = await appeler(commands.listPacks());
      if (liste.ok) recevoir(liste.data);
    } catch (e) {
      console.error("pack import failed:", e);
      setBilan({
        message: t("packs.importEchec", { detail: String(e) }),
        erreur: true,
      });
    }
  };

  const partager = async () => {
    try {
      const chemin = await save({
        defaultPath: `${t("packs.nomPartage")}.klythipack`,
        filters: [{ name: "Klythi", extensions: ["klythipack"] }],
      });
      if (!chemin) return;
      const r = await appeler(
        commands.exportVocabularyPack(chemin, t("packs.nomPartage")),
      );
      setBilan(
        r.ok
          ? { message: t("packs.partage", { count: r.data }), erreur: false }
          : {
              message: t("packs.partageEchec", { detail: r.message }),
              erreur: true,
            },
      );
    } catch (e) {
      console.error("pack export failed:", e);
      setBilan({
        message: t("packs.partageEchec", { detail: String(e) }),
        erreur: true,
      });
    }
  };

  return (
    <div className="flex flex-col gap-moyen">
      <div className="flex flex-wrap items-center gap-petit">
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-fin text-corps text-encre-second">
          <p>{t("packs.intro")}</p>
          <p>{t("packs.fichiersAide")}</p>
        </div>
        <Bouton onClick={() => void importer()}>{t("packs.importer")}</Bouton>
        <Bouton onClick={() => void partager()}>{t("packs.partager")}</Bouton>
      </div>
      <Resultat bilan={bilan} />
      <section
        aria-labelledby="packs-installes"
        className="flex flex-col gap-petit"
      >
        <Legende id="packs-installes">{t("packs.installes")}</Legende>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-moyen">
          {(packs ?? []).map((pack) => {
            const nom = anglais ? pack.name.en : pack.name.fr;
            return (
              <li
                key={pack.id}
                className="surface-taillee flex items-center gap-moyen rounded-carte px-large py-moyen"
              >
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-controle bg-surface-repos text-corps font-semibold text-encre-corps"
                >
                  {sigle(nom)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-fin">
                  <span className="truncate text-corps text-encre-titre">
                    {nom}
                  </span>
                  <span className="truncate text-corps text-encre-second">
                    {pack.sample.join(", ")}
                  </span>
                  <span className="text-corps text-encre-second">
                    {t(SOURCE[pack.source], { count: pack.term_count })}
                  </span>
                </span>
                {pack.source !== "included" && (
                  <Bouton variante="fantome" onClick={() => void retirer(pack)}>
                    {t("packs.retirer")}
                  </Bouton>
                )}
                <Interrupteur
                  actif={pack.active}
                  aria-label={t("packs.activer", { nom })}
                  onChange={() => void basculer(pack)}
                />
              </li>
            );
          })}
        </ul>
      </section>
      <section
        aria-labelledby="packs-en-ligne"
        className="flex flex-col gap-petit pt-petit"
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
        {enLigne.etat === "pret" &&
          (() => {
            const offres = enLigne.offres.filter(
              (o) => o.state !== "installed",
            );
            if (offres.length === 0) {
              return (
                <p className="text-corps text-encre-second">
                  {t("packs.toutEstLa")}
                </p>
              );
            }
            return (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-moyen">
                {offres.map((offre) => {
                  const nom = anglais ? offre.name.en : offre.name.fr;
                  const description = anglais
                    ? offre.description.en
                    : offre.description.fr;
                  const maj = offre.state === "update";
                  return (
                    <li
                      key={offre.id}
                      className="surface-taillee flex flex-wrap items-center gap-moyen rounded-carte px-large py-moyen"
                    >
                      <span
                        aria-hidden="true"
                        className="grid size-9 shrink-0 place-items-center rounded-controle bg-surface-repos text-corps font-semibold text-encre-corps"
                      >
                        {sigle(nom)}
                      </span>
                      <span className="flex min-w-0 flex-[1_1_190px] flex-col gap-fin">
                        <span className="wrap-anywhere text-corps text-encre-titre">
                          {nom}
                        </span>
                        {description && (
                          <span className="wrap-anywhere text-meta text-encre-second">
                            {description}
                          </span>
                        )}
                        <span className="text-corps text-encre-second">
                          {t(maj ? "packs.versionNeuve" : "packs.offre", {
                            count: offre.term_count,
                            version: offre.version,
                            ko: Math.max(1, Math.round(offre.size / 1024)),
                          })}
                        </span>
                      </span>
                      <Bouton
                        className="ml-auto"
                        disabled={enCours !== null}
                        aria-label={t(
                          maj ? "packs.mettreAJourNom" : "packs.telechargerNom",
                          { nom },
                        )}
                        onClick={() => void telecharger(offre)}
                      >
                        {enCours === offre.id
                          ? t("packs.telechargement")
                          : t(maj ? "packs.mettreAJour" : "packs.telecharger")}
                      </Bouton>
                    </li>
                  );
                })}
              </ul>
            );
          })()}
      </section>
      <p className="text-corps text-encre-second">{t("packs.note")}</p>
    </div>
  );
};

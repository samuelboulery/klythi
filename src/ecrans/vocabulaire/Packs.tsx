import { useCallback, useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { commands, type PackInfo } from "@/bindings";
import { appeler } from "@/ecrans/modes/appel";
import { Bouton, Interrupteur } from "@/ui";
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

/**
 * The vocabulary packs: the trade words that come with the app, and the
 * ones imported from a `.klythipack`. A pack's terms are matched by their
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
      const r = await appeler(commands.importPack(choisi));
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
        <p className="min-w-0 flex-1 text-corps text-encre-second">
          {t("packs.intro")}
        </p>
        <Bouton onClick={() => void importer()}>{t("packs.importer")}</Bouton>
        <Bouton onClick={() => void partager()}>{t("packs.partager")}</Bouton>
      </div>
      <Resultat bilan={bilan} />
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
                className="grid size-9 shrink-0 place-items-center rounded-controle bg-surface-repos text-second font-semibold text-encre-corps"
              >
                {sigle(nom)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-fin">
                <span className="truncate text-corps text-encre-titre">
                  {nom}
                </span>
                <span className="truncate text-second text-encre-second">
                  {pack.sample.join(", ")}
                </span>
                <span className="text-mention text-encre-faible">
                  {t(
                    pack.source === "included"
                      ? "packs.inclus"
                      : "packs.importeSource",
                    { count: pack.term_count },
                  )}
                </span>
              </span>
              {pack.source === "imported" && (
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
      <p className="text-second text-encre-faible">{t("packs.note")}</p>
    </div>
  );
};

import { open, save } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { Bouton, Icone } from "@/ui";
import { appeler } from "./appel";
import type { Bilan } from "./Resultat";

interface Props {
  report: (bilan: Bilan) => void;
}

export function ImportPack({
  report,
  refresh,
}: Props & { refresh: () => void }) {
  const { t, i18n } = useTranslation("vocabulaire");
  const importer = async () => {
    try {
      const file = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "Klythi", extensions: ["klythipack", "json"] }],
      });
      if (typeof file !== "string") return;
      const r = await appeler(commands.importPack(file), { fichier: true });
      if (!r.ok)
        return report({
          message: t("packs.importEchec", { detail: r.message }),
          erreur: true,
        });
      const nom = i18n.language.startsWith("en")
        ? r.data.name.en
        : r.data.name.fr;
      report({
        message: t("packs.importe", { nom, count: r.data.term_count }),
        erreur: false,
      });
      refresh();
    } catch (e) {
      console.error("pack import failed:", e);
      report({
        message: t("packs.importEchec", { detail: String(e) }),
        erreur: true,
      });
    }
  };
  return (
    <Bouton
      variante="plein"
      icone={<Icone symbole="square.and.arrow.up" cote={18} />}
      onClick={() => void importer()}
    >
      {t("packs.importer")}
    </Bouton>
  );
}

/** Both routes share the native, lossless export of personal terms. */
export function ExportTerms({
  report,
  toolbar = false,
}: Props & { toolbar?: boolean }) {
  const { t } = useTranslation("vocabulaire");
  const exporter = async () => {
    try {
      const file = await save({
        defaultPath: `${t("packs.nomPartage")}.klythipack`,
        filters: [{ name: "Klythi", extensions: ["klythipack"] }],
      });
      if (!file) return;
      const r = await appeler(
        commands.exportVocabularyPack(file, t("packs.nomPartage")),
      );
      report(
        r.ok
          ? { message: t("packs.partage", { count: r.data }), erreur: false }
          : {
              message: t("packs.partageEchec", { detail: r.message }),
              erreur: true,
            },
      );
    } catch (e) {
      console.error("pack export failed:", e);
      report({
        message: t("packs.partageEchec", { detail: String(e) }),
        erreur: true,
      });
    }
  };
  return (
    <Bouton
      variante={toolbar ? "fantome" : "doux"}
      title={t("termes.exporterAide")}
      icone={
        toolbar ? (
          <Icone symbole="square.and.arrow.down" cote={18} />
        ) : undefined
      }
      onClick={() => void exporter()}
    >
      {t(toolbar ? "termes.exporter" : "packs.partager")}
    </Bouton>
  );
}

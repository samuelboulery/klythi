import { open, save } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { commands, type VocabularyFileReport } from "@/bindings";
import { appeler } from "@/ecrans/vocabulaire/appel";
import { useState } from "react";
import { Bouton } from "@/ui";
import { VocabularySheet } from "./Trame";
import type { Bilan } from "./Resultat";

const EXTENSION = "klythivocab";

/**
 * The transfer sheet: the whole vocabulary (terms, replacements, the
 * packs added and which are on) to one `.klythivocab` file, and back, to
 * keep it when changing computer. The page shows the outcome.
 */
export const Fichier = ({
  surImport,
  surBilan,
}: {
  /** The terms, rules and packs changed: read them again. */
  surImport: () => void;
  surBilan: (bilan: Bilan) => void;
}) => {
  const { t, i18n } = useTranslation("vocabulaire");

  const [visible, setVisible] = useState(false);

  /** "12 terms, 3 replacements and 1 pack", leaving out what is zero. */
  const detail = (r: VocabularyFileReport) => {
    const parties = [
      r.terms > 0 && t("fichier.termes", { count: r.terms }),
      r.replacements > 0 && t("fichier.regles", { count: r.replacements }),
      r.packs > 0 && t("fichier.packs", { count: r.packs }),
    ].filter((p): p is string => Boolean(p));
    return new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(
      parties,
    );
  };

  const echec = (cle: string, detail: string) =>
    surBilan({ message: t(cle, { detail }), erreur: true });

  const exporter = async () => {
    try {
      const chemin = await save({
        defaultPath: `${t("fichier.nom")}.${EXTENSION}`,
        filters: [{ name: "Klythi", extensions: [EXTENSION] }],
      });
      if (!chemin) return;
      const r = await appeler(commands.exportVocabulary(chemin));
      if (!r.ok) return echec("fichier.exportEchec", r.message);
      surBilan({
        message: t("fichier.exporte", {
          detail: detail(r.data) || t("fichier.termes", { count: 0 }),
        }),
        erreur: false,
      });
    } catch (e) {
      console.error("vocabulary export failed:", e);
      echec("fichier.exportEchec", String(e));
    }
  };

  const importer = async () => {
    try {
      const choisi = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "Klythi", extensions: [EXTENSION, "json"] }],
      });
      if (typeof choisi !== "string") return;
      const r = await appeler(commands.importVocabulary(choisi), {
        fichier: true,
      });
      if (!r.ok) return echec("fichier.importEchec", r.message);
      surImport();
      const ajoute = detail(r.data);
      const bilan = ajoute
        ? t("fichier.importe", { detail: ajoute })
        : t("fichier.rienDeNeuf");
      surBilan({
        message:
          r.data.ignored > 0
            ? `${bilan} ${t("fichier.ignores", { count: r.data.ignored })}`
            : bilan,
        erreur: false,
      });
    } catch (e) {
      console.error("vocabulary import failed:", e);
      echec("fichier.importEchec", String(e));
    }
  };

  return (
    <>
      <Bouton
        aria-haspopup="dialog"
        title={t("fichier.menu")}
        onClick={() => setVisible(true)}
      >
        {t("fichier.action")}
      </Bouton>
      {visible && (
        <VocabularySheet
          title={t("fichier.titre")}
          onClose={() => setVisible(false)}
        >
          <p className="text-corps text-encre-second">{t("fichier.detail")}</p>
          <div className="flex flex-wrap gap-petit pt-petit">
            <Bouton
              variante="plein"
              title={t("fichier.exporterAide")}
              onClick={() => {
                setVisible(false);
                void exporter();
              }}
            >
              {t("fichier.exporter")}
            </Bouton>
            <Bouton
              title={t("fichier.importerAide")}
              onClick={() => {
                setVisible(false);
                void importer();
              }}
            >
              {t("fichier.importer")}
            </Bouton>
          </div>
        </VocabularySheet>
      )}
    </>
  );
};

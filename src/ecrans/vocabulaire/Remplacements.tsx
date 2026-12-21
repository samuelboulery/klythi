import { useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { useSettings } from "@/hooks/useSettings";
import { Bouton, ChampTexte, Groupe } from "@/ui";
import { libelleErreur } from "@/ecrans/reglages/erreur";
import {
  MAX_REMPLACEMENTS,
  PONCTUATION_FR,
  fusionner,
  type Remplacement,
} from "@/ecrans/reglages/dictionnaire";
import { notify } from "@/stores/noticeStore";
import { avecSauts, sansSauts } from "./logique";
import { Resultat, type Bilan } from "./Resultat";

/**
 * The replacement rules (Mac: Remplacements.swift): a spoken phrase becomes
 * other text. Moved from Settings, Text.
 */
export const Remplacements = () => {
  const { t } = useTranslation("vocabulaire");
  const { t: tr } = useTranslation("reglages");
  const { settings, updateSetting, refreshSettings } = useSettings();
  const [lignes, setLignes] = useState<Remplacement[]>([]);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const reglees = settings?.text_replacements ?? [];
  const cle = JSON.stringify(reglees);

  useEffect(() => {
    setLignes((courantes) =>
      JSON.stringify(courantes.filter((r) => r.from.trim())) === cle
        ? courantes
        : reglees.map((r) => ({ from: r.from, to: r.to })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the saved rules change, keyed by `cle`
  }, [cle]);

  const enregistrer = (suite: Remplacement[]) => {
    setLignes(suite);
    void updateSetting(
      "text_replacements",
      suite.filter((r) => r.from.trim()),
    );
  };

  /**
   * The toast of rules added in one go, with its "Undo": the list as it was
   * goes back (audit UX-PE07).
   */
  const annoncer = (titre: string, avant: Remplacement[]) => {
    setBilan(null);
    notify({
      level: "info",
      title: titre,
      action: {
        label: t("annuler"),
        onClick: () => enregistrer(avant),
      },
    });
  };

  const ajouter = (nouvelles: Remplacement[]) => {
    const { regles, ecartees } = fusionner(lignes, nouvelles);
    if (regles.length > MAX_REMPLACEMENTS) {
      setBilan({
        message: t("remplacements.trop", {
          n: regles.length,
          max: MAX_REMPLACEMENTS,
        }),
        erreur: true,
      });
      return;
    }
    const avant = lignes;
    enregistrer(regles);
    annoncer(
      t("remplacements.ajoutees", {
        count: nouvelles.length - ecartees,
        ecartees,
      }),
      avant,
    );
  };

  // The system pickers, and the file itself is read and written by the
  // backend (`import_replacements`, `export_replacements`).
  const importer = async () => {
    try {
      const choisi = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "JSON, CSV", extensions: ["json", "csv", "txt"] }],
      });
      if (typeof choisi !== "string") return;
      const avant = lignes.filter((r) => r.from.trim());
      const nom = choisi.split(/[\\/]/).pop() ?? choisi;
      const r = await commands.importReplacements(choisi);
      if (r.status === "error") {
        console.error("replacements import refused:", r.error);
        setBilan({
          message: t("remplacements.import.echec", {
            nom,
            detail: libelleErreur(tr, r.error),
          }),
          erreur: true,
        });
        return;
      }
      await refreshSettings();
      annoncer(
        t("remplacements.importees", {
          count: r.data.added,
          ignorees: r.data.ignored,
        }),
        avant,
      );
    } catch (e) {
      console.error("replacements import failed:", e);
      setBilan({
        message: t("remplacements.import.echec", {
          nom: "",
          detail: String(e),
        }),
        erreur: true,
      });
    }
  };

  const exporter = async () => {
    try {
      const chemin = await save({
        defaultPath: `${t("remplacements.nomFichier")}.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!chemin) return;
      const r = await commands.exportReplacements(chemin);
      if (r.status === "error") {
        console.error("replacements export refused:", r.error);
        setBilan({
          message: t("remplacements.export.echec", {
            detail: libelleErreur(tr, r.error),
          }),
          erreur: true,
        });
        return;
      }
      setBilan({
        message: t("remplacements.exportees", { count: r.data }),
        erreur: false,
      });
    } catch (e) {
      console.error("replacements export failed:", e);
      setBilan({
        message: t("remplacements.export.echec", { detail: String(e) }),
        erreur: true,
      });
    }
  };

  const modifier = (i: number, champ: keyof Remplacement, valeur: string) =>
    setLignes((l) =>
      l.map((r, j) => (j === i ? { ...r, [champ]: valeur } : r)),
    );

  return (
    <Groupe note={t("remplacements.note", { max: MAX_REMPLACEMENTS })}>
      {/* The file and the dictated punctuation at the top: their result,
          and the toast's "Undo", stay in sight after a long list grew. */}
      <div className="flex flex-col gap-petit px-large py-moyen">
        <div className="flex flex-wrap items-center gap-petit">
          <p className="min-w-0 flex-1 text-corps text-encre-second">
            {t("remplacements.fichiersAide")}
          </p>
          <Bouton
            title={t("remplacements.ponctuationAide")}
            onClick={() => ajouter(PONCTUATION_FR)}
          >
            {t("remplacements.ponctuation")}
          </Bouton>
          <Bouton onClick={() => void importer()}>
            {t("remplacements.importer")}
          </Bouton>
          <Bouton
            disabled={lignes.length === 0}
            onClick={() => void exporter()}
          >
            {t("remplacements.exporter")}
          </Bouton>
        </div>
        <Resultat bilan={bilan} />
      </div>
      {lignes.length === 0 && (
        <p className="px-large py-moyen text-corps text-encre-second">
          {t("remplacements.aucun")}
        </p>
      )}
      {lignes.map((r, i) => (
        <div key={i} className="flex items-center gap-petit px-large py-moyen">
          <ChampTexte
            className="min-w-0 flex-1"
            placeholder={t("remplacements.dicte")}
            aria-label={t("remplacements.dicteRegle", { n: i + 1 })}
            value={r.from}
            onChange={(e) => modifier(i, "from", e.target.value)}
            onBlur={() => enregistrer(lignes)}
          />
          <span aria-hidden="true" className="text-encre-second">
            →
          </span>
          <ChampTexte
            className="min-w-0 flex-1"
            placeholder={t("remplacements.remplace")}
            aria-label={t("remplacements.remplaceRegle", { n: i + 1 })}
            value={avecSauts(r.to)}
            onChange={(e) => modifier(i, "to", sansSauts(e.target.value))}
            onBlur={() => enregistrer(lignes)}
          />
          <Bouton
            variante="icone"
            aria-label={t("remplacements.supprimer", { n: i + 1 })}
            onClick={() => enregistrer(lignes.filter((_, j) => j !== i))}
            icone={<span aria-hidden="true">−</span>}
          />
        </div>
      ))}
      <div className="px-large py-moyen">
        <Bouton
          disabled={lignes.length >= MAX_REMPLACEMENTS}
          onClick={() => setLignes((l) => [...l, { from: "", to: "" }])}
        >
          {t("remplacements.ajouter")}
        </Bouton>
      </div>
    </Groupe>
  );
};

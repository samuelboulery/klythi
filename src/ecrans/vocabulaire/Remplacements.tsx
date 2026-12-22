import { useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { useSettings } from "@/hooks/useSettings";
import { Bouton, ChampRecherche, ChampTexte, Icone } from "@/ui";
import { libelleErreur } from "@/ecrans/reglages/erreur";
import {
  MAX_REMPLACEMENTS,
  PONCTUATION_FR,
  fusionner,
  type Remplacement,
} from "@/ecrans/reglages/dictionnaire";
import { notify } from "@/stores/noticeStore";
import { WordRow } from "./Trame";
import { identifyRules, useRuleDrafts } from "./termDrafts";
import { avecSauts, sansSauts, plier } from "./logique";
import { Resultat, type Bilan } from "./Resultat";

/**
 * The replacement rules (Mac: Remplacements.swift): a spoken phrase becomes
 * other text. Moved from Settings, Text.
 */
export const Remplacements = ({
  query,
  onQuery,
}: {
  query: string;
  onQuery: (value: string) => void;
}) => {
  const { t } = useTranslation("vocabulaire");
  const { t: tr } = useTranslation("reglages");
  const { settings, updateSetting, refreshSettings, getSetting, isUpdating } =
    useSettings();
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const { selected, drafts, select, change, discard } = useRuleDrafts();
  const lignes = settings?.text_replacements ?? [];
  const rules = identifyRules(lignes);
  const saving = isUpdating("text_replacements");
  const enregistrer = async (suite: Remplacement[]) => {
    await updateSetting("text_replacements", suite);
    // The settings store rolls back a refused update and reports the error.
    const committed = getSetting("text_replacements") ?? [];
    return (
      suite.length === committed.length &&
      committed.every(
        (rule, i) => rule.from === suite[i].from && rule.to === suite[i].to,
      )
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
        onClick: () => void enregistrer(avant),
      },
    });
  };

  const ajouter = async (nouvelles: Remplacement[]) => {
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
    if (!(await enregistrer(regles))) return;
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

  if (selected !== undefined) {
    const draft = drafts.get(selected);
    const index = rules.findIndex((r) => r.id === selected);
    const actual = rules[index];
    const original = draft?.original ?? actual ?? null;
    const fields = draft?.fields ?? original ?? { from: "", to: "" };
    const conflict = selected !== null && !actual;
    const atLimit = selected === null && lignes.length >= MAX_REMPLACEMENTS;
    const blocked = conflict || saving || !fields.from.trim() || atLimit;
    const close = () => discard(selected, draft);
    const submit = async () => {
      if (blocked) return;
      const rule = { from: fields.from.trim(), to: fields.to };
      const next =
        index < 0
          ? [...lignes, rule]
          : lignes.map((r, i) => (index === i ? rule : r));
      if (await enregistrer(next)) close();
    };
    return (
      <form
        className="flex flex-col gap-5"
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="flex flex-col gap-petit text-corps font-medium text-encre-titre">
          {t("remplacements.dicte")}
          <ChampTexte
            autoFocus
            readOnly={conflict || saving}
            className="bg-surface-taillee! px-moyen font-normal"
            value={fields.from}
            onChange={(e) =>
              change(original, { ...fields, from: e.target.value })
            }
          />
        </label>
        <label className="flex flex-col gap-petit text-corps font-medium text-encre-titre">
          {t("remplacements.texte")}
          <ChampTexte
            readOnly={conflict || saving}
            className="bg-surface-taillee! px-moyen font-normal"
            value={avecSauts(fields.to)}
            onChange={(e) =>
              change(original, { ...fields, to: sansSauts(e.target.value) })
            }
          />
        </label>
        <p className="text-meta text-encre-second">
          {t("remplacements.note", { max: MAX_REMPLACEMENTS })}
        </p>
        {(conflict || atLimit) && (
          <p role="alert" className="text-corps text-erreur">
            {conflict
              ? t("remplacements.conflit")
              : t("remplacements.trop", {
                  n: lignes.length + 1,
                  max: MAX_REMPLACEMENTS,
                })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-petit">
          <Bouton variante="plein" type="submit" disabled={blocked}>
            {t("fiche.valider")}
          </Bouton>
          <Bouton disabled={saving} onClick={close}>
            {t("fiche.annuler")}
          </Bouton>
          {index >= 0 && !conflict && (
            <Bouton
              variante="fantome"
              className="text-erreur!"
              data-destructive
              disabled={saving}
              onClick={async () => {
                if (await enregistrer(lignes.filter((_, i) => i !== index)))
                  close();
              }}
            >
              {t("fiche.retirer")}
            </Bouton>
          )}
        </div>
      </form>
    );
  }
  const visible = rules.filter((rule) =>
    plier([rule.from, avecSauts(rule.to)].join(" ")).includes(plier(query)),
  );
  const missing = [...drafts.keys()].filter(
    (key): key is string => key !== null && !rules.some((r) => r.id === key),
  );
  return (
    <div className="flex flex-col gap-moyen">
      <div className="flex flex-wrap items-center gap-demi [&>button]:px-petit">
        <Bouton
          variante="fantome"
          icone={<Icone symbole="doc.text" cote={18} />}
          title={t("remplacements.fichiersAide")}
          onClick={() => void importer()}
        >
          {t("remplacements.importer")}
        </Bouton>
        <Bouton
          variante="fantome"
          icone={<Icone symbole="square.and.arrow.down" cote={18} />}
          disabled={!lignes.length}
          title={t("remplacements.fichiersAide")}
          onClick={() => void exporter()}
        >
          {t("remplacements.exporter")}
        </Bouton>
        <Bouton
          variante="fantome"
          icone={<Icone symbole="plus" cote={14} />}
          disabled={saving}
          title={t("remplacements.ponctuationAide")}
          onClick={() => void ajouter(PONCTUATION_FR)}
        >
          {t("remplacements.ponctuation")}
        </Bouton>
      </div>
      <Resultat bilan={bilan} />
      {missing.map((key) => (
        <Bouton key={key} onClick={() => select(key)}>
          <span className="truncate">
            {t("fiche.reprendre", { forme: drafts.get(key)?.original?.from })}
          </span>
        </Bouton>
      ))}
      <ChampRecherche
        invite={t("remplacements.chercher")}
        suggestions={lignes.map((r) => r.from)}
        valeur={query}
        onChange={onQuery}
      />
      {visible.length ? (
        <ul className="mb-petit">
          {visible.map((r, index) => (
            <WordRow
              key={r.id}
              rowKey={r.id}
              tileIndex={index}
              title={r.from}
              draft={drafts.has(r.id)}
              detail={t("remplacements.resultat", { texte: avecSauts(r.to) })}
              onClick={() => select(r.id)}
            />
          ))}
        </ul>
      ) : (
        <p role="status" className="py-page text-corps text-encre-second">
          {query ? t("aucunResultat", { q: query }) : t("remplacements.aucun")}
        </p>
      )}
      <div className="flex flex-col gap-petit text-meta text-encre-second">
        <p>{t("remplacements.intro")}</p>
        <p>{t("remplacements.fichiersAide")}</p>
        <p>{t("remplacements.note", { max: MAX_REMPLACEMENTS })}</p>
      </div>
    </div>
  );
};

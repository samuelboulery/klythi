import { useTranslation } from "react-i18next";
import { attributLigne, useNavigation } from "@/app/navigation";
import type { Mode } from "@/bindings";
import { useOsType } from "@/hooks/useOsType";
import { nomMode } from "@/lib/nomsLivres";
import { libelleRaccourci } from "@/lib/utils/keyboard";
import { Bouton, Icone } from "@/ui";
import { useBrouillons } from "./brouillons";
import { IconeMode } from "./IconeMode";
import { MAX_MODES, resume } from "./logique";

interface LigneModeProps {
  mode: Mode;
  actif: boolean;
  index: number;
  total: number;
  nomApp: (id: string) => string;
  deplacer: (pas: -1 | 1, bouton: HTMLButtonElement) => void;
  dupliquer: () => void;
  supprimer: () => void;
}

export const LigneMode = ({
  mode,
  actif,
  index,
  total,
  nomApp,
  deplacer,
  dupliquer,
  supprimer,
}: LigneModeProps) => {
  const { t, i18n } = useTranslation("modes");
  const mac = useOsType() === "macos";
  const ouvrir = useNavigation((s) => s.ouvrir);
  const modifie = useBrouillons((s) => mode.id in s.brouillons);
  const nom = nomMode(mode.name);
  const sousTitre = resume(
    { ...mode, name: nom },
    {
      traitement: t(`traitements.${mode.processing ?? "raw"}.libelle`),
      aucuneApp: t("liste.aucuneApp"),
      nomApp,
    },
  );
  const raccourci =
    mode.shortcut && libelleRaccourci(mode.shortcut, mac, i18n.language);
  return (
    <div className="group @container mouvement-vif flex min-h-[66px] flex-wrap items-center gap-x-moyen transition-colors hover:bg-fond/85 focus-within:bg-fond/85">
      <button
        type="button"
        {...attributLigne(mode.id)}
        aria-current={actif || undefined}
        onClick={() => ouvrir(mode.id)}
        className="focus-contour flex min-h-[65px] min-w-0 flex-1 cursor-pointer items-center gap-large rounded-ligne px-demi py-petit text-left @max-[440px]:basis-full @max-[440px]:gap-moyen"
      >
        <span className="sr-only">{t("liste.prefixe")} </span>
        <IconeMode icone={mode.icon ?? "mic"} teinte={mode.tint ?? "blue"} />
        <span className="flex min-w-0 flex-1 flex-col gap-serre">
          <span className="flex flex-wrap items-center gap-x-moyen">
            <span
              title={nom}
              className="truncate text-nom font-medium text-encre-titre group-hover:text-accent group-focus-within:text-accent"
            >
              {nom}
            </span>
            {actif && (
              <span className="inline-flex items-center gap-demi text-meta font-medium text-succes">
                <span aria-hidden className="size-1.5 rounded-full bg-succes" />
                {t("liste.parDefaut")}
              </span>
            )}
            {modifie && (
              <span className="text-meta text-encre-second">
                {t("liste.nonEnregistre")}
              </span>
            )}
          </span>
          <span
            title={sousTitre}
            className="truncate text-meta text-encre-second"
          >
            {sousTitre}
          </span>
        </span>
        {raccourci && (
          <kbd className="max-w-[36%] rounded-touche border border-arete-controle px-demi py-fin text-center font-mono text-legende wrap-anywhere text-encre-second @max-[520px]:sr-only">
            {raccourci}
          </kbd>
        )}
      </button>
      <div
        role="group"
        aria-label={nom}
        className="actions-ligne mouvement-vif flex shrink-0 gap-serre transition-opacity @max-[440px]:ml-[54px]"
      >
        <Bouton
          variante="icone"
          aria-label={t("actions.monter")}
          title={t("actions.monter")}
          disabled={index === 0}
          onClick={(e) => deplacer(-1, e.currentTarget)}
          icone={<Icone symbole="arrow.up" cote={16} />}
        />
        <Bouton
          variante="icone"
          aria-label={t("actions.descendre")}
          title={t("actions.descendre")}
          disabled={index === total - 1}
          onClick={(e) => deplacer(1, e.currentTarget)}
          icone={<Icone symbole="arrow.down" cote={16} />}
        />
        <Bouton
          variante="icone"
          aria-label={t("actions.dupliquer")}
          title={t("actions.dupliquer")}
          disabled={total >= MAX_MODES}
          onClick={dupliquer}
          icone={<Icone symbole="doc.on.doc" cote={16} />}
        />
        <Bouton
          variante="icone"
          aria-label={t("actions.supprimer")}
          title={t("actions.supprimer")}
          disabled={total <= 1}
          onClick={supprimer}
          icone={<Icone symbole="trash" cote={16} />}
        />
      </div>
    </div>
  );
};

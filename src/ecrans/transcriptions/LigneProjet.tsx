import { Stamp } from "@/ui/Stamp";
import { platform } from "@tauri-apps/plugin-os";
import { useTranslation } from "react-i18next";
import { attributLigne } from "@/app/navigation";
import type { LibraryItem } from "@/bindings";
import { Etiquette, Icone, LigneListe, Menu, type ElementMenu } from "@/ui";
import { motsDe, pastilles } from "./logique";
import { duree } from "@/lib/duree";
import { titreProjet } from "@/lib/nomsLivres";

/**
 * Subtitle of a row: date and duration. Source name, words and favorites
 * are in the project itself (UI audit RA3: five facts a row was too many).
 */
export const sousTitre = (p: LibraryItem, langue: string) => {
  const date = new Intl.DateTimeFormat(langue, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(p.modified_at));
  return p.duration_secs != null
    ? `${date} · ${duree(p.duration_secs, langue)}`
    : date;
};

export { motsDe };

/** One project of the library: a button (Space opens it) and its menu. */
export const LigneProjet = ({
  projet,
  langueParDefaut,
  tagsConnus,
  surOuvrir,
  surRenommer,
  surNouvelleEtiquette,
  surBasculerTag,
  surReveler,
  surCorbeille,
}: {
  projet: LibraryItem;
  /** The language files are transcribed in: a row says its own only when it differs. */
  langueParDefaut: string | null;
  tagsConnus: string[];
  surOuvrir: () => void;
  surRenommer: () => void;
  surNouvelleEtiquette: () => void;
  surBasculerTag: (tag: string) => void;
  surReveler: () => void;
  surCorbeille: () => void;
}) => {
  const { t, i18n } = useTranslation("transcriptions");
  const langue = new Intl.DisplayNames([i18n.language], { type: "language" });
  const nomLangue = (() => {
    try {
      return langue.of(projet.language) ?? projet.language;
    } catch {
      return projet.language;
    }
  })();
  const autreLangue =
    projet.language !== "" &&
    langueParDefaut !== null &&
    projet.language.split("-")[0] !== langueParDefaut.split("-")[0];
  const elements: ElementMenu[] = [
    { libelle: t("menu.ouvrir"), action: surOuvrir },
    { libelle: t("menu.renommer"), action: surRenommer },
    ...tagsConnus.map((tag) => ({
      libelle: tag,
      action: () => surBasculerTag(tag),
      icone: projet.tags.includes(tag) ? (
        <Icone symbole="checkmark" cote={12} />
      ) : (
        <span className="w-3" />
      ),
    })),
    { libelle: t("etiquettes.nouvelle"), action: surNouvelleEtiquette },
    {
      libelle: t("menu.reveler", {
        gestionnaire: platform() === "macos" ? "Finder" : t("explorateur"),
      }),
      action: surReveler,
      desactive: !projet.source_name,
    },
    { libelle: t("menu.corbeille"), action: surCorbeille },
  ];
  return (
    <LigneListe
      data-search-result
      onClick={surOuvrir}
      {...attributLigne(projet.id)}
      actionsVisibles
      actions={
        <Menu
          titre={t("menu.actions", { titre: titreProjet(projet.title) })}
          icone={<Icone symbole="ellipsis" cote={19} />}
          elements={elements}
          alignement="droite"
        />
      }
    >
      <Stamp id={projet.id} />
      <span className="flex min-w-0 flex-1 flex-col gap-fin">
        <span className="truncate text-nom font-medium text-encre-titre">
          {titreProjet(projet.title)}
        </span>
        <span className="truncate text-meta text-encre-second">
          {sousTitre(projet, i18n.language)}
        </span>
      </span>
      <span className="flex min-w-0 gap-demi max-ample:sr-only">
        {autreLangue && <Etiquette>{nomLangue}</Etiquette>}
        {pastilles(projet.tags).map((tag) => (
          <Etiquette key={tag} className="max-w-30 truncate">
            {tag}
          </Etiquette>
        ))}
      </span>
      <span className="flex w-7 shrink-0 justify-center">
        {" "}
        {/* A favorite reads by its shape, not by its color alone (COU-03). */}
        {projet.favorites > 0 ? (
          <>
            <Icone
              symbole="star"
              plein
              cote={17}
              className="shrink-0 text-accent"
            />
            <span className="sr-only">{t("filtres.favoris")}</span>
          </>
        ) : null}
      </span>
      <span className="w-controle shrink-0" aria-hidden="true" />
    </LigneListe>
  );
};

import { useTranslation } from "react-i18next";
import type { Dictation } from "@/bindings";
import { Bouton, LigneListe } from "@/ui";
import { nomMode } from "@/lib/nomsLivres";
import { duree } from "@/lib/duree";
import { motsDe } from "./liste";
import { Icone } from "@/ui/icones/Icone";

/** Reserve the two action targets so the excerpt does not move on hover. */
export const LigneDictee = ({
  entree,
  heure,
  copiee = false,
  surOuvrir,
  surCopier,
  surSupprimer,
}: {
  entree: Dictation;
  heure: string;
  /** Just copied: the button says so for a moment (audit U10). */
  copiee?: boolean;
  surOuvrir: () => void;
  surCopier: () => void;
  surSupprimer: () => void;
}) => {
  const { t, i18n } = useTranslation("dictees");
  return (
    <LigneListe
      data-search-result
      uneLigne
      onClick={surOuvrir}
      actionsVisibles={copiee}
      actions={
        <>
          <Bouton
            variante="icone"
            aria-label={t(copiee ? "ligne.copiee" : "ligne.copier", {
              heure,
            })}
            title={t("ligne.copierAide")}
            onClick={surCopier}
            icone={
              copiee ? (
                <Icone symbole="checkmark" cote={18} />
              ) : (
                <Icone symbole="doc.on.doc" cote={18} />
              )
            }
          />
          <Bouton
            variante="icone"
            aria-label={t("ligne.supprimer", { heure })}
            title={t("ligne.supprimerAide")}
            onClick={surSupprimer}
            icone={<Icone symbole="trash" cote={18} />}
          />
        </>
      }
    >
      <span className="shrink-0 text-corps text-encre-second tabular-nums">
        {heure}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-fin">
        <span className="truncate text-nom font-medium text-encre-corps group-hover:text-accent">
          {entree.text}
        </span>
        <span className="truncate text-meta text-encre-second">
          {entree.app_name && <>{entree.app_name} · </>}
          {entree.mode_name && <>{nomMode(entree.mode_name)} · </>}
          {entree.audio_ms !== null && entree.audio_ms >= 1000 && (
            <>{duree(Math.round(entree.audio_ms / 1000), i18n.language)} · </>
          )}
          {t("derniere.mots", { count: motsDe(entree.text) })}
        </span>
      </span>
      <span
        aria-hidden="true"
        className="w-[calc(2*var(--spacing-controle)+var(--spacing-petit))] shrink-0"
      />
    </LigneListe>
  );
};

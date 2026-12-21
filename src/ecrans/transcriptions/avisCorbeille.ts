import i18n from "@/i18n";
import { commands, type ProjectKind } from "@/bindings";
import { notify } from "@/stores/noticeStore";
import { appeler } from "./appel";

/** Puts a project back by its id: the trash names its files its own way. */
const annuler = async (id: string) => {
  const corbeille = await appeler(commands.listTrashedProjects());
  if (!corbeille.ok) return corbeille;
  const trouve = corbeille.data.find(
    (e) => e.item?.id.toLowerCase() === id.toLowerCase(),
  );
  // Already restored from the trash itself: nothing left to undo.
  if (!trouve) return { ok: true } as const;
  return appeler(commands.restoreProject(trouve.file));
};

/**
 * Says that a meeting or a transcription went to the trash, with its "Undo":
 * the trash is reversible, so nothing is asked before (audit F9, as in
 * Dictées). It outlives the screen that deleted: `surRestaure` only spares a
 * list still shown the wait for the library's own change.
 */
export const direMisEnCorbeille = (
  id: string,
  genre: ProjectKind,
  surRestaure: () => void,
) =>
  notify({
    level: "info",
    title: i18n.t(`transcriptions:corbeille.mis.${genre}`),
    action: {
      label: i18n.t("transcriptions:corbeille.annulerMis"),
      onClick: () =>
        void annuler(id).then((r) => {
          if (r.ok) surRestaure();
          else
            notify({
              title: i18n.t("transcriptions:corbeille.annulerEchec"),
              explanation: r.message,
            });
        }),
    },
  });

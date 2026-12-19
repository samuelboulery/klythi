import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import { commands, events } from "@/bindings";
import { useConfirmation } from "@/ui";

/** Where Klythi's icon is once the window is closed. */
type Icone = "barreMenus" | "zoneNotification" | "dock" | "pastille";

/**
 * The first close of the main window that leaves Klythi running: Rust holds
 * the window and sends `CloseExplanation`; this says where Klythi stays, and
 * "Fermer la fenêtre" closes it through `close_main_window`, which keeps the
 * answer so it is not asked again. "Annuler" keeps the window open.
 */
export const useAvisFermeture = () => {
  const { t } = useTranslation("commun");
  const { demander, dialogue } = useConfirmation();
  const [icone, setIcone] = useState<Icone | null>(null);

  useEffect(() => {
    const ecoute = events.closeExplanation.listen(({ payload }) => {
      const mac = type() === "macos";
      setIcone(
        payload.tray
          ? mac
            ? "barreMenus"
            : "zoneNotification"
          : mac
            ? "dock"
            : "pastille",
      );
    });
    return () => {
      void ecoute.then((f) => f());
    };
  }, []);

  useEffect(() => {
    if (!icone) return;
    setIcone(null);
    demander({
      titre: t("fermeture.titre"),
      texte: t(`fermeture.${icone}`),
      libelle: t("fermeture.fermer"),
      annuler: t("fermeture.annuler"),
      action: () => {
        commands
          .closeMainWindow()
          .then((r) => {
            if (r.status === "error")
              console.error("close_main_window failed:", r.error);
          })
          .catch((e: unknown) => console.error("close_main_window threw:", e));
      },
    });
  }, [icone, demander, t]);

  return dialogue;
};

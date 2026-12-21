import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { useMiseAJour } from "@/app/useMiseAJour";
import { useOsType } from "@/hooks/useOsType";
import { Bandeau, Bouton, Groupe, Interrupteur, Rangee } from "@/ui";
import { Erreur } from "../BandeauErreur";
import { libelleErreur } from "../erreur";
import { useKlythi } from "../useKlythi";

/**
 * What Klythi announces in the system's notification centre while its
 * window is not in front (`system_notifications.rs`), and a test.
 */
export const Notifications = () => {
  const { t } = useTranslation("reglages");
  const os = useOsType();
  const maj = useMiseAJour();
  const { reglages, erreur, modifier } = useKlythi();
  const [echec, setEchec] = useState<string | null>(null);
  if (!reglages) return <Erreur erreur={erreur} />;
  const n = reglages.notifications;

  const essayer = async () => {
    try {
      const r = await commands.sendTestNotification();
      if (r.status === "error") setEchec(libelleErreur(t, r.error));
      else setEchec(null);
    } catch (e) {
      console.error("send_test_notification failed:", e);
      setEchec(libelleErreur(t, String(e)));
    }
  };

  return (
    <>
      <Erreur erreur={erreur} />
      {echec && <Bandeau message={echec} />}
      <Groupe intro={t("notifications.aide")}>
        {/* Only where Klythi updates itself: the Store's package never
            finds a version. */}
        {maj?.supported && (
          <Rangee
            libelle={t("notifications.majs")}
            aide={t("notifications.majsAide")}
          >
            <Interrupteur
              actif={n.updates}
              onChange={(v) =>
                void modifier((s) => {
                  s.notifications.updates = v;
                })
              }
            />
          </Rangee>
        )}
        <Rangee
          libelle={t("notifications.reunions")}
          aide={t("notifications.reunionsAide")}
        >
          <Interrupteur
            actif={n.meetings}
            onChange={(v) =>
              void modifier((s) => {
                s.notifications.meetings = v;
              })
            }
          />
        </Rangee>
        <Rangee
          libelle={t("notifications.fichiers")}
          aide={t("notifications.fichiersAide")}
        >
          <Interrupteur
            actif={n.files}
            onChange={(v) =>
              void modifier((s) => {
                s.notifications.files = v;
              })
            }
          />
        </Rangee>
        <Rangee
          libelle={t("notifications.essaiLibelle")}
          aide={
            os === "macos"
              ? t("notifications.essaiAideMac")
              : t("notifications.essaiAideWindows")
          }
        >
          <Bouton onClick={() => void essayer()}>
            {t("notifications.essai")}
          </Bouton>
        </Rangee>
      </Groupe>
    </>
  );
};

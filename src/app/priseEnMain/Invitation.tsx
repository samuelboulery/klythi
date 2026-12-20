import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Bandeau, Bouton, Icone } from "@/ui";
import { invitationAMontrer, noterInvitation, usePriseEnMain } from "./memoire";

/**
 * For those who installed Klythi before the getting-started: offered once,
 * from the shortcut on, since the permissions and a model are already there.
 */
export const Invitation = () => {
  const { t } = useTranslation("accueil");
  const [visible, setVisible] = useState(invitationAMontrer);
  const ouvrir = usePriseEnMain((s) => s.ouvrir);
  if (!visible) return null;
  const repondre = (commencer: boolean) => {
    noterInvitation();
    setVisible(false);
    if (commencer) ouvrir("raccourci");
  };
  return (
    <div className="px-page pt-moyen">
      <Bandeau
        ton="info"
        icone={<Icone symbole="waveform" cote={14} />}
        message={`${t("invitation.titre")}. ${t("invitation.texte")}`}
        actions={
          <>
            <Bouton variante="fantome" onClick={() => repondre(false)}>
              {t("invitation.nonMerci")}
            </Bouton>
            <Bouton onClick={() => repondre(true)}>
              {t("invitation.commencer")}
            </Bouton>
          </>
        }
      />
    </div>
  );
};

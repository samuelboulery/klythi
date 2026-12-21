import { useTranslation } from "react-i18next";
import { useTitreFenetre } from "@/lib/titreFenetre";
import { useModelStore } from "@/stores/modelStore";
import { Bouton } from "@/ui";
import { BarreTitre } from "./BarreTitre";
import { ChoixLangue } from "./ChoixLangue";
import { useNavigation } from "./navigation";
import { ChoixModele, useChoixModele } from "./priseEnMain/ChoixModele";
import { Fond } from "./Shell";

/**
 * Under the simulated backend this step only shows when asked for
 * (`?premiermodele`), so that every other test opens on the app.
 */
export const premierModeleDemande = (): boolean =>
  !__MOCK__ || new URLSearchParams(location.search).has("premiermodele");

/** A model is chosen, or one is downloading: dictation will work. */
export const useModeleEnRoute = () => {
  const courant = useModelStore((s) => s.currentModel);
  const telechargements = useModelStore((s) => s.downloadingModels);
  return courant !== "" || Object.keys(telechargements).length > 0;
};

/**
 * Shown at launch while no transcription model is chosen, after the welcome
 * or the permissions: nothing can be dictated or transcribed without one, and
 * a meeting recorded meanwhile would wait. Offers the models recommended for
 * the spoken language; a download goes on once the app is open.
 */
export const PremierModele = ({ onTerminer }: { onTerminer: () => void }) => {
  const { t } = useTranslation("accueil");
  useTitreFenetre(t("relanceModele.titre"));
  const aller = useNavigation((s) => s.aller);
  const enRoute = useModeleEnRoute();
  const choix = useChoixModele();

  return (
    <div className="relative isolate flex h-screen cursor-default select-none overflow-hidden text-corps text-encre-corps">
      <Fond />
      <BarreTitre />
      <main className="relative flex min-w-0 flex-1 overflow-y-auto pt-titre">
        <div className="m-auto flex w-full max-w-140 flex-col gap-page px-page py-bloc animate-ecran">
          <header className="flex flex-col gap-serre">
            <div className="flex items-center justify-between gap-moyen">
              <p className="text-legende uppercase text-encre-second">
                {t("relanceModele.legende")}
              </p>
              <ChoixLangue largeur={120} />
            </div>
            <h1 className="text-titre-page text-encre-titre">
              {t("relanceModele.titre")}
            </h1>
            <p className="text-chapeau text-encre-second">
              {t("relanceModele.texte")}
            </p>
          </header>
          <ChoixModele choisi={choix.id} onChoisir={choix.setSelection} />
          <p className="text-corps text-encre-second">
            {t("relanceModele.note")}
          </p>
          <div className="flex items-center justify-between gap-moyen">
            <Bouton
              variante="fantome"
              onClick={() => {
                aller("modeles");
                onTerminer();
              }}
            >
              {t("relanceModele.tous")}
            </Bouton>
            <div className="flex items-center gap-petit">
              {!enRoute && (
                <Bouton variante="fantome" onClick={onTerminer}>
                  {t("pied.passer")}
                </Bouton>
              )}
              <Bouton
                variante="plein"
                disabled={!choix.choisi}
                onClick={() => {
                  void choix.valider();
                  onTerminer();
                }}
              >
                {choix.aTelecharger
                  ? t("pied.telechargerContinuer")
                  : t("pied.continuer")}
              </Bouton>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

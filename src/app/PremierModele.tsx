import { useTranslation } from "react-i18next";
import { useSettings } from "@/hooks/useSettings";
import { Modele, recommande, SYSTEME } from "@/ecrans/modeles/Transcription";
import { useModelStore } from "@/stores/modelStore";
import { Bandeau, Bouton, Groupe } from "@/ui";
import { BarreTitre } from "./BarreTitre";
import { ChoixLangue } from "./ChoixLangue";
import { useNavigation } from "./navigation";
import { Fond } from "./Shell";

/** Models offered at once; the others are in Models. */
const PROPOSES = 3;

/**
 * Under the simulated backend this step only shows when asked for
 * (`?premiermodele`), so that every other test opens on the app.
 */
export const premierModeleDemande = (): boolean =>
  !import.meta.env.VITE_MOCK ||
  new URLSearchParams(location.search).has("premiermodele");

/**
 * Shown at launch while no transcription model is chosen, after the welcome
 * or the permissions: nothing can be dictated or transcribed without one, and
 * a meeting recorded meanwhile would wait. Offers the models recommended for
 * the spoken language; a download goes on once the app is open.
 */
export const PremierModele = ({ onTerminer }: { onTerminer: () => void }) => {
  const { t, i18n } = useTranslation("reglages");
  const { settings } = useSettings();
  const choisie = settings?.selected_language;
  const langue = !choisie || choisie === "auto" ? i18n.language : choisie;
  const models = useModelStore((s) => s.models);
  const courant = useModelStore((s) => s.currentModel);
  const telechargements = useModelStore((s) => s.downloadingModels);
  const erreur = useModelStore((s) => s.error);
  const aller = useNavigation((s) => s.aller);

  // The macOS one first where it exists (nothing to download), then the
  // recommended ones, then the rest of the catalog.
  const rang = (m: (typeof models)[number]) =>
    m.id === SYSTEME ? 2 : recommande(m, langue) ? 1 : 0;
  const proposes = [...models]
    .filter((m) => !m.is_custom)
    .sort((a, b) => rang(b) - rang(a))
    .slice(0, PROPOSES);

  const enRoute = courant !== "" || Object.keys(telechargements).length > 0;

  return (
    <div className="relative isolate flex h-screen cursor-default select-none overflow-hidden text-corps text-encre-corps">
      <Fond />
      <BarreTitre />
      <main className="relative flex min-w-0 flex-1 overflow-y-auto pt-titre">
        <div className="m-auto flex w-full max-w-[560px] flex-col gap-page px-page py-bloc animate-ecran">
          <header className="flex flex-col gap-serre">
            <div className="flex items-center justify-between gap-moyen">
              <p className="text-legende uppercase text-encre-faible">
                {t("accueil.modele.legende")}
              </p>
              <ChoixLangue largeur={120} />
            </div>
            <h1 className="text-titre-page text-encre-titre">
              {t("accueil.modele.titre")}
            </h1>
            <p className="text-corps leading-[19px] text-encre-second">
              {t("accueil.modele.texte")}
            </p>
          </header>
          {erreur && <Bandeau message={erreur} />}
          <Groupe
            titre={t("accueil.modele.conseilles")}
            note={t("accueil.modele.note")}
          >
            {proposes.map((m) => (
              <Modele
                key={m.id}
                info={m}
                courant={m.id === courant}
                conseille={recommande(m, langue)}
              />
            ))}
          </Groupe>
          <div className="flex items-center justify-between gap-moyen">
            <Bouton
              variante="fantome"
              onClick={() => {
                aller("modeles");
                onTerminer();
              }}
            >
              {t("accueil.modele.tous")}
            </Bouton>
            <div className="flex items-center gap-petit">
              {!enRoute && (
                <Bouton variante="fantome" onClick={onTerminer}>
                  {t("accueil.modele.plusTard")}
                </Bouton>
              )}
              <Bouton variante="plein" disabled={!enRoute} onClick={onTerminer}>
                {t("accueil.modele.continuer")}
              </Bouton>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

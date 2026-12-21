import { useTranslation } from "react-i18next";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { ColorTheme } from "@/bindings";
import { appliquerTheme } from "@/lib/theme";
import { ChoixLangue } from "@/app/ChoixLangue";
import { useOsType } from "@/hooks/useOsType";
import { ZOOMS } from "@/lib/zoom";
import { cx, Groupe, Legende, Rangee, Selecteur } from "@/ui";
import { Erreur } from "../BandeauErreur";
import { useKlythi } from "../useKlythi";
import { Icone } from "@/ui/icones/Icone";

/** The themes as the section lists them, family by family. */
const FAMILLES: { id: string; themes: ColorTheme[] }[] = [
  { id: "systeme", themes: ["systeme"] },
  {
    id: "sombres",
    themes: ["obsidienne", "nuit", "ardoise", "aubergine", "lagune"],
  },
  { id: "clairs", themes: ["porcelaine", "sauge", "glycine", "lin", "brume"] },
  { id: "contraste", themes: ["contraste-sombre", "contraste-clair"] },
];

/**
 * A window in miniature, drawn by the theme's own tokens: `data-theme` on
 * the span scopes them, whatever theme the app wears around it.
 */
const Miniature = ({ theme }: { theme: Exclude<ColorTheme, "systeme"> }) => (
  <span
    data-theme={theme}
    className="relative block h-full flex-1 overflow-hidden bg-fond-obsidienne"
  >
    <span className="absolute inset-x-petit top-petit bottom-[-1px] flex flex-col gap-serre rounded-t-controle p-petit surface-taillee">
      <span className="h-1 w-3/5 rounded-full bg-encre-titre" />
      <span className="h-1 w-2/5 rounded-full bg-encre-second" />
      <span className="mt-auto h-[10px] w-7 rounded-full bg-accent-plein" />
    </span>
  </span>
);

/**
 * Language and appearance: the interface language, then the color theme of
 * every window. Only colors change.
 */
export const Apparence = () => {
  const { t, i18n } = useTranslation("reglages");
  const os = useOsType();
  const pourcent = new Intl.NumberFormat(i18n.language, { style: "percent" });
  const { reglages, erreur, modifier } = useKlythi();
  if (!reglages) return <Erreur erreur={erreur} />;

  const choisir = (theme: ColorTheme) => {
    appliquerTheme(theme);
    void modifier((s) => {
      s.theme = theme;
    });
  };

  return (
    <>
      <Erreur erreur={erreur} />
      <Groupe>
        <Rangee
          libelle={t("apparence.langue.libelle")}
          aide={t(
            os === "macos"
              ? "apparence.langue.aide"
              : "apparence.langue.aideWindows",
          )}
        >
          <ChoixLangue />
        </Rangee>
        <Rangee
          libelle={t("apparence.taille.libelle")}
          aide={t(
            os === "macos"
              ? "apparence.taille.aide"
              : "apparence.taille.aideWindows",
          )}
        >
          <Selecteur
            valeur={String(reglages.zoom)}
            onChange={(v) => {
              const zoom = Number(v);
              // At once, before the backend confirms it, as the theme.
              getCurrentWebview()
                .setZoom(zoom / 100)
                .catch((e) => console.error("set_webview_zoom failed:", e));
              void modifier((s) => {
                s.zoom = zoom;
              });
            }}
            options={ZOOMS.map((z) => ({
              valeur: String(z),
              libelle: pourcent.format(z / 100),
            }))}
            largeur={120}
          />
        </Rangee>
      </Groupe>
      <div
        role="radiogroup"
        aria-label={t("apparence.theme")}
        className="flex flex-col gap-large"
      >
        {FAMILLES.map((f) => (
          <div key={f.id} className="flex flex-col gap-petit">
            <Legende>{t(`apparence.familles.${f.id}`)}</Legende>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-petit">
              {f.themes.map((theme) => {
                const choisi = reglages.theme === theme;
                return (
                  <label
                    key={theme}
                    className="group relative flex cursor-pointer flex-col gap-demi"
                  >
                    <input
                      type="radio"
                      name="theme"
                      value={theme}
                      checked={choisi}
                      onChange={() => choisir(theme)}
                      className="peer absolute inset-0 z-10 m-0 cursor-pointer appearance-none opacity-0"
                    />
                    <span
                      className={cx(
                        "mouvement-doux relative flex h-14 overflow-hidden rounded-ligne border peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-obsidienne peer-focus-visible:outline-solid",
                        choisi
                          ? "border-accent-obsidienne shadow-[inset_0_0_0_1px_var(--color-accent-obsidienne)]"
                          : "border-arete-controle group-hover:border-arete-survol",
                      )}
                    >
                      {theme === "systeme" ? (
                        <>
                          <Miniature theme="obsidienne" />
                          <Miniature theme="porcelaine" />
                        </>
                      ) : (
                        <Miniature theme={theme} />
                      )}
                      {choisi && (
                        <span className="absolute top-serre right-serre grid size-4 place-items-center rounded-full bg-accent-plein text-blanc">
                          <Icone symbole="checkmark" cote={11} epaisseur={3} />
                        </span>
                      )}
                    </span>
                    <span
                      className={cx(
                        "text-corps",
                        choisi
                          ? "font-medium text-encre-titre"
                          : "text-encre-corps",
                      )}
                    >
                      {t(`apparence.themes.${theme}`)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="text-corps text-encre-second">
        {os === "windows"
          ? `${t("apparence.note")} ${t("apparence.noteWindows")}`
          : t("apparence.note")}
      </p>
    </>
  );
};

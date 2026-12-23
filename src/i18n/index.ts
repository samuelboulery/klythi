import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { listen } from "@tauri-apps/api/event";
import { locale } from "@tauri-apps/plugin-os";
import { LANGUAGE_METADATA } from "./languages";
import { commands } from "@/bindings";
import {
  getLanguageDirection,
  updateDocumentDirection,
  updateDocumentLanguage,
} from "@/lib/utils/rtl";

export const DEFAULT_LANGUAGE = "fr";

/** The screens not yet rewritten read this one; new screens have their own. */
export const LEGACY_NAMESPACE = "translation";

/**
 * One file per section of the app, so that each screen is written in its own:
 * src/i18n/locales/{lang}/{namespace}.json. Use it with
 * `useTranslation("dictees")`.
 */
export const NAMESPACES = [
  "commun",
  "accesRapide",
  "dictees",
  "modes",
  "transcriptions",
  "reunions",
  "vocabulaire",
  "reglages",
  "modeles",
  "fenetres",
  "accueil",
] as const;
export type Namespace = (typeof NAMESPACES)[number];

export type LocaleModules = Record<
  string,
  { default: Record<string, unknown> }
>;
type Resources = Record<string, Record<string, Record<string, unknown>>>;

/** `./locales/{lang}/{namespace}.json` modules, by language then namespace. */
export const parLangue = (modules: LocaleModules): Resources => {
  const resources: Resources = {};
  for (const [path, module] of Object.entries(modules)) {
    const [, lang, namespace] =
      path.match(/\.\/locales\/([^/]+)\/([^/]+)\.json$/) ?? [];
    if (lang && namespace) {
      (resources[lang] ??= {})[namespace] = module.default;
    }
  }
  return resources;
};

// Only what the small windows (HUD, pastille, carnet, panneau) read: their
// own texts, the shared ones, the notices (legacy namespace) and the
// meeting errors of the pastille. The main window adds every other
// namespace with `./tout` before its first render (audit PERF13).
const resources = parLangue(
  import.meta.glob<{ default: Record<string, unknown> }>(
    "./locales/*/{commun,fenetres,reunions,translation}.json",
    { eager: true },
  ),
);

export const SUPPORTED_LANGUAGES = Object.keys(resources)
  .map((code) => {
    const meta = LANGUAGE_METADATA[code];
    if (!meta) {
      console.warn(`Missing metadata for locale "${code}" in languages.ts`);
      return { code, name: code, nativeName: code, priority: undefined };
    }
    return {
      code,
      name: meta.name,
      nativeName: meta.nativeName,
      priority: meta.priority,
    };
  })
  .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));

export type SupportedLanguageCode = string;

/** "en-GB" and "en_US" are English; an unknown language is not supported. */
export const getSupportedLanguage = (
  langCode: string | null | undefined,
): SupportedLanguageCode | null => {
  if (!langCode) return null;
  const language = langCode.toLowerCase().split(/[-_]/)[0];
  return SUPPORTED_LANGUAGES.find((l) => l.code === language)?.code ?? null;
};

void i18n.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  ns: [LEGACY_NAMESPACE, ...NAMESPACES],
  defaultNS: LEGACY_NAMESPACE,
  interpolation: {
    escapeValue: false, // React already escapes values
  },
  react: {
    useSuspense: false,
  },
});

// Sync language from app settings
export const syncLanguageFromSettings = async () => {
  try {
    const result = await commands.getAppSettings();
    if (result.status === "ok" && result.data.app_language) {
      const supported = getSupportedLanguage(result.data.app_language);
      if (supported && supported !== i18n.language) {
        await i18n.changeLanguage(supported);
      }
    } else {
      // Fall back to system locale detection if no saved preference
      const systemLocale = await locale();
      const supported = getSupportedLanguage(systemLocale);
      if (supported && supported !== i18n.language) {
        await i18n.changeLanguage(supported);
      }
    }
  } catch (e) {
    console.warn("Failed to sync language from settings:", e);
  }
};

// Run language sync on init
void syncLanguageFromSettings();

/**
 * Changes the interface language and keeps it: this window at once, then
 * the settings, the tray and every other window (Rust's `settings-changed`).
 */
export const changerLangue = async (code: SupportedLanguageCode) => {
  await i18n.changeLanguage(code);
  const r = await commands.changeAppLanguageSetting(code);
  if (r.status === "error") console.error("app_language refused:", r.error);
};

// Another window changed the language: this one follows.
listen<{ setting?: string }>("settings-changed", (event) => {
  if (event.payload?.setting === "app_language")
    void syncLanguageFromSettings();
}).catch((e) => console.warn("settings-changed listener failed:", e));

// Listen for language changes to update HTML dir and lang attributes
i18n.on("languageChanged", (lng) => {
  const dir = getLanguageDirection(lng);
  updateDocumentDirection(dir);
  updateDocumentLanguage(lng);
});

// Re-export RTL utilities for convenience
export { getLanguageDirection, isRTLLanguage } from "@/lib/utils/rtl";

export default i18n;

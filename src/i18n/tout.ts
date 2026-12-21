// Every namespace, for the main window and the gallery: src/i18n/index.ts
// loads only those the small windows read. A namespace is a file, nothing
// to register. Imported after "./index", synchronously, before any render.
import i18n, { parLangue } from "./index";

const toutes = parLangue(
  import.meta.glob<{ default: Record<string, unknown> }>("./locales/*/*.json", {
    eager: true,
  }),
);
for (const [langue, espaces] of Object.entries(toutes))
  for (const [espace, textes] of Object.entries(espaces))
    if (!i18n.hasResourceBundle(langue, espace))
      i18n.addResourceBundle(langue, espace, textes);

export default i18n;

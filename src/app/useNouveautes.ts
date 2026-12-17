import { useEffect } from "react";
import { useOsType } from "@/hooks/useOsType";
import { useSettings } from "@/hooks/useSettings";
import { NOTES } from "./notesVersion.gen";
import type { NoteVersion } from "./notesVersion";

/**
 * What changed in Klythi, one note per release, oldest first. Written in
 * notes-version/<date>/ and turned into `notesVersion.gen.ts` by
 * `node scripts/notes-version.mjs`, which also writes the site's page.
 */
export const NOUVEAUTES = NOTES;

/** The site's page of every release, in the interface's language. */
export const pageNouveautes = (langue: string) =>
  langue.startsWith("en")
    ? "https://klythi.app/nouveautes/en/"
    : "https://klythi.app/nouveautes/";

/**
 * Where the user stopped reading, kept in Handy's
 * `whats_new_last_seen_version` as `nouveautes:<id>`. Any other value (an
 * install from before the news) reads as nothing read.
 */
const MARQUE = "nouveautes:";

const lu = (valeur: string | undefined): number => {
  if (!valeur?.startsWith(MARQUE)) return 0;
  const n = Number(valeur.slice(MARQUE.length));
  return Number.isInteger(n) ? n : 0;
};

const dernier = () => NOUVEAUTES.reduce((m, n) => Math.max(m, n.id), 0);

/** At most this many at once: the older ones are dropped, not stacked. */
const AU_PLUS = 3;

/**
 * The news not read yet on this system, newest first, while the user keeps
 * "Montrer les nouveautés" on. They show once: `lire` marks everything as
 * read. `revoir` shows the last ones again, from Settings, About.
 */
export const useNouveautes = () => {
  const { settings, updateSetting } = useSettings();
  const systeme = useOsType();
  const depuis = lu(settings?.whats_new_last_seen_version);
  const actif = settings?.show_whats_new_on_update ?? false;
  const aLire = NOUVEAUTES.filter(
    (n) =>
      n.id > depuis && (!n.systemes || n.systemes.some((s) => s === systeme)),
  )
    .reverse()
    .slice(0, AU_PLUS);
  return {
    entrees: settings && actif ? aLire : ([] as NoteVersion[]),
    lire: () =>
      void updateSetting("whats_new_last_seen_version", MARQUE + dernier()),
    revoir: () =>
      void updateSetting(
        "whats_new_last_seen_version",
        MARQUE + Math.max(dernier() - AU_PLUS, 0),
      ),
  };
};

/**
 * A first launch has nothing new to tell: everything up to this build is
 * marked as read, unless a choice is already stored (a later launch that
 * shows the first-run screen again, such as macOS asking for permissions
 * after an update).
 */
// Once per run: the first-run screens can mount more than once.
let premierLancementTraite = false;

export const useNouveautesPremierLancement = (premierLancement: boolean) => {
  const { settings, updateSetting } = useSettings();
  const valeur = settings?.whats_new_last_seen_version;
  const charge = !!settings;
  useEffect(() => {
    if (!premierLancement || premierLancementTraite || !charge) return;
    premierLancementTraite = true;
    if (!valeur?.startsWith(MARQUE))
      void updateSetting("whats_new_last_seen_version", MARQUE + dernier());
  }, [premierLancement, charge, valeur, updateSetting]);
};

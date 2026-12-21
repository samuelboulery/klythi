// Klythi's own update on the simulated backend. Off macOS nothing shows
// (`supported: false`). `?plateforme=macos` reads "up to date" once checked;
// `&maj=disponible` starts with a newer version waiting. On Windows the
// install is the Store's package; `?installation=nsis` the NSIS installer
// of the GitHub betas, which never updates itself.
import type { UpdateState } from "@/bindings";

const parametres = () =>
  typeof location === "undefined"
    ? new URLSearchParams()
    : new URLSearchParams(location.search);

let etat: UpdateState | null = null;

export const lireMiseAJour = (): UpdateState => {
  if (!etat) {
    const p = parametres();
    etat = {
      supported: p.get("plateforme") === "macos",
      store_package:
        p.get("plateforme") !== "macos" && p.get("installation") !== "nsis",
      current_version: "1.0.0-beta.12",
      phase:
        p.get("maj") === "disponible"
          ? { phase: "available", version: "1.0.0-beta.13" }
          : { phase: "idle" },
    };
  }
  return etat;
};

export const rechercherMiseAJour = (): UpdateState => {
  const courant = lireMiseAJour();
  etat = {
    ...courant,
    phase:
      parametres().get("maj") === "disponible"
        ? { phase: "available", version: "1.0.0-beta.13" }
        : { phase: "up_to_date" },
  };
  return etat;
};

import { createContext, useContext } from "react";

/** Settings and model lists share the same open layout, also at narrow widths. */
const Preferences = createContext(false);
export const PreferenceList = Preferences.Provider;
export const usePreferenceList = () => useContext(Preferences);

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { useOsType } from "@/hooks/useOsType";
import {
  CAPTURE_ATTRIBUTE,
  libelleRaccourci,
  getKeyName,
  isBareKey,
  MODIFIERS,
  normalizeKey,
  onCaptureLeft,
  modificateursPossibles,
} from "@/lib/utils/keyboard";
import { Bouton, Touches } from "@/ui";
import { appeler } from "./appel";

/**
 * Records a global shortcut in Handy's binding format ("ctrl+alt+m"), as the
 * Mac's EnregistreurCombinaison does: click, press the combination, Escape
 * gives up. The app's own shortcuts are suspended while it listens, so the
 * combination reaches this window. Rust decides whether it is allowed.
 */
export const EnregistreurRaccourci = ({
  valeur,
  onChange,
  onErreur,
  nom,
}: {
  valeur: string | null;
  onChange: (valeur: string | null) => void;
  onErreur: (message: string) => void;
  /** Accessible name of the recording button. */
  nom: string;
}) => {
  const { t, i18n } = useTranslation("modes");
  const os = useOsType();
  const [ecoute, setEcoute] = useState(false);
  const rappels = useRef({ onChange, onErreur });
  rappels.current = { onChange, onErreur };
  const refus = useRef("");
  refus.current = t("commun:raccourcis.sansModificateur", {
    modificateurs: modificateursPossibles(os === "macos", i18n.language),
  });

  useEffect(() => {
    if (!ecoute) return;
    let suspendu = false;
    let actif = true;
    void appeler(commands.suspendAllBindings()).then((r) => {
      if (r.ok) suspendu = true;
      else rappels.current.onErreur(r.message);
      if (!actif && suspendu) void commands.resumeAllBindings();
    });
    const surTouche = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setEcoute(false);
      const touche = normalizeKey(getKeyName(e, os));
      if (MODIFIERS.includes(touche)) return;
      const modificateurs = [
        e.ctrlKey && "ctrl",
        e.altKey && (os === "macos" ? "option" : "alt"),
        e.shiftKey && "shift",
        e.metaKey && (os === "macos" ? "command" : "super"),
      ].filter((m): m is string => typeof m === "string");
      setEcoute(false);
      const saisi = [...modificateurs, touche].join("+");
      if (isBareKey(saisi)) return rappels.current.onErreur(refus.current);
      rappels.current.onChange(saisi);
    };
    window.addEventListener("keydown", surTouche, true);
    const quitter = onCaptureLeft(() => setEcoute(false));
    return () => {
      actif = false;
      quitter();
      window.removeEventListener("keydown", surTouche, true);
      if (suspendu) {
        void appeler(commands.resumeAllBindings()).then((r) => {
          if (!r.ok) rappels.current.onErreur(r.message);
        });
      }
    };
  }, [ecoute, os]);

  const touches = valeur
    ? (libelleRaccourci(valeur, os === "macos", i18n.language) ?? "")
    : "";
  const visible = ecoute
    ? t("raccourci.ecoute")
    : valeur
      ? touches
      : t("raccourci.definir");

  return (
    <>
      <Bouton
        // The visible words stay in the name (WCAG 2.5.3): "Raccourci :
        // Définir le raccourci", "Raccourci : Ctrl+Alt+M".
        aria-label={`${nom} : ${visible}`}
        aria-pressed={ecoute}
        onClick={() => setEcoute((e) => !e)}
        className="min-w-24"
        {...{ [CAPTURE_ATTRIBUTE]: ecoute ? "" : undefined }}
      >
        {ecoute ? (
          t("raccourci.ecoute")
        ) : valeur ? (
          <Touches libelle={touches} />
        ) : (
          t("raccourci.definir")
        )}
      </Bouton>
      {valeur && !ecoute && (
        <Bouton onClick={() => onChange(null)}>{t("raccourci.effacer")}</Bouton>
      )}
    </>
  );
};

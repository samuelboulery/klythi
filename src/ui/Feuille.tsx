import { useEffect, useRef, type ReactNode } from "react";
import { NiveauTitres } from "./niveau";

/**
 * A sheet over the window, on the native `<dialog>`: focus is trapped and
 * Escape closes. Mounted only while open. The Mac's detail of a dictation
 * and the news are sheets; `Dialogue` (one question, one filled button) is
 * for a decision. A sheet's "Fermer" is a soft button, never a filled one.
 * Closed, it gives the focus back to what opened it (WCAG 2.4.3): unmounted,
 * the dialog is gone before the browser could.
 */
export const Feuille = ({
  idTitre,
  onFermer,
  large = false,
  trame = false,
  children,
}: {
  /** Id of the heading inside `children`, the sheet's accessible name. */
  idTitre: string;
  onFermer: () => void;
  /** 640 px wide, scrolling, its content sets its own margins (the news). */
  large?: boolean;
  /** Vocabulary trial and transfer: wider inset and a blurred backdrop. */
  trame?: boolean;
  children: ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogue = ref.current;
    const declencheur =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (dialogue && !dialogue.open) {
      dialogue.showModal();
      dialogue.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    }
    return () => {
      dialogue?.close();
      if (declencheur?.isConnected) declencheur.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitre}
      onCancel={(e) => {
        e.preventDefault();
        onFermer();
      }}
      className={
        trame
          ? "surface-taillee m-auto max-h-[calc(100vh-var(--spacing-chapitre))] w-[min(510px,calc(100vw-var(--spacing-chapitre)))] overflow-y-auto rounded-carte p-page text-encre-corps shadow-flottant backdrop:bg-voile backdrop:backdrop-blur-sm open:animate-flottant"
          : large
            ? "surface-taillee m-auto max-h-[calc(100vh-var(--spacing-chapitre))] w-[min(640px,calc(100vw-var(--spacing-chapitre)))] overflow-y-auto rounded-carte text-encre-corps shadow-flottant backdrop:bg-voile open:animate-flottant"
            : "surface-taillee m-auto w-[min(460px,calc(100vw-var(--spacing-chapitre)))] rounded-carte p-page text-encre-corps shadow-flottant backdrop:bg-voile open:animate-flottant"
      }
    >
      <NiveauTitres value={3}>{children}</NiveauTitres>
    </dialog>
  );
};

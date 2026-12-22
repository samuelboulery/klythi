import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@/app/navigation";
import { noticeDisplay } from "@/lib/notices";
import {
  type LocalLevel,
  type LocalNotice,
  useNoticeStore,
} from "@/stores/noticeStore";
import { Bouton, DetailTechnique, Icone } from "@/ui";

// Longer than a usual toast: a notice can carry a raw error worth reading.
const TOAST_MS = 8000;

interface NoticeRowProps {
  level: LocalLevel;
  title: string;
  explanation?: string;
  detail?: string | null;
  /** The detail is for the user (file names): shown plain, not folded. */
  detailLisible?: boolean;
  action?: LocalNotice["action"];
  onDismiss: () => void;
}

const NoticeRow: React.FC<NoticeRowProps> = ({
  level,
  title,
  explanation,
  detail,
  detailLisible,
  action,
  onDismiss,
}) => {
  const { t } = useTranslation();
  // No red in the art direction: the glyph tells an error from a warning,
  // and a check says a click did what it said.
  return (
    <div className="flex items-start gap-petit px-moyen py-petit">
      <Icone
        symbole={
          level === "error"
            ? "xmark.circle"
            : level === "info"
              ? "checkmark"
              : "exclamationmark.triangle"
        }
        cote={14}
        className="mt-fin text-encre-titre"
      />
      <div className="flex min-w-0 flex-1 select-text flex-col gap-fin break-words">
        <p className="font-medium text-encre-titre">{title}</p>
        {explanation && <p>{explanation}</p>}
        {action && (
          <Bouton
            variante="fantome"
            onClick={action.onClick}
            className="self-start px-0 underline underline-offset-2"
          >
            {action.label}
          </Bouton>
        )}
        {/* Rust's English comes last and folded: the explanation is what
            the user reads (audit ET8). */}
        {detail &&
          (detailLisible ? (
            <p className="text-encre-second">{detail}</p>
          ) : (
            <DetailTechnique texte={detail} />
          ))}
      </div>
      <Bouton
        variante="icone"
        aria-label={t("common.close")}
        title={t("common.close")}
        onClick={onDismiss}
        icone={<Icone symbole="xmark" cote={12} />}
      />
    </div>
  );
};

const NoticeCard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const toasts = useNoticeStore((s) => s.toasts);
  const panelOpen = useNoticeStore((s) => s.panelOpen);
  const footerShown = useNoticeStore((s) => s.footerShown);
  const hide = useNoticeStore((s) => s.hide);
  const [hovered, setHovered] = useState(false);
  // Keyboard focus inside holds the card like the pointer does, and goes
  // back where it came from when the card closes (audit U14).
  const [focused, setFocused] = useState(false);
  const focusBack = useRef<HTMLElement | null>(null);

  // `toasts` changes with every new notice, which restarts the time.
  useEffect(() => {
    if (panelOpen || hovered || focused) return;
    const timer = setTimeout(hide, TOAST_MS);
    return () => clearTimeout(timer);
  }, [panelOpen, hovered, focused, toasts, hide]);

  useEffect(
    () => () => {
      const back = focusBack.current;
      const lost =
        document.activeElement === null ||
        document.activeElement === document.body;
      if (back?.isConnected && lost) back.focus();
    },
    [],
  );

  // Only the open list closes this way. A toast ends by itself, and dialogs
  // and shortcut capture have their own use for Escape.
  useEffect(() => {
    if (!panelOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (!(event.target as Element).closest("[data-notices]")) hide();
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [panelOpen, hide]);

  // Onboarding has no footer, and its Continue button is where the card
  // would be, so there it sits below the window's top bar.
  const position = footerShown ? "bottom-9" : "top-14";

  // A modal dialog makes everything outside it inert and draws over it: the
  // card goes inside the one on top, and into the top layer above it.
  const modal = useTopModal();
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = card.current;
    if (!el || typeof el.showPopover !== "function") return;
    el.showPopover();
    return () => {
      if (el.isConnected && el.matches(":popover-open")) el.hidePopover();
    };
  }, [modal]);

  return createPortal(
    <div
      ref={card}
      // React 18's types don't know the attribute yet.
      {...{ popover: "manual" }}
      data-notices
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(event) => {
        setFocused(true);
        const from = event.relatedTarget;
        if (from instanceof HTMLElement && !card.current?.contains(from))
          focusBack.current = from;
      }}
      onBlur={(event) => {
        if (!card.current?.contains(event.relatedTarget as Node | null))
          setFocused(false);
      }}
      className={`surface-taillee fixed inset-auto ${position} end-4 z-notice m-0 max-h-[60vh] w-80 overflow-y-auto rounded-carte p-0 text-corps text-encre-corps shadow-flottant motion-safe:animate-flottant [&>*+*]:border-t [&>*+*]:border-arete-filet`}
    >
      {children}
    </div>,
    modal ?? document.body,
    modal ? "modal" : "page",
  );
};

/** The modal `<dialog>` on top, if one is open. It follows dialogs opening
 * and closing while the card is shown. */
const useTopModal = (): HTMLDialogElement | null => {
  const [modal, setModal] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    const read = () => {
      const open = [
        ...document.querySelectorAll<HTMLDialogElement>("dialog[open]"),
      ].filter((dialog) => dialog.matches(":modal"));
      setModal(open[open.length - 1] ?? null);
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => observer.disconnect();
  }, []);
  return modal;
};

/**
 * The only place messages are drawn. It's mounted outside the app's screens, so
 * it also works during onboarding, and a toast opens into the panel in place:
 * they're this one card, showing some notices or all of them.
 */
export const NoticePanel: React.FC = () => {
  const { t } = useTranslation();
  const notices = useNoticeStore((s) => s.notices);
  const local = useNoticeStore((s) => s.local);
  const toasts = useNoticeStore((s) => s.toasts);
  const panelOpen = useNoticeStore((s) => s.panelOpen);
  const dismiss = useNoticeStore((s) => s.dismiss);
  const clearLocal = useNoticeStore((s) => s.clearLocal);
  const hide = useNoticeStore((s) => s.hide);

  const isShown = (id: string) => panelOpen || toasts.includes(id);
  const rows: (NoticeRowProps & { id: string })[] = [
    ...local
      .filter((notice) => isShown(notice.id))
      .map(({ id, level, title, explanation, detail, action }) => ({
        id,
        level,
        title,
        explanation,
        detail,
        action: action && {
          label: action.label,
          onClick: () => {
            clearLocal(id);
            action.onClick();
          },
        },
        onDismiss: () => clearLocal(id),
      })),
    ...notices
      .filter((notice) => isShown(notice.source))
      .map((notice) => {
        const {
          title,
          explanation,
          rubrique,
          element,
          commande,
          detailLisible,
        } = noticeDisplay(notice.code);
        return {
          id: notice.source,
          level: notice.level,
          title: t(title),
          explanation: explanation?.(t),
          detail: notice.detail,
          detailLisible,
          action: commande
            ? {
                label: t(commande.libelle),
                onClick: () => {
                  void commande.executer().catch((e: unknown) => {
                    console.error("notice action failed:", e);
                  });
                },
              }
            : rubrique && {
                label: t("errors.ouvrirRubrique", {
                  rubrique: t(`rubriques.${rubrique}.titre`, { ns: "commun" }),
                }),
                onClick: () => {
                  useNavigation.getState().aller(rubrique, element);
                  hide();
                },
              },
          onDismiss: () => dismiss(notice),
        };
      }),
  ];

  return (
    <>
      {/* Always mounted: a screen reader only announces changes to a live
          region that was already there. New toasts only: the open list is
          content to move through, not to read out. */}
      <div role="status" aria-atomic="true" className="sr-only">
        {rows
          .filter(({ id }) => toasts.includes(id))
          .flatMap(({ title, explanation }) => [title, explanation])
          .filter(Boolean)
          .map((line, index) => (
            <p key={index}>{line}</p>
          ))}
      </div>
      {rows.length > 0 && (
        <NoticeCard>
          {rows.map(({ id, ...row }) => (
            <NoticeRow key={id} {...row} />
          ))}
        </NoticeCard>
      )}
    </>
  );
};

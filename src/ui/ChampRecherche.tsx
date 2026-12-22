import {
  useCallback,
  useEffect,
  useRef,
  useId,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useOsType } from "@/hooks/useOsType";
import { CAPTURE_ATTRIBUTE, isComposingKeyEvent } from "@/lib/utils/keyboard";
import { Touches } from "./Touche";
import { cx } from "./cx";
import { useTranslation } from "react-i18next";
import { Icone } from "./icones/Icone";

export interface ChampRechercheProps {
  valeur: string;
  onChange: (valeur: string) => void;
  /** Placeholder, also the accessible name. Defaults to "Rechercher". */
  invite?: string;
  /** Width in px. */
  largeur?: number;
  /** List searches opt into the window shortcut and suggestions. */
  suggestions?: string[];
  /** Last completed server-side query. Prevent focusing stale rows on Enter. */
  loadedSearch?: string | null;
  onSubmit?: (value: string) => void;
  action?: ReactNode;
  inputRef?: RefObject<HTMLInputElement | null>;
  invalidMessage?: string;
}

/**
 * Search field of a screen. It sits in the page, never in the title bar.
 * The magnifier identifies it even when filled. The input draws the focus
 * ring around the whole box.
 */
export const ChampRecherche = ({
  valeur,
  onChange,
  invite,
  largeur,
  suggestions,
  loadedSearch,
  onSubmit,
  action,
  inputRef,
  invalidMessage,
}: ChampRechercheProps) => {
  const { t } = useTranslation("commun");
  const nom = invite ?? t("recherche.invite");
  const mac = useOsType() === "macos";
  const localRef = useRef<HTMLInputElement>(null);
  const input = inputRef ?? localRef;
  const pending = useRef(false);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listSearch = suggestions !== undefined;
  const options =
    open && !valeur && !invalidMessage
      ? [...new Set(suggestions)].filter(Boolean).slice(0, 3)
      : [];
  const visible = options.length > 0;
  const current = options[active];

  useEffect(() => {
    if (!listSearch) return;
    function find(e: KeyboardEvent) {
      if (
        e.key.toLowerCase() !== "f" ||
        e.altKey ||
        e.shiftKey ||
        e.metaKey !== mac ||
        e.ctrlKey === mac ||
        e.defaultPrevented ||
        isComposingKeyEvent(e) ||
        document.querySelector(
          'dialog[open], [role="menu"], [' + CAPTURE_ATTRIBUTE + "]",
        )
      )
        return;
      e.preventDefault();
      input.current?.focus();
      input.current?.select();
      setOpen(true);
    }
    window.addEventListener("keydown", find);
    return () => window.removeEventListener("keydown", find);
  }, [mac, listSearch, input]);

  const focusFirst = useCallback(() => {
    const field = input.current;
    if (document.activeElement !== field) return;
    pending.current = false;
    const matches = field
      ?.closest("main")
      ?.querySelectorAll<HTMLElement>("[data-search-result]");
    Array.from(matches ?? [])
      .find((el) => el.getClientRects().length)
      ?.focus();
  }, [input]);
  useEffect(() => {
    if (pending.current && loadedSearch === valeur.trim()) focusFirst();
  }, [loadedSearch, valeur, focusFirst]);
  const close = () => {
    setOpen(false);
    setActive(-1);
    pending.current = false;
  };
  const change = (value: string) => {
    close();
    onChange(value);
  };
  const choose = (value: string) => {
    change(value);
    onSubmit?.(value);
  };
  const submit = () => {
    if (current) return choose(current);
    if (!valeur.trim()) {
      setOpen(true);
      return;
    }
    close();
    if (onSubmit) onSubmit(valeur.trim());
    else if (loadedSearch === undefined || loadedSearch === valeur.trim())
      focusFirst();
    else pending.current = true;
  };

  return (
    <div
      style={{ width: largeur ?? "100%" }}
      className="@container relative min-w-30 max-w-full shrink"
    >
      <div className="mouvement-doux flex h-recherche items-center gap-petit rounded-controle border border-arete-controle bg-fond pl-moyen transition-colors hover:border-arete-survol has-[input:focus]:bg-surface-survol has-[input:focus]:outline-2 has-[input:focus]:outline-offset-1 has-[input:focus]:outline-accent has-[input:focus]:outline-solid">
        <Icone
          symbole="magnifyingglass"
          cote={18}
          className="shrink-0 text-encre-second"
        />
        <input
          type="search"
          // A search is no prose: macOS would lay its correction over the list.
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          ref={input}
          value={valeur}
          autoComplete="off"
          aria-keyshortcuts={
            listSearch ? (mac ? "Meta+F" : "Control+F") : undefined
          }
          aria-controls={visible ? id : undefined}
          aria-activedescendant={current ? id + "-" + active : undefined}
          aria-autocomplete={listSearch ? "list" : undefined}
          aria-invalid={invalidMessage ? true : undefined}
          aria-describedby={
            invalidMessage
              ? id + "-error"
              : listSearch
                ? id + "-help"
                : undefined
          }
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (isComposingKeyEvent(e.nativeEvent)) return;
            if (e.key === "Escape" && (valeur || visible)) {
              e.preventDefault();
              e.stopPropagation();
              change("");
            } else if (
              visible &&
              (e.key === "ArrowDown" || e.key === "ArrowUp")
            ) {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive(
                active < 0 && step < 0
                  ? options.length - 1
                  : (active + step + options.length) % options.length,
              );
            } else if (listSearch && e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={nom}
          aria-label={nom}
          className={cx(
            "h-full min-w-0 flex-1 bg-transparent text-corps text-encre-titre outline-none placeholder:text-encre-second [&::-webkit-search-cancel-button]:hidden",
            listSearch && !valeur && !action && "@[340px]:pr-18",
          )}
        />
        {valeur ? (
          <button
            type="button"
            onClick={() => {
              input.current?.focus();
              change("");
            }}
            aria-label={t("recherche.effacer")}
            className="focus-contour grid size-controle shrink-0 cursor-pointer place-items-center rounded-controle text-encre-second hover:text-encre-titre"
          >
            <Icone symbole="xmark.circle" cote={18} />
          </button>
        ) : listSearch && !action ? (
          <span className="pointer-events-none absolute right-petit hidden @[340px]:inline-flex">
            <Touches compacte libelle={mac ? "⌘F" : "Ctrl+F"} />
          </span>
        ) : (
          <span className="w-petit" />
        )}
        {action}
      </div>
      {listSearch && (
        <span id={id + "-help"} className="sr-only">
          {t(onSubmit ? "recherche.question" : "recherche.aide")}
        </span>
      )}
      {invalidMessage && (
        <p
          role="alert"
          id={id + "-error"}
          className="pt-demi text-corps text-encre-titre"
        >
          {invalidMessage}
        </p>
      )}
      {visible && (
        <div
          role="listbox"
          aria-label={t("recherche.suggestions")}
          id={id}
          className="absolute inset-x-0 top-full z-menu mt-demi rounded-carte border border-arete-controle bg-surface-taillee p-petit shadow-flottant"
        >
          <p
            aria-hidden="true"
            className="px-petit py-demi text-legende uppercase text-encre-second"
          >
            {t("recherche.suggestions")}
          </p>
          {options.map((option, i) => (
            <div
              key={option}
              id={id + "-" + i}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(option)}
              className={cx(
                "flex min-h-controle cursor-pointer items-center rounded-controle px-petit text-corps text-encre-titre hover:bg-surface-effleuree",
                i === active && "bg-nav-active text-accent",
              )}
            >
              <span className="truncate">{option}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

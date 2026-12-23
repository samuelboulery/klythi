/**
 * Keyboard utility functions for handling keyboard events
 */

import type { KeyboardEvent as ReactKeyboardEvent } from "react";

export type OSType = "macos" | "windows" | "linux" | "unknown";

/** IME boundary keydowns can have isComposing=false while keyCode is still 229. */
export const isComposingKeyEvent = (
  event: Pick<KeyboardEvent, "isComposing" | "keyCode">,
): boolean => event.isComposing || event.keyCode === 229;

const keepSpace = (e: ReactKeyboardEvent<HTMLElement>) => {
  if (e.key === " ") e.preventDefault();
};

/** Spread on shortcut controls so a Space in the shortcut doesn't click them. */
export const spaceDoesNotClick = { onKeyDown: keepSpace, onKeyUp: keepSpace };

// Shortcut parsers require compact tokens; keep display labels separate.
const COMPOUND_KEY_DISPLAY: Record<string, string> = {
  capslock: "Caps Lock",
  numlock: "Num Lock",
  pageup: "Page Up",
  pagedown: "Page Down",
  printscreen: "Print Screen",
  scrolllock: "Scroll Lock",
};

/**
 * Extract a consistent key name from a KeyboardEvent
 * This function provides cross-platform keyboard event handling
 * and returns key names appropriate for the target operating system
 */
export const getKeyName = (
  e: KeyboardEvent,
  osType: OSType = "unknown",
): string => {
  // Handle special cases first
  if (e.code) {
    const code = e.code;

    // Handle function keys (F1-F24)
    if (code.match(/^F\d+$/)) {
      return code.toLowerCase(); // F1, F2, ..., F14, F15, etc.
    }

    // Handle regular letter keys (KeyA -> a)
    if (code.match(/^Key[A-Z]$/)) {
      return code.replace("Key", "").toLowerCase();
    }

    // Handle digit keys (Digit0 -> 0)
    if (code.match(/^Digit\d$/)) {
      return code.replace("Digit", "");
    }

    // Handle numpad digit keys (Numpad0 -> numpad 0)
    if (code.match(/^Numpad\d$/)) {
      return code.replace("Numpad", "numpad ").toLowerCase();
    }

    // Handle modifier keys - OS-specific naming
    const getModifierName = (baseModifier: string): string => {
      switch (baseModifier) {
        case "shift":
          return "shift";
        case "ctrl":
          return osType === "macos" ? "ctrl" : "ctrl";
        case "alt":
          return osType === "macos" ? "option" : "alt";
        case "meta":
          // Windows key on Windows/Linux, Command key on Mac
          if (osType === "macos") return "command";
          return "super";
        default:
          return baseModifier;
      }
    };

    const modifierMap: Record<string, string> = {
      ShiftLeft: getModifierName("shift"),
      ShiftRight: getModifierName("shift"),
      ControlLeft: getModifierName("ctrl"),
      ControlRight: getModifierName("ctrl"),
      AltLeft: getModifierName("alt"),
      AltRight: getModifierName("alt"),
      MetaLeft: getModifierName("meta"),
      MetaRight: getModifierName("meta"),
      OSLeft: getModifierName("meta"),
      OSRight: getModifierName("meta"),
      CapsLock: "capslock",
      Tab: "tab",
      Enter: "enter",
      Space: "space",
      Backspace: "backspace",
      Delete: "delete",
      Escape: "esc",
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      Home: "home",
      End: "end",
      PageUp: "pageup",
      PageDown: "pagedown",
      Insert: "insert",
      PrintScreen: "printscreen",
      ScrollLock: "scrolllock",
      Pause: "pause",
      ContextMenu: "menu",
      NumpadMultiply: "numpad *",
      NumpadAdd: "numpad +",
      NumpadSubtract: "numpad -",
      NumpadDecimal: "numpad .",
      NumpadDivide: "numpad /",
      NumLock: "numlock",
    };

    if (modifierMap[code]) {
      return modifierMap[code];
    }

    // Handle punctuation and special characters
    const punctuationMap: Record<string, string> = {
      Semicolon: ";",
      Equal: "=",
      Comma: ",",
      Minus: "-",
      Period: ".",
      Slash: "/",
      Backquote: "`",
      BracketLeft: "[",
      Backslash: "\\",
      BracketRight: "]",
      Quote: "'",
    };

    if (punctuationMap[code]) {
      return punctuationMap[code];
    }

    // Parser names mirror KeyboardEvent.code without spaces.
    return code.toLowerCase();
  }

  // Fallback to e.key if e.code is not available
  if (e.key) {
    const key = e.key;

    // Handle special key names with OS-specific formatting
    const keyMap: Record<string, string> = {
      Control: osType === "macos" ? "ctrl" : "ctrl",
      Alt: osType === "macos" ? "option" : "alt",
      Shift: "shift",
      Meta:
        osType === "macos" ? "command" : osType === "windows" ? "win" : "super",
      OS:
        osType === "macos" ? "command" : osType === "windows" ? "win" : "super",
      CapsLock: "capslock",
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      Escape: "esc",
      " ": "space",
    };

    if (keyMap[key]) {
      return keyMap[key];
    }

    return key.toLowerCase();
  }

  // Last resort fallback
  return `unknown-${e.keyCode || e.which || 0}`;
};

/**
 * Capitalize a key name for display (e.g. "space" -> "Space", "f1" -> "F1")
 */
const capitalizeKey = (key: string): string => {
  // fn key: keep lowercase
  if (key === "fn") return "fn";
  // Function keys: f1 -> F1
  if (/^f\d+$/.test(key)) return key.toUpperCase();
  // Single char: a -> A
  if (key.length === 1) return key.toUpperCase();
  if (COMPOUND_KEY_DISPLAY[key]) return COMPOUND_KEY_DISPLAY[key];
  // Multi-word: capitalize first letter of each word
  return key.replace(/\b\w/g, (c) => c.toUpperCase());
};

/**
 * Normalize modifier keys to handle left/right variants
 */
export const normalizeKey = (key: string): string => {
  // Handle left/right variants of modifier keys
  if (key.startsWith("left ") || key.startsWith("right ")) {
    const parts = key.split(" ");
    if (parts.length === 2) {
      // Return just the modifier name without left/right prefix
      return parts[1];
    }
  }
  return key;
};

/** Keys that only modify another: a binding needs a key besides these. */
export const MODIFIERS = [
  "ctrl",
  "control",
  "shift",
  "alt",
  "option",
  "meta",
  "command",
  "cmd",
  "super",
  "win",
  "windows",
  "fn",
];

/**
 * A binding of one plain key ("tab", "a"): as a global shortcut it would
 * swallow that key in every app. A modifier alone (handy-keys records
 * "option_right", "fn") or a function key alone is fine. The same rule as
 * `refuse_bare_key` in Rust.
 */
export const isBareKey = (binding: string): boolean => {
  const keys = binding
    .toLowerCase()
    .split("+")
    .map((k) => k.trim())
    .filter(Boolean);
  const modificateur = (k: string) => {
    const base = k.replace(/_(left|right)$/, "");
    return MODIFIERS.includes(base) || base === "function";
  };
  return (
    keys.length > 0 &&
    !keys.some(modificateur) &&
    !keys.every((k) => /^f\d{1,2}$/.test(k))
  );
};

/** Marks the button of a shortcut being recorded: a click on it is its own. */
export const CAPTURE_ATTRIBUTE = "data-capture-raccourci";

/**
 * Ends a shortcut capture when the user leaves it: the window loses focus,
 * or a click lands outside the recording button. Returns the cleanup.
 */
export const onCaptureLeft = (leave: () => void): (() => void) => {
  const onPointer = (e: PointerEvent) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target?.closest(`[${CAPTURE_ATTRIBUTE}]`)) leave();
  };
  window.addEventListener("blur", leave);
  window.addEventListener("pointerdown", onPointer, true);
  return () => {
    window.removeEventListener("blur", leave);
    window.removeEventListener("pointerdown", onPointer, true);
  };
};

/**
 * The keys of a binding, split on "+": the "+" of the numeric keypad
 * ("ctrl+numpad +") stays in its key.
 */
const separer = (binding: string): string[] =>
  binding
    .split("+")
    .reduce<string[]>((cles, p) => {
      if (p === "" && cles[cles.length - 1]?.endsWith("numpad "))
        cles[cles.length - 1] += "+";
      else cles.push(p);
      return cles;
    }, [])
    .filter(Boolean);

/** The keys in a binding, or in one still being captured ("option+space"). */
export const bindingKeys = (binding: string | null | undefined): string[] =>
  binding ? separer(binding) : [];

/** Only modifiers are held so far: the binding still needs a key. */
export const isOnlyModifiers = (keys: string[]): boolean =>
  keys.length > 0 && keys.every((k) => MODIFIERS.includes(k.toLowerCase()));

// Modifiers as the Mac prints them, in the order of its menus (⌃⌥⇧⌘).
const MAC_SYMBOLS: Record<string, string> = {
  ctrl: "⌃",
  control: "⌃",
  alt: "⌥",
  option: "⌥",
  shift: "⇧",
  meta: "⌘",
  command: "⌘",
  cmd: "⌘",
  super: "⌘",
};
const MAC_ORDER = "⌃⌥⇧⌘";

// Key names that change with the language, Windows modifiers included.
// Every key `getKeyName` stores whose French name differs from the English.
const KEY_NAMES: Record<"fr" | "en", Record<string, string>> = {
  fr: {
    shift: "Maj",
    space: "Espace",
    enter: "Entrée",
    esc: "Échap",
    escape: "Échap",
    backspace: "Retour arrière",
    delete: "Suppr",
    insert: "Inser",
    tab: "Tab",
    capslock: "Verr. Maj",
    numlock: "Verr. Num",
    scrolllock: "Arrêt défil",
    printscreen: "Impr. écran",
    pageup: "Page préc.",
    pagedown: "Page suiv.",
    home: "Début",
    end: "Fin",
    up: "Haut",
    down: "Bas",
    left: "Gauche",
    right: "Droite",
    menu: "Menu",
    pause: "Pause",
    numpad: "Pavé num.",
  },
  en: { shift: "Shift", space: "Space", esc: "Esc", escape: "Esc" },
};
const PC_NAMES: Record<string, string> = {
  ctrl: "Ctrl",
  control: "Ctrl",
  alt: "Alt",
  option: "Alt",
  meta: "Win",
  super: "Win",
  win: "Win",
  command: "Win",
  cmd: "Win",
};

/**
 * The one way a binding is written: "⇧⌘Espace" on macOS, "Ctrl+Maj+Espace"
 * elsewhere, in the interface's language (`fr`, or English otherwise).
 * `Touches` draws it key by key. A key's side (option_left) isn't printed.
 */
export const libelleRaccourci = (
  binding: string | null | undefined,
  macos: boolean,
  langue: string,
): string | null => {
  if (!binding) return null;
  const noms = KEY_NAMES[langue.startsWith("fr") ? "fr" : "en"];
  const parties = separer(binding)
    .map((p) =>
      p
        .trim()
        .toLowerCase()
        .replace(/_(left|right)$/, ""),
    )
    .filter(Boolean);
  const nom = (p: string) => {
    const pave = /^numpad (.+)$/.exec(p);
    if (pave) return `${noms.numpad ?? "Numpad"} ${pave[1].toUpperCase()}`;
    return noms[p] ?? capitalizeKey(p);
  };
  if (!macos) return parties.map((p) => PC_NAMES[p] ?? nom(p)).join("+");
  const mods = parties
    .filter((p) => MAC_SYMBOLS[p])
    .map((p) => MAC_SYMBOLS[p])
    .sort((a, b) => MAC_ORDER.indexOf(a) - MAC_ORDER.indexOf(b));
  const touches = parties.filter((p) => !MAC_SYMBOLS[p]).map(nom);
  return [...new Set(mods)].join("") + touches.join("");
};

/** Defaults of the meeting shortcuts (`MeetingSettings::default` in Rust). */
export const raccourcisReunion = (macos: boolean) => {
  const alt = macos ? "option" : "alt";
  return { repere: `ctrl+${alt}+m`, carnet: `ctrl+${alt}+n` };
};

/**
 * The modifiers a shortcut can take, as this system writes them: "⌃, ⌥, ⇧,
 * ⌘" on macOS, "Ctrl, Alt, Maj, Win" elsewhere, in the interface's language.
 */
export const modificateursPossibles = (
  macos: boolean,
  langue: string,
): string =>
  (macos
    ? [...MAC_ORDER]
    : [
        "Ctrl",
        "Alt",
        KEY_NAMES[langue.startsWith("fr") ? "fr" : "en"].shift,
        "Win",
      ]
  ).join(", ");

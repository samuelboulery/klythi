import assert from "node:assert/strict";
import {
  getKeyName,
  libelleRaccourci,
  modificateursPossibles,
} from "./keyboard.ts";

const keyboardEvent = (value: { code?: string; key?: string }): KeyboardEvent =>
  value as KeyboardEvent;

const compoundKeys = [
  ["ScrollLock", "scrolllock", "Scroll Lock"],
  ["CapsLock", "capslock", "Caps Lock"],
  ["NumLock", "numlock", "Num Lock"],
  ["PageUp", "pageup", "Page Up"],
  ["PageDown", "pagedown", "Page Down"],
  ["PrintScreen", "printscreen", "Print Screen"],
] as const;

for (const [code, stored, displayed] of compoundKeys) {
  assert.equal(getKeyName(keyboardEvent({ code })), stored);
  assert.equal(libelleRaccourci(stored, false, "en"), displayed);
}

assert.equal(getKeyName(keyboardEvent({ key: "CapsLock" })), "capslock");
assert.equal(
  getKeyName(keyboardEvent({ code: "AudioVolumeUp" })),
  "audiovolumeup",
);

// One writing per platform and language (audit I5).
assert.equal(
  libelleRaccourci("ctrl+shift+space", false, "fr"),
  "Ctrl+Maj+Espace",
);
assert.equal(
  libelleRaccourci("ctrl+shift+space", false, "en-US"),
  "Ctrl+Shift+Space",
);
assert.equal(libelleRaccourci("option_left+space", true, "fr"), "⌥Espace");
assert.equal(libelleRaccourci("command+shift+f", true, "en"), "⇧⌘F");
assert.equal(libelleRaccourci("super+m", false, "fr"), "Win+M");
assert.equal(libelleRaccourci("", false, "fr"), null);

// Every key in French, the keypad's "+" whole (audit TXT-M5).
assert.equal(libelleRaccourci("ctrl+enter", false, "fr"), "Ctrl+Entrée");
assert.equal(libelleRaccourci("esc", false, "fr"), "Échap");
assert.equal(libelleRaccourci("esc", false, "en"), "Esc");
assert.equal(libelleRaccourci("shift+insert", false, "fr"), "Maj+Inser");
assert.equal(libelleRaccourci("ctrl+backspace", true, "fr"), "⌃Retour arrière");
assert.equal(
  libelleRaccourci("ctrl+numpad +", false, "fr"),
  "Ctrl+Pavé num. +",
);
assert.equal(libelleRaccourci("numpad +", false, "en"), "Numpad +");
assert.equal(libelleRaccourci("alt+numpad 1", true, "en"), "⌥Numpad 1");
assert.equal(libelleRaccourci("pageup", false, "fr"), "Page préc.");

// The modifiers a refused shortcut asks for, as each system writes them (TXT-M1).
assert.equal(modificateursPossibles(true, "fr"), "⌃, ⌥, ⇧, ⌘");
assert.equal(modificateursPossibles(false, "fr"), "Ctrl, Alt, Maj, Win");
assert.equal(modificateursPossibles(false, "en"), "Ctrl, Alt, Shift, Win");

console.log("keyboard: all assertions passed");

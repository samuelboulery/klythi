import assert from "node:assert/strict";
import { getKeyName, libelleRaccourci } from "./keyboard.ts";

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

console.log("keyboard: all assertions passed");

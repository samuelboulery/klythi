import assert from "node:assert/strict";
import { getKeyName, isBareKey, libelleRaccourci } from "./keyboard.ts";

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

// A lone plain key is refused as a global shortcut; a modifier, alone or
// side-specific (handy-keys), or a function key alone is kept.
for (const bare of ["a", "tab", "space", "a+b"]) {
  assert.equal(isBareKey(bare), true, bare);
}
for (const kept of [
  "ctrl+space",
  "option+space",
  "fn",
  "option_right",
  "ctrl_left+a",
  "F13",
  "f5",
]) {
  assert.equal(isBareKey(kept), false, kept);
}

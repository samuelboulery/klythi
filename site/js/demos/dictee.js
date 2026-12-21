import { ANGLAIS, tr } from "../langue.js";
import { PixelMeter } from "./pixel-meter.js";
// The same compact capture strip for the editable draft and its landing preview.
export function createDictationHud(line, announce, onChange = () => {}) {
  const modes = ANGLAIS
    ? [
        [
          "Standard",
          "Delivery is confirmed for Thursday. I’ll let the team know this afternoon.",
        ],
        ["Message", "Delivery confirmed for Thursday. I’ll let the team know this afternoon."],
        ["Note", "• Delivery on Thursday\n• Notify the team this afternoon"],
        ["Raw", "delivery is confirmed for thursday i’ll let the team know this afternoon"],
      ]
    : [
        [
          "Standard",
          "Je te confirme la livraison jeudi. Je préviens l’équipe cet après-midi.",
        ],
        ["Message", "Livraison confirmée jeudi. Je préviens l’équipe cet après-midi."],
        ["Note", "• Livraison jeudi\n• Prévenir l’équipe cet après-midi"],
        ["Brut", "je te confirme la livraison jeudi je préviens l’équipe cet après-midi"],
      ];
  let index = 0,
    meter;
  function changeMode() {
    const button = line.querySelector(".mode");
    if (!button) return;
    index = (index + 1) % modes.length;
    button.textContent = modes[index][0];
    announce(ANGLAIS ? button.textContent + " mode" : "Mode " + button.textContent);
    onChange(modes[index][1]);
  }
  function mount() {
    meter?.destroy();
    line.innerHTML =
      '<canvas class="levels" width="239" height="44" aria-hidden="true"></canvas><button type="button" class="mode" title="' +
      tr("Changer de mode", "Change mode") +
      ' · Alt →" aria-keyshortcuts="Alt+ArrowRight"></button><time role="timer" aria-label="' +
      tr("Durée de la dictée", "Dictation time") +
      '">00:00</time>';
    const button = line.querySelector(".mode");
    button.textContent = modes[index][0];
    button.onclick = changeMode;
    meter = PixelMeter.mount(line.querySelector("canvas"));
    return meter;
  }
  return {
    mount,
    changeMode,
    result: () => modes[index][1],
    destroy() {
      meter?.destroy();
      meter = null;
    },
  };
}

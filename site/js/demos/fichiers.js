import { ANGLAIS } from "../langue.js";
export function mountFormats(play, reveal) {
  const $ = (s) => document.querySelector(s),
    all = (s) => [...document.querySelectorAll(s)];
  const examples = ANGLAIS
    ? [
        $("#result").textContent,
        "# Interview\n\n**Lou** — We’re moving delivery to Thursday.\n\n**Jules** — I’ll let the team know.",
        "Interview\n\nLou — We’re moving delivery to Thursday.\n\nJules — I’ll let the team know.",
      ]
    : [
        "1\n00:00:00,000 --> 00:00:02,800\nOn décale la livraison à jeudi.\n\n2\n00:00:03,000 --> 00:00:05,000\nJe préviens l’équipe.",
        "# Entretien\n\n**Lou** — On décale la livraison à jeudi.\n\n**Jules** — Je préviens l’équipe.",
        "Entretien\n\nLou — On décale la livraison à jeudi.\n\nJules — Je préviens l’équipe.",
      ];
  const tabs = all(".format button"),
    panel = $("#result"),
    under = $(".format i");
  let current = 0;
  function indicator() {
    const b = tabs[current];
    under.style.width = b.offsetWidth + "px";
    under.style.transform =
      "translate(" + b.offsetLeft + "px," + (b.offsetTop + b.offsetHeight - 2) + "px)";
  }
  function choose(i, animate = true) {
    const direction = i > current ? 1 : -1;
    current = i;
    tabs.forEach((b, j) => b.setAttribute("aria-pressed", j === i));
    indicator();
    $("#suffix").textContent = [".srt", ".md", ".docx"][i];
    panel.textContent = examples[i];
    panel.style.fontFamily = i === 2 ? "var(--sans)" : "var(--mono)";
    if (animate) {
      play(
        panel,
        [
          { opacity: 0.2, transform: "translateX(" + direction * 12 + "px)" },
          { opacity: 1, transform: "none" },
        ],
        235,
      );
      reveal($("#suffix"));
    }
  }
  tabs.forEach(
    (b, i) =>
      (b.onclick = () => {
        if (i !== current) choose(i);
      }),
  );
  choose(0, false);
  new ResizeObserver(indicator).observe($(".format"));
  document.fonts.ready.then(indicator);
}

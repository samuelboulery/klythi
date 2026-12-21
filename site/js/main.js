import { mountFormats } from "./demos/fichiers.js";
import { ANGLAIS, tr } from "./langue.js";
import { createDictationHud } from "./demos/dictee.js";
import { mountDemos } from "./demos/frames.js";

// Keep existing invitations and no-JavaScript POST redirects working.
function redirectBetaLink() {
  if (location.hash !== "#beta-windows") return;
  const url = new URL(document.getElementById("beta-windows").href);
  if (location.search.includes("theme="))
    url.searchParams.set(
      "theme",
      document.documentElement.classList.contains("dark") ? "dark" : "light",
    );
  location.replace(url.href);
}
window.addEventListener("hashchange", redirectBetaLink);
redirectBetaLink();
mountDemos();
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)"),
  ease = "cubic-bezier(.2,.72,.22,1)";
const motions = new Set();
function play(node, frames, ms, delay = 0) {
  if (reduce.matches || !node) return;
  const animation = node.animate(frames, {
    duration: ms,
    delay,
    easing: ease,
    fill: "backwards",
  });
  motions.add(animation);
  animation.onfinish = animation.oncancel = () => motions.delete(animation);
  return animation;
}
function reveal(node, i = 0) {
  play(
    node,
    [
      { opacity: 0.08, transform: "translateY(16px)" },
      { opacity: 1, transform: "none" },
    ],
    540,
    i * 65,
  );
}
reduce.addEventListener("change", () => {
  if (reduce.matches) for (const m of motions) m.finish();
});
const enter = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      enter.unobserve(target);
      if (target.matches(".shell"))
        play(
          target,
          [
            {
              opacity: 0.6,
              transform: "perspective(1200px) translateY(28px) rotateX(5deg) scale(.98)",
            },
            {
              opacity: 1,
              transform: "perspective(1200px) translateY(0) rotateX(0deg) scale(1)",
            },
          ],
          720,
        );
      else if (target.matches(".lexChoices, #meeting ul"))
        Array.from(target.children).forEach(reveal);
      else reveal(target);
    }
  },
  { threshold: 0.08, rootMargin: "0px 0px -3% 0px" },
);
all(
  ".shell,.split>div:not(.lock),.intro,.lexChoices,#meeting ul,#meeting iframe,#download h2",
).forEach((el) => enter.observe(el));
const words = $("#text").textContent.split(" "),
  speak = $("#speak"),
  state = $("#state");
const demo = $("#dictation .demo"),
  message = $("#text");
const captureHud = createDictationHud(
  $(".hud .line"),
  (value) => (state.textContent = value),
  (value) => {
    if (demo.classList.contains("complete")) message.textContent = value;
  },
);
const meter = captureHud.mount(),
  counter = $(".hud time");
$(".hud").addEventListener("keydown", (event) => {
  if (event.altKey && event.code === "ArrowRight") {
    event.preventDefault();
    captureHud.changeMode();
  }
});
let elapsed = 90;
const timing = words.map((word, i) => {
  const time = elapsed;
  elapsed += 155 + word.length * 17 + (word.endsWith(".") ? 160 : 0);
  return {
    time,
    word,
    energy: [0.55, 0.72, 0.95, 0.44, 0.84, 0.64, 0.76, 1, 0.48, 0.92][i % 10],
  };
});
const beats = [];
for (const { time, word, energy } of timing) {
  beats.push([time, energy]);
  if (word.length > 6) beats.push([time + 124, 0.55 * energy]);
}
const endTime = elapsed + 425;
function showElapsed(ms) {
  const seconds = Math.floor(ms / 1000);
  counter.textContent = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
let timer,
  started = false;
function finish() {
  clearTimeout(timer);
  meter.stop();
  message.textContent = captureHud.result();
  showElapsed(endTime);
  state.textContent = tr("Texte collé", "Text pasted");
  $("#speak span").textContent = tr("Rejouer la dictée", "Replay dictation");
  demo.classList.remove("listening", "waiting");
  demo.classList.add("complete");
}
function dictate() {
  started = true;
  clearTimeout(timer);
  demo.classList.remove("complete", "waiting");
  demo.classList.add("listening");
  counter.textContent = "00:00";
  state.textContent = tr("Dictée simulée", "Simulated dictation");
  if (reduce.matches) {
    $("#speak span").textContent = tr("Rejouer la dictée", "Replay dictation");
    timer = setTimeout(finish, 850);
    return;
  }
  $("#speak span").textContent = tr("Recommencer", "Restart");
  message.replaceChildren();
  const begin = performance.now();
  let i = 0;
  meter.play(beats, endTime);
  function update() {
    const time = performance.now() - begin;
    if (time >= endTime || reduce.matches || document.hidden) {
      finish();
      return;
    }
    showElapsed(time);
    while (i < timing.length && timing[i].time <= time) {
      const el = document.createElement("span");
      el.textContent = timing[i].word;
      message.append(i ? " " : "", el);
      play(el, [{ opacity: 0.08 }, { opacity: 1 }], 160);
      i++;
    }
    const nextSecond = (Math.floor(time / 1000) + 1) * 1000;
    timer = setTimeout(
      update,
      Math.max(1, Math.min(timing[i]?.time ?? endTime, nextSecond) - time),
    );
  }
  update();
}
speak.onclick = () => {
  const bounds = demo.getBoundingClientRect();
  if (bounds.bottom > innerHeight - 12 || bounds.top < 0) {
    demo.scrollIntoView({ block: "center", behavior: reduce.matches ? "instant" : "smooth" });
  }
  dictate();
};
// Reveal the sample once, then let the visitor replay it. Never request a microphone.
const monitor = new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) {
      if (demo.classList.contains("listening")) finish();
      clearTimeout(timer);
    } else if (
      !started &&
      entry.intersectionRatio >= 0.8 &&
      !reduce.matches &&
      !document.hidden
    ) {
      clearTimeout(timer);
      timer = setTimeout(dictate, 260);
    }
  },
  { threshold: [0, 0.8] },
);
if (!reduce.matches) {
  message.replaceChildren();
  demo.classList.replace("complete", "waiting");
  state.textContent = tr("Prêt à dicter", "Ready to dictate");
}
const hud = $(".hud");
monitor.observe(hud);
reduce.addEventListener("change", () => {
  if (reduce.matches) finish();
  else if (!started) {
    monitor.unobserve(hud);
    monitor.observe(hud);
  }
});
document.addEventListener("visibilitychange", () => {
  if (!started) {
    clearTimeout(timer);
    monitor.unobserve(hud);
    if (!document.hidden) monitor.observe(hud);
    return;
  }
  if (document.hidden && demo.classList.contains("listening")) finish();
});

mountFormats(play, reveal);
all("details").forEach((box) => {
  const handle = box.querySelector("summary");
  let running = null,
    expanded = box.open;
  handle.addEventListener("click", (e) => {
    if (reduce.matches) {
      expanded = !box.open;
      return;
    }
    e.preventDefault();
    const from = box.getBoundingClientRect().height;
    running?.cancel();
    expanded = !expanded;
    box.open = true;
    const to = expanded
      ? box.getBoundingClientRect().height
      : handle.getBoundingClientRect().height + 25;
    box.style.overflow = "hidden";
    running = play(box, [{ height: from + "px" }, { height: to + "px" }], 240);
    running.addEventListener("finish", () => {
      box.open = expanded;
      box.style.overflow = "";
      running = null;
    });
  });
});

// Les exemples reproduisent les règles du vocabulaire et le pack Design et UX.
const cases = ANGLAIS
  ? [
      ["The ", "cleethy", "Klythi", " demo is ready."],
      ["Deliver to ", "my address", "12 rue des Lilas, Lyon", "."],
      ["Open the file in ", "fig ma", "Figma", "."],
    ]
  : [
      ["La démo de ", "cliti", "Klythi", " est prête."],
      ["Livraison à ", "mon adresse", "12 rue des Lilas, Lyon", "."],
      ["Ouvrez le fichier dans ", "figue ma", "Figma", "."],
    ];
const choices = all(".lexChoices button");
choices.forEach(
  (choice, index) =>
    (choice.onclick = () => {
      if (choice.getAttribute("aria-pressed") === "true") return;
      choices.forEach((node, i) => node.setAttribute("aria-pressed", String(index === i)));
      const [start, before, after, end] = cases[index];
      all(".phrase p").forEach((p, i) => {
        const change = document.createElement(i ? "mark" : "s");
        change.textContent = i ? after : before;
        p.replaceChildren(start, change, end);
        play(
          p,
          [
            { opacity: 0.32, transform: "translateY(4px)" },
            { opacity: 1, transform: "none" },
          ],
          210,
          i * 95,
        );
        if (i)
          play(
            change,
            [
              { background: "var(--accent)", color: "var(--paper)" },
              { background: "var(--wash)", color: "var(--accent)" },
            ],
            460,
            140,
          );
      });
    }),
);
const menu = $("#menu"),
  sections = $("#nav-panneau");
function toggleMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  sections.classList.toggle("open", open);
  if (open) {
    play(
      sections,
      [
        { opacity: 0, transform: "translateY(-7px)" },
        { opacity: 1, transform: "none" },
      ],
      180,
    );
    sections.querySelector("a").focus({ preventScroll: true });
  }
}
menu.onclick = () => toggleMenu(!sections.classList.contains("open"));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && sections.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggleMenu(false);
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest("header")) toggleMenu(false);
});
matchMedia("(max-width:910px)").addEventListener("change", () => toggleMenu(false));

function initialiserCopie() {
  if (!navigator.clipboard?.writeText) return;
  const annonce = document.getElementById("annonce-copie");
  document.querySelectorAll("[data-copier]").forEach((bouton) => {
    const cible = document.getElementById(bouton.dataset.copier);
    if (!cible) return;
    const libelle = bouton.textContent;
    let minuteur = 0;
    bouton.hidden = false;
    bouton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(cible.textContent.trim());
        bouton.textContent = tr("Commandes copiées", "Commands copied");
        if (annonce) {
          annonce.textContent = "";
          window.setTimeout(() => {
            annonce.textContent = tr("Commandes copiées", "Commands copied");
          }, 50);
        }
        window.clearTimeout(minuteur);
        minuteur = window.setTimeout(() => {
          bouton.textContent = libelle;
        }, 2400);
      } catch (erreur) {
        console.warn("Copie impossible.", erreur);
      }
    });
  });
}

initialiserCopie();
// The Store beta is always the primary Windows action. Direct builds
// keep stable URLs and labels, ordered for the visitor’s architecture.
function prioritizeArm() {
  const builds = $(".builds");
  builds.prepend(builds.querySelector('[href="/telecharger/windows-arm64"]'));
}
const platform = navigator.userAgentData?.platform || navigator.platform;
if (/Win/i.test(platform) && /ARM64|aarch64/i.test(navigator.userAgent)) prioritizeArm();
if (/Win|Mac/i.test(platform) && navigator.userAgentData?.getHighEntropyValues) {
  navigator.userAgentData
    .getHighEntropyValues(["architecture"])
    .then(({ architecture }) => {
      if (/Win/i.test(platform) && architecture === "arm") prioritizeArm();
      if (/Mac/i.test(platform) && architecture === "x86" && navigator.maxTouchPoints <= 1) {
        const info = document.createElement("p");
        info.textContent = tr(
          "Mac à puce Apple seulement, pas de version pour les Mac Intel.",
          "Apple silicon Macs only, there is no version for Intel Macs.",
        );
        $("#download .buttons").after(info);
      }
    })
    .catch(() => {});
}
if (
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
) {
  const mobile = document.createElement("p");
  mobile.textContent = tr(
    "Klythi s’installe sur un Mac ou un PC Windows.",
    "Klythi installs on a Mac or a Windows PC.",
  );
  if (navigator.share) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = tr("M’envoyer le lien", "Send myself the link");
    button.onclick = () =>
      navigator
        .share({
          title: "Klythi",
          text: mobile.firstChild.textContent,
          url: tr("https://klythi.app/#telecharger", "https://klythi.app/en/#telecharger"),
        })
        .catch(() => {});
    mobile.append(" ", button);
  }
  $("#download .buttons").after(mobile);
}

import { tr } from "../langue.js";
document.body.innerHTML = `<svg style="position:absolute;width:0;height:0" aria-hidden="true"><defs>
<symbol id="voice" viewBox="0 0 24 24"><path d="M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6"/></symbol>
<symbol id="group" viewBox="0 0 24 24"><path d="M3 20v-2a5 5 0 0 1 10 0v2M5 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 4a3 3 0 0 1 0 6M16 13a5 5 0 0 1 5 5v2"/></symbol>
<symbol id="note" viewBox="0 0 20 20"><path d="M3 3h14v10l-4 4H3zM6 7h8M6 10h5m2 7v-4h4"/></symbol>
<symbol id="flag" viewBox="0 0 20 20"><path d="M4 18V3h12l-3 4 3 4H4"/></symbol></defs></svg>
<div class="stage"><main aria-label="${tr("Carnet de réunion", "Meeting notebook")}">
<header><h1>${tr("Réunion en cours", "Meeting in progress")}</h1><time role="timer" aria-label="${tr("Durée de la réunion", "Meeting duration")}">12:47</time><button id="close" title="${tr("Masquer le carnet", "Hide notebook")}" aria-label="${tr("Masquer le carnet", "Hide notebook")}"><svg viewBox="0 0 20 20"><path d="M4 4l12 12M4 16L16 4"/></svg></button></header>
<nav aria-label="${tr("Affichage du carnet", "Notebook view")}"><button aria-controls="transcript" aria-pressed="true">${tr("En direct", "Live")}</button><button aria-controls="transcript" aria-pressed="false">${tr("Notes et repères", "Notes and markers")} · 3</button></nav>
<ol id="transcript" aria-label="${tr("En direct", "Live")}" tabindex="0"></ol>
<div id="status" role="status"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2 4 5v6c0 6 5 9.5 8 11 3-1.5 8-5 8-11V5zM8.5 11.5l2.5 2.5 4.5-5"/></svg>${tr("Simulation locale · Sans accès au micro", "Local demo · No microphone access")}</div>
<span class="sr-only" role="status" id="confirmation"></span><form><input aria-label="${tr("Ajouter une note avec Entrée", "Press Enter to add a note")}" placeholder="${tr("Ajouter une note…", "Add a note…")}" autocomplete="off" enterkeyhint="send"><button type="button" aria-label="${tr("Poser un repère", "Add a marker")}" title="${tr("Poser un repère", "Add a marker")}"><svg><use href="#flag"/></svg></button><button type="submit" hidden aria-label="${tr("Ajouter la note", "Add note")}" title="${tr("Ajouter la note", "Add note")}"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M10 17V3M4 9l6-6 6 6"/></svg></button></form>
</main>
<button id="show" hidden><svg aria-hidden="true"><use href="#note"/></svg>${tr("Ouvrir le carnet", "Open notebook")} <time role="timer" aria-label="${tr("Durée de la réunion", "Meeting duration")}">12:47</time></button>
</div>`;

const $ = (s) => document.querySelector(s),
  list = $("ol"),
  tabs = [...document.querySelectorAll("nav button")],
  input = $("input"),
  panel = $("main"),
  start = Date.now();
const rows = [
  [
    "0:34",
    tr("Autres", "Others"),
    tr(
      "On commence par un tour de table, rapidement.",
      "Let’s start with a quick round of updates.",
    ),
  ],
  [
    "0:58",
    tr("Moi", "Me"),
    tr(
      "D’accord. De mon côté, les maquettes de l’accueil sont finalisées.",
      "The homepage mockups are ready on my end.",
    ),
  ],
  ["1:05", "note", tr("Tour de table rapide", "Quick team update")],
  [
    "5:05",
    tr("Autres", "Others"),
    tr(
      "Il reste à relire les textes de la page des tarifs.",
      "The pricing page still needs a copy review.",
    ),
  ],
  ["5:12", "flag", tr("Repère", "Marker")],
  [
    "8:08",
    tr("Moi", "Me"),
    tr("Je m’en occupe d’ici vendredi.", "I’ll take care of it by Friday."),
  ],
  [
    "8:18",
    "note",
    tr(
      "Revoir le calendrier du projet avant la fin du mois.",
      "Review the project timeline before the end of the month.",
    ),
  ],
];
let mode = 0;
function clock() {
  const elapsed = 767 + Math.floor((Date.now() - start) / 1000);
  return Math.floor(elapsed / 60) + ":" + String(elapsed % 60).padStart(2, "0");
}
function tick() {
  if (!document.hidden && !reduce.matches)
    $("#show time").textContent = $("header time").textContent = clock();
}
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const snippets = [
  [
    tr("Autres", "Others"),
    tr(
      "On peut envoyer la page à Lou pour une dernière relecture ?",
      "Can we send the page to Lou for a final check?",
    ),
  ],
  [
    tr("Moi", "Me"),
    tr(
      "Oui, je lui envoie la version finale vendredi matin.",
      "Yes, I’ll send the final version Friday morning.",
    ),
  ],
  [
    tr("Autres", "Others"),
    tr("D’accord. On fait le point lundi.", "All right. Let’s check in on Monday."),
  ],
];
let previous = 0;
setInterval(() => {
  tick();
  if (
    reduce.matches ||
    document.hidden ||
    panel.hidden ||
    previous >= snippets.length ||
    Date.now() - start < 18000 * (previous + 1)
  )
    return;
  const tracking = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
  if (mode || !tracking) return;
  rows.push([clock(), ...snippets[previous++]]);
  draw(true);
}, 1000);
function draw(added = false) {
  const frag = document.createDocumentFragment();
  let count = 0;
  rows.forEach(([at, type, message], i) => {
    let event = type === "flag" || type === "note";
    if (event) count++;
    else if (mode) return;
    const el = document.createElement("li");
    if (event) {
      el.className = "event";
      el.innerHTML =
        '<svg class="' +
        type +
        '"><use href="#' +
        type +
        '"/></svg><span></span><time></time>';
      el.querySelector("span").textContent = message;
    } else {
      const me = type === tr("Moi", "Me");
      el.innerHTML =
        '<div class="speaker ' +
        (me ? "" : "other") +
        '"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' +
        (me ? "voice" : "group") +
        '"/></svg>' +
        type +
        '<time></time></div><div class="speech"></div>';
      el.querySelector(".speech").textContent = message;
    }
    el.querySelector("time").textContent = at;
    if (added && i === rows.length - 1) el.classList.add("added");
    frag.append(el);
  });
  list.replaceChildren(frag);
  tabs[1].textContent = tr("Notes et repères · ", "Notes and markers · ") + count;
  tabs.forEach((b, i) => b.setAttribute("aria-pressed", mode === i));
  $("#status").hidden = false;
  list.setAttribute(
    "aria-label",
    mode ? tr("Notes et repères", "Notes and markers") : tr("En direct", "Live"),
  );
  list.scrollTop = list.scrollHeight;
}
tabs.forEach((b, i) => {
  b.onclick = () => {
    mode = i;
    draw();
  };
  b.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? 1 : 1 - i;
    tabs[next].focus();
    tabs[next].click();
  };
});
function add(type, text) {
  const when = clock();
  rows.push([when, type, text]);
  draw(true);
  $("#confirmation").textContent =
    (type === "flag"
      ? tr("Repère ajouté", "Marker added")
      : tr("Note ajoutée", "Note added")) +
    tr(" à ", " at ") +
    when +
    " · " +
    tabs[1].textContent;
  input.focus({ preventScroll: true });
}
const submit = $("form button[type=submit]");
input.oninput = () => (submit.hidden = !input.value.trim());
$("form").onsubmit = (e) => {
  e.preventDefault();
  if (input.value.trim()) {
    add("note", input.value.trim());
    input.value = "";
    input.oninput();
  }
};
$("form button").onclick = () => add("flag", tr("Repère", "Marker"));
$("#close").onclick = () => {
  panel.hidden = true;
  $("#show").hidden = false;
  $("#show").focus();
};
$("#show").onclick = () => {
  $("#show").hidden = true;
  panel.hidden = false;
  list.scrollTop = list.scrollHeight;
  input.focus();
};
panel.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("#close").click();
});
draw();
document.fonts.ready.then(() => (list.scrollTop = list.scrollHeight));

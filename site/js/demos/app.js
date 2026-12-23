// An in-memory tour. It never requests device access or reads local files.
import { tr, ANGLAIS } from "../langue.js";
import { icon, clean, safe, $ } from "./icones-app.js?v=3";
import { AppSearch } from "./search.js";
import { stamps } from "./stamps.js";
import { PixelMeter } from "./pixel-meter.js";

const labels = ANGLAIS
  ? ["Dictations", "Modes", "Transcripts", "Meetings", "Vocabulary", "Settings", "Models"]
  : ["Dictées", "Modes", "Transcriptions", "Réunions", "Vocabulaire", "Réglages", "Modèles"];
const short = ANGLAIS
  ? ["Voice", "Modes", "Files", "Calls", "Words", "Setup", "Models"]
  : ["Dictées", "Modes", "Fichiers", "Réunions", "Lexique", "Réglages", "Modèles"];
const quick = tr("Accès rapide", "Quick access");
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
const today = tr("Aujourd’hui", "Today");
const close = tr("Fermer", "Close");
const copy = tr("Copier", "Copy");
const undo = tr("Restaurer", "Restore");
const trash = tr("Corbeille", "Trash");
const erase = tr("Mettre à la corbeille", "Move to trash");
const start = tr("Enregistrer une réunion", "Record a meeting");
const audio = tr("Fichiers audio", "Audio files");
const noMic = tr(
  "Simulation locale · Sans accès au micro",
  "Local demo · No microphone access",
);
const query = labels.map(() => "");
let submittedQuestion = "";

document.body.innerHTML = `<div id="app">
<aside>
 <a class="brand" target="_top" href="${tr("/", "/en/")}"><svg aria-hidden="true" viewBox="0 0 32 32"><path stroke="currentColor" stroke-width="5" d="M3 9v14M11 1v30M19 6v20M27 1v12m0 6v12"/></svg>Klythi</a>
 <button id="quick" aria-label="${quick}">${icon(7)}<span>${quick}</span><kbd>${shortcut}</kbd></button>
 <nav aria-label="${tr("Rubriques", "Sections")}">${labels
   .map(
     (
       name,
       i,
     ) => `${[0, 4].includes(i) ? `<div class="railLabel">${i ? "Configuration" : tr("Bibliothèque", "Library")}</div>` : ""}
 <button title="${name}" aria-label="${name}">${icon(i)}<span><em class="longFile">${name}</em><em class="shortFile">${short[i]}</em></span></button>`,
   )
   .join("")}</nav>
</aside>
<main><article></article></main></div>
<div role="status" id="feedback"></div><dialog id="popup" aria-labelledby="popTitle"></dialog>`;
const main = $("main"),
  dialog = $("#popup");
const nav = [...document.querySelectorAll("nav button")];
let section = 3,
  feedbackTimer;
function notify(text) {
  clearTimeout(feedbackTimer);
  $("#feedback").textContent = text;
  $("#feedback").classList.add("on");
  feedbackTimer = setTimeout(() => $("#feedback").classList.remove("on"), 2400);
}
function modal(title, body) {
  dialog.innerHTML = `<div class="flex"><h2 id="popTitle">${safe(title)}</h2><button class="tool" aria-label="${close}">×</button></div>${body}`;
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.showModal();
}
function copyText(text) {
  if (!navigator.clipboard?.writeText) return modal(copy, `<p>${safe(text)}</p>`);
  navigator.clipboard
    .writeText(text)
    .then(() => notify(tr("Texte copié", "Text copied")))
    .catch(() => modal(copy, `<p>${safe(text)}</p>`));
}
function page(markup) {
  main.innerHTML = `<article>${markup}</article>`;
  main.scrollTop = 0;
}
function title(actions = "") {
  return `<div class="flex mk-header"><h1>${labels[section]}</h1>${actions}</div>`;
}
function search(questions = false) {
  const value = (questions && submittedQuestion) || query[section];
  return `<form class="mk-toolbar" role="search" aria-label="${labels[section]}">
 ${AppSearch.field("query", questions ? tr("Rechercher ou poser une question", "Search or ask a question") : tr("Rechercher", "Search"), value, { question: questions })}
 </form><div id="results"></div>`;
}
function bindSearch(rows, render, submit) {
  const draw = () => {
    const ids = rows
      .map((row, i) => (AppSearch.matches(row.join(" "), query[section]) ? i : -1))
      .filter((i) => i >= 0);
    AppSearch.status("query", ids.length);
    if (ids.length) render(ids);
    else $("#results").innerHTML = AppSearch.empty("query");
  };
  AppSearch.bind("query", {
    caption: submit
      ? tr("Questions suggérées", "Suggested questions")
      : tr("Suggestions", "Suggestions"),
    suggestions: () => (submit ? prompts : rows.map((row) => row[0])),
    change: (value) => {
      if (submit) submittedQuestion = "";
      query[section] = value;
      draw();
    },
    submit,
    first: () => $("#results button"),
  });
  if (submit && submittedQuestion) submit(submittedQuestion);
  else draw();
}
function navigate(i) {
  section = i;
  nav.forEach((button, j) => button.setAttribute("aria-current", String(i === j)));
  [dictations, modes, files, meetings, vocabulary, settings, models][i]();
}
nav.forEach((button, i) => (button.onclick = () => navigate(i)));
$("nav").onkeydown = (event) => {
  if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
    return;
  event.preventDefault();
  const i = nav.indexOf(event.target);
  const direction = ["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1;
  nav[
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? nav.length - 1
        : (i + direction + nav.length) % nav.length
  ].focus();
};
function palette() {
  modal(
    quick,
    `${AppSearch.field("command", tr("Chercher une rubrique", "Find a section"), "", { inline: true })}<div id="commands"></div>`,
  );
  const draw = (value) => {
    const commands = $("#commands");
    commands.replaceChildren();
    labels.forEach((label, i) => {
      if (!AppSearch.matches(label, value)) return;
      const button = document.createElement("button");
      button.className = "quiet";
      button.innerHTML = icon(i) + label;
      button.onclick = () => {
        dialog.close();
        navigate(i);
        nav[i].focus();
      };
      commands.append(button);
    });
  };
  AppSearch.bind("command", { change: draw, submit: () => $("#commands button")?.click() });
  draw("");
  $("#command").focus();
}
$("#quick").onclick = palette;
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !dialog.open) {
    e.preventDefault();
    palette();
  }
});

const samples = [
  [
    tr("Lancement de la collection", "Collection launch"),
    "14:30",
    24,
    "Lou, Jules",
    tr(
      "La livraison est reportée à jeudi. Le client recevra la nouvelle date cet après-midi.",
      "Delivery moves to Thursday. The client will get the new date this afternoon.",
    ),
    tr("Prévenir l’équipe cet après-midi", "Let the team know this afternoon"),
    tr("Confirmer le créneau avec le client", "Confirm the time with the client"),
  ],
  [
    tr("Point design", "Design review"),
    "10:00",
    36,
    "Inès, Lou",
    tr(
      "La navigation latérale est validée. Les tests de la version mobile débutent vendredi.",
      "The sidebar is approved. Mobile testing starts on Friday.",
    ),
    tr("Préparer les écrans mobiles", "Prepare the mobile screens"),
  ],
  [
    tr("Suivi du budget", "Budget review"),
    "16:15",
    18,
    "Marc, Jules",
    tr(
      "Le budget du trimestre reste inchangé. Les dépenses de production seront reportées au mois prochain.",
      "The budget for this quarter is unchanged. Production costs will move to next month.",
    ),
    tr("Actualiser les prévisions", "Update the forecast"),
  ],
  [
    tr("Atelier typographie", "Typography workshop"),
    "11:20",
    52,
    "Inès, Zoé",
    tr(
      "Geist est retenue pour le texte courant. Les légendes et les minutages restent à vérifier.",
      "Geist was chosen for body copy. Captions and timestamps still need checking.",
    ),
    tr("Tester les chiffres tabulaires", "Test tabular numbers"),
    tr("Vérifier les accents", "Check accents"),
  ],
  [
    tr("Revue du prototype", "Prototype review"),
    "09:00",
    45,
    "Lou, Zoé",
    tr(
      "La nouvelle version du prototype sera disponible lundi. Lou coordonnera les tests.",
      "The new prototype will be available Monday. Lou will coordinate testing.",
    ),
    tr("Envoyer le lien à Lou", "Send the link to Lou"),
  ],
];
const prompts = [
  tr("Le budget a-t-il changé ?", "Did the budget change?"),
  tr("Quelles décisions ont été prises ?", "What was decided?"),
  tr("Quelles actions restent à faire ?", "What tasks are left?"),
];
const completed = samples.map((_, i) => new Set(i === 2 || i === 4 ? [0] : []));
const pending = (i) => samples[i].length - 5 - completed[i].size;
let only = false;
function meetings() {
  page(
    `<section class="mk">${title(`<div class="mk-line"><button class="quiet mk-folder">${icon("folder")}${audio}</button><button class="primary">${icon(10)}${start}</button></div>`)}${search(true)}</section>`,
  );
  $(".primary").onclick = recordMeeting;
  $(".mk-folder").onclick = () =>
    modal(
      audio,
      `<ul class="mk-files">${samples.map(([name]) => `<li>${icon(0)}<div>${safe(name)}<small>${tr("Moi.wav · Autres.wav", "Me.wav · Others.wav")}</small></div></li>`).join("")}</ul>`,
    );
  bindSearch(samples, listMeetings, answer);
}
function listMeetings(found) {
  const open = found.filter(pending),
    rows = only ? open : found;
  let day = null;
  $("#results").innerHTML =
    `<div class="mk-filters">${[tr("Toutes", "All"), tr("Actions à faire", "Open tasks")].map((label, i) => `<button aria-pressed="${only === !!i}">${label}<span>${i ? open.length : found.length}</span></button>`).join("")}</div>
 ${
   rows
     .map((i) => {
       const [name, time, duration, people] = samples[i];
       const heading = i < 2 ? today : tr("Hier", "Yesterday");
       const header = day === heading ? "" : `<h2>${heading}</h2>`;
       day = heading;
       const n = pending(i);
       const more = tr("Plus d’actions", "More actions");
       return `${header}<div class="mk-row" data-id="${i}"><button class="mk-open">${stamps[i]}<span class="text">${safe(name)}<small>${time} · ${duration} min · ${people}, ${tr("Moi", "Me")}</small></span><span class="mk-count ${n ? "" : "mk-complete"}">${n ? n + tr(" action", " task") + (n === 1 ? "" : "s") : tr("Terminé", "Done")}</span></button><button class="quiet" title="${more}" aria-label="${more} · ${safe(name)}">···</button></div>`;
     })
     .join("") || `<p>${tr("Aucune action en attente.", "No pending tasks.")}</p>`
 }`;
  document.querySelectorAll(".mk-filters button").forEach((button, i) => {
    button.onclick = () => {
      only = !!i;
      listMeetings(found);
      $(".mk-filters [aria-pressed=true]").focus();
    };
  });
  document.querySelectorAll(".mk-row").forEach((row) => {
    const i = Number(row.dataset.id);
    row.querySelector(".mk-open").onclick = () => meeting(i);
    row.querySelector(".quiet").onclick = () => {
      modal(
        samples[i][0],
        `<button class="light">${icon(11)}${tr("Copier le compte rendu", "Copy summary")}</button>`,
      );
      $("dialog .light").onclick = () => {
        dialog.close();
        copyText(samples[i][4]);
      };
    };
  });
}
function answer(text) {
  // A suggestion submits directly, without firing the input event used for filtering.
  submittedQuestion = text;
  const term = clean(text);
  const tasks = /action|task/.test(term);
  const all = /decision|decid|summary|resume/.test(term);
  const ids = samples
    .map((_, i) => i)
    .filter((i) =>
      tasks
        ? pending(i)
        : all ||
          clean(samples[i].join(" "))
            .split(/\W+/)
            .some((word) => word.length > 3 && term.includes(word)),
    );
  AppSearch.status("query", ids.length);
  $("#results").innerHTML = `<div class="mk-response" role="status">${
    ids
      .map(
        (i) =>
          `<div class="mk-citation"><p>${
            tasks
              ? samples[i]
                  .slice(5)
                  .filter((_, j) => !completed[i].has(j))
                  .join(" · ")
              : samples[i][4]
          }</p><button class="mk-source" data-id="${i}">${safe(samples[i][0])} ${icon(8)}</button></div>`,
      )
      .join("") || AppSearch.empty("query")
  }</div>`;
  document
    .querySelectorAll(".mk-source")
    .forEach((b) => (b.onclick = () => meeting(Number(b.dataset.id))));
}
function meeting(i) {
  const [name, time, duration, people, decision, ...actions] = samples[i];
  page(`<section class="mk"><button class="back">${icon(9)}${labels[3]}</button><h1>${safe(name)}</h1><small>${time} · ${duration} min · ${people}</small>
 <div id="mk-panel"><h2>${tr("Compte rendu", "Summary")}</h2><p class="mk-lead">${decision}</p><h2>${tr("Actions", "Tasks")}</h2>
 ${actions.map((action, j) => `<label class="mk-task"><input type="checkbox" ${completed[i].has(j) ? "checked" : ""}><span>${action}</span></label>`).join("")}</div>
 <button class="light">${icon(11)}${tr("Copier le compte rendu", "Copy summary")}</button></section>`);
  $(".back").onclick = () => {
    meetings();
    const source = $(`.mk-source[data-id="${i}"], [data-id="${i}"] .mk-open`);
    // Completing a task can remove this meeting from the filtered results.
    (source || $("#query")).focus();
  };
  $(".back").focus();
  $(".light").onclick = () => copyText(decision);
  document
    .querySelectorAll(".mk-task input")
    .forEach(
      (el, j) =>
        (el.onchange = () => (el.checked ? completed[i].add(j) : completed[i].delete(j))),
    );
}
function recordMeeting() {
  modal(
    start,
    `<p>${noMic}</p><label class="mk-task"><input checked type="checkbox">${tr("Ajouter mon micro sur une piste séparée", "Add my microphone on a separate track")}</label><button class="primary">${tr("Démarrer", "Start")}</button>`,
  );
  $("dialog .primary").onclick = () => {
    const mic = $("dialog input").checked;
    const tracks = mic ? ["system", "mic"] : ["system"];
    modal(
      start,
      `<p>${noMic}</p>${tracks.map((track) => `<div class="track">${track === "mic" ? tr("Moi", "Me") : tr("Autres", "Others")}<canvas aria-hidden="true"></canvas></div>`).join("")}
  <div class="actions"><button class="light">Pause</button><button class="primary">${tr("Terminer", "Finish")}</button></div>`,
    );
    const meters = [...dialog.querySelectorAll("canvas")].map((canvas, i) =>
      PixelMeter.mount(canvas, {
        pitch: 4,
        fade: 18,
        tone: i ? "mint" : "blue",
        loop: true,
        adaptive: true,
      }),
    );
    let paused = false;
    const play = () => meters.forEach((meter, i) => meter.speak(tracks[i], 0));
    play();
    $("dialog .light").onclick = (e) => {
      paused = !paused;
      e.currentTarget.textContent = paused ? tr("Reprendre", "Resume") : "Pause";
      if (paused) meters.forEach((m) => m.stop());
      else play();
    };
    $("dialog .primary").onclick = () => {
      dialog.close();
      notify(tr("Fin de la simulation", "Simulation finished"));
    };
    dialog.addEventListener("close", () => meters.forEach((m) => m.destroy()), { once: true });
  };
}

const entries = [
  [
    tr(
      "Bonjour Lou,\n\nLa livraison est confirmée pour jeudi matin. Peux-tu prévenir l’équipe et mettre à jour le calendrier ?\n\nMerci, Jules",
      "Hi Lou,\n\nDelivery is confirmed for Thursday morning. Could you let the team know and update the calendar?\n\nThanks, Jules",
    ),
    "11:42",
    "Mail",
  ],
  [
    tr(
      "Je te retrouve devant le studio dans dix minutes.",
      "I’ll meet you outside the studio in ten minutes.",
    ),
    "10:18",
    "Messages",
  ],
  [
    tr(
      "Revoir la grille du site, préparer les visuels et tester la version sombre.",
      "Review the site grid, prepare artwork and test dark mode.",
    ),
    "09:53",
    "Notes",
  ],
  [
    tr(
      "Merci pour les documents. Je vous envoie la première version avant midi.",
      "Thanks for the documents. I’ll send the first draft before noon.",
    ),
    "09:21",
    "Mail",
  ],
  [
    tr(
      "Le prototype est prêt. Vous pouvez me laisser vos retours ici.",
      "The prototype is ready. Leave your comments here.",
    ),
    "17:46",
    "Slack",
  ],
  [
    tr(
      "Réserver la salle du deuxième étage pour la revue de projet.",
      "Book the room on the second floor for the project review.",
    ),
    "15:08",
    "Notes",
  ],
];
const removed = [];
let inTrash = false;
function dictations() {
  const items = inTrash ? removed : entries;
  const latest = entries[0];
  page(`${title(`<button id="bin" class="light">${inTrash ? icon(9) + labels[0] : icon(12) + trash + " · " + removed.length}</button>`)}
 ${search()}`);
  $("#bin").onclick = () => {
    inTrash = !inTrash;
    query[0] = "";
    dictations();
    $("#bin").focus();
  };
  bindSearch(items, (ids) => {
    const featured = !inTrash && !query[0] && latest;
    $("#results").innerHTML =
      `${featured ? `<div class="latest grain-corner"><div class="micro">${tr("Dernière dictée", "Latest dictation")} <time>${latest[1]}</time></div><p class="latestText">${latest[0]}</p><button class="light" id="copy">${icon(11)}${copy}</button></div>` : ""}
  <h2 class="micro">${inTrash ? trash : tr("Historique", "History")}</h2>
  ${ids.map((i) => `<div class="dhrow" data-i="${i}"><button class="dhopen"><time>${items[i][1]}</time><span class="excerpt">${items[i][0]}</span></button><button class="tool" aria-label="${copy}">${icon(11)}</button><button class="tool" aria-label="${inTrash ? undo : erase}">${icon(inTrash ? "undo" : 12)}</button></div>`).join("")}`;
    if (featured) $("#copy").onclick = () => copyText(latest[0]);
    document.querySelectorAll(".dhrow").forEach((el) => {
      const i = +el.dataset.i;
      const [open, copyButton, move] = el.querySelectorAll("button");
      open.onclick = () => modal(items[i][2], `<p class="latestText">${items[i][0]}</p>`);
      copyButton.onclick = () => copyText(items[i][0]);
      move.onclick = () => {
        const dest = inTrash ? entries : removed;
        dest.unshift(items.splice(i, 1)[0]);
        dictations();
        $("#bin").focus();
      };
    });
  });
  if (!items.length)
    $("#results").innerHTML = `<p>${tr("Aucune dictée ici.", "No dictations here.")}</p>`;
}

const modeList = [
  [
    tr("Nettoyage", "Clean up"),
    tr("Supprime les hésitations", "Remove filler words"),
    1,
    "#2264ef",
  ],
  ["Message", "Messages, Slack", 15, "#684ace"],
  [tr("Courriel", "Email"), "Mail", 16, "#007965"],
  ["Note", "Notes", 4, "#ba5506"],
  [tr("Voix brute", "Raw voice"), tr("Sans mise en forme", "No formatting"), 14, "#a331a6"],
  [
    tr("Consigne", "Instruction"),
    tr("Appliquer à la sélection", "Apply to selection"),
    2,
    "#08768a",
  ],
];
let active = 0;
function modes() {
  page(`${title(`<button class="primary">＋ ${tr("Nouveau mode", "New mode")}</button>`)}
 <p>${tr("Choisissez le format de vos dictées et les apps qui l’activent.", "Choose how to format dictations and which apps activate a mode.")}</p>
 ${modeList.map(([name, detail, symbol, hue], i) => `<div class="dhrow modeRow"><button class="dhopen" aria-pressed="${i === active}"><span class="modeGlyph" style="--hue:${hue}">${icon(symbol)}</span><span class="text">${safe(name)}<small>${safe(detail)}</small></span>${i === active ? `<small class="isActive">${tr("Actif", "Active")}</small>` : ""}</button><div class="dhbuttons"><button class="tool" aria-label="${tr("Modifier", "Edit")}">${icon(1)}</button><button class="tool" aria-label="${tr("Dupliquer", "Duplicate")}">${icon(11)}</button></div></div>`).join("")}`);
  function edit(i) {
    editor(
      labels[1],
      tr("Nom du mode", "Mode name"),
      tr("Traitement", "Formatting"),
      modeList[i],
      ([name, detail]) => {
        modeList[i] = [name, detail, ...(modeList[i] || modeList[0]).slice(2)];
        modes();
      },
    );
  }
  $(".primary").onclick = () => edit(modeList.length);
  document.querySelectorAll(".modeRow").forEach((el, i) => {
    const [activate, change, duplicate] = el.querySelectorAll("button");
    activate.onclick = () => {
      active = i;
      modes();
      $(".dhopen[aria-pressed=true]").focus();
    };
    change.onclick = () => edit(i);
    duplicate.onclick = () => {
      modeList.push([...modeList[i]]);
      modes();
      main.scrollTop = main.scrollHeight;
    };
  });
}
function editor(heading, key, value, row, save) {
  modal(
    heading,
    `<form><label class="field">${key}<input required name="key" maxlength="60" value="${safe(row?.[0] || "")}"></label><label class="field">${value}<input required name="value" maxlength="100" value="${safe(row?.[1] || "")}"></label><button class="primary">${tr("Enregistrer", "Save")}</button></form>`,
  );
  const form = dialog.querySelector("form");
  form.querySelector("input").focus();
  form.onsubmit = (e) => {
    e.preventDefault();
    const data = [...new FormData(form).values()].map((value) => value.trim());
    if (!data.every(Boolean)) return;
    dialog.close();
    save(data);
  };
}
const recordings = [
  [
    tr("Entretien avec Jules", "Interview with Jules"),
    "12:47",
    tr("On décale la livraison à jeudi.", "We’re moving delivery to Thursday."),
    tr("Je préviens l’équipe.", "I’ll let the team know."),
  ],
  [
    tr("Présentation du projet", "Project presentation"),
    "08:25",
    tr("Bienvenue à la présentation.", "Welcome to the presentation."),
    tr("Commençons par le calendrier.", "Let’s start with the schedule."),
  ],
];
function files() {
  page(
    `<section class="mk">${title()}<div class="fx-drop">${icon(2)}<strong>${tr("Fichier audio ou vidéo", "Audio or video file")}</strong><button class="light">${tr("Essayer un exemple", "Try an example")}</button></div>${search()}</section>`,
  );
  $(".fx-drop button").onclick = () => transcript(0);
  bindSearch(recordings, (ids) => {
    $("#results").innerHTML =
      `<h2>${today}</h2>` +
      ids
        .map(
          (i) =>
            `<button class="row">${stamps[i]}<span class="text">${recordings[i][0]}<small>${recordings[i][1]}</small></span>${icon(8)}</button>`,
        )
        .join("");
    document
      .querySelectorAll(".row")
      .forEach((b, j) => (b.onclick = () => transcript(ids[j])));
  });
}
function transcript(i) {
  const [name, duration, ...lines] = recordings[i];
  const [min, seconds] = duration.split(":").map(Number);
  const length = min * 60 + seconds;
  const play = tr("Lire", "Play");
  const time = (t) =>
    [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, "0")).join(":");
  page(`<section class="mk"><button class="back">${icon(9)}${labels[2]}</button><h1>${name}</h1>
 <small>${tr("Lecture simulée · Sans son", "Simulated playback · No audio")}</small>
 <div class="fx-player"><button class="light">${play}</button><time>00:00</time><input type="range" min="0" max="${length}" value="0" aria-label="${tr("Position de lecture", "Playback position")}"><time>${duration}</time></div>
 ${lines.map((text, j) => `<div class="mk-passage"><button>${time(j * 3)}</button><span>${text}</span></div>`).join("")}
 <label class="field">${tr("Modifier la transcription", "Edit transcript")}<textarea>${safe(lines.join("\n"))}</textarea></label>
 <button class="primary">${copy}</button></section>`);
  const slider = $("input"),
    label = $("time"),
    toggle = $(".light");
  let timer;
  function update() {
    label.textContent = time(+slider.value);
    if (+slider.value >= length) stop();
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    toggle.textContent = play;
  }
  slider.oninput = update;
  toggle.onclick = () => {
    if (timer) return stop();
    if (+slider.value >= length) slider.value = 0;
    toggle.textContent = "Pause";
    timer = setInterval(() => {
      if (!slider.isConnected) return stop();
      if (document.hidden) return;
      slider.value = +slider.value + 1;
      update();
    }, 1000);
  };
  document.querySelectorAll(".mk-passage button").forEach(
    (b, j) =>
      (b.onclick = () => {
        slider.value = j * 3;
        update();
      }),
  );
  $(".primary").onclick = () => copyText($("textarea").value);
  $(".back").onclick = () => {
    stop();
    files();
  };
  $(".back").focus();
}
const words = [
  ["Klythi", tr("cliti, clitie", "cleethy, cleety")],
  ["RGAA", "R G A A"],
  ["Lou Martin", "lou martin"],
  ["Villeurbanne", "ville urbaine"],
];
function vocabulary() {
  const add = tr("Ajouter un terme", "Add term");
  page(`${title(`<button class="primary">＋ ${add}</button>`)}${search()}`);
  function edit(i) {
    editor(
      labels[4],
      tr("Terme", "Term"),
      tr("Prononciations", "Pronunciations"),
      words[i],
      (row) => {
        words[i] = row;
        query[4] = "";
        vocabulary();
      },
    );
  }
  $(".primary").onclick = () => edit(words.length);
  bindSearch(words, (ids) => {
    $("#results").innerHTML = ids
      .map(
        (i) =>
          `<button class="row">${icon(4)}<span class="text">${safe(words[i][0])}<small>${safe(words[i][1])}</small></span>${icon(8)}</button>`,
      )
      .join("");
    document.querySelectorAll(".row").forEach((b, j) => (b.onclick = () => edit(ids[j])));
  });
}
const options = [
  [tr("Lancer au démarrage", "Launch at startup"), false],
  [tr("Détecter les réunions", "Detect meetings"), true],
  [
    tr("Transcrire en direct pendant l’enregistrement", "Transcribe live while recording"),
    true,
  ],
  [tr("Afficher les notifications", "Show notifications"), true],
  [tr("Garder l’audio des dictées", "Keep dictation audio"), false],
];
function settings() {
  page(
    `${title()}<p>${tr("Ces réglages concernent uniquement cette démo.", "These settings apply to this demo only.")}</p>${search()}`,
  );
  bindSearch(options, (ids) => {
    $("#results").innerHTML = ids
      .map(
        (i) =>
          `<div class="config"><span>${options[i][0]}</span><button aria-label="${options[i][0]}" class="switch" role="switch" aria-checked="${options[i][1]}"></button></div>`,
      )
      .join("");
    document.querySelectorAll(".switch").forEach(
      (b, j) =>
        (b.onclick = () => {
          const row = options[ids[j]];
          row[1] = !row[1];
          b.setAttribute("aria-checked", String(row[1]));
        }),
    );
  });
}
const engines = [
  ["Canary v2", 706],
  ["Canary 180M Flash", 208],
  ["Whisper large-v3", 2400],
];
let engine = 0;
function models() {
  page(
    `${title()}<p>${tr("Choisissez un modèle de transcription. Aucun téléchargement dans la démo.", "Choose a transcription model. This demo does not download anything.")}</p>${engines.map(([name, size], i) => `<button class="row" aria-pressed="${engine === i}">${icon(6)}<span class="text">${name}<small>${size} ${tr("Mo", "MB")}</small></span>${engine === i ? tr("Utilisé", "In use") : tr("Choisir", "Select")}</button>`).join("")}`,
  );
  document.querySelectorAll(".row").forEach(
    (button, i) =>
      (button.onclick = () => {
        engine = i;
        models();
        $(".row[aria-pressed=true]").focus();
      }),
  );
}
navigate(3);

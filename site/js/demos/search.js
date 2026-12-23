import { tr } from "../langue.js";
import { clean, safe, icon } from "./icones-app.js?v=3";
// One local search control for lists, the command palette and the transcript editor.
export const AppSearch = (() => {
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ F" : "Ctrl F";
  const glyph = (d) =>
    `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const normalize = (text) => clean(text).replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  const matches = (text, term) => normalize(text).includes(normalize(term));
  function field(
    id,
    label,
    value = "",
    { inline = false, question = false, autofocus = false } = {},
  ) {
    const prefix = question ? "mk" : id;
    const hint = question
      ? tr("Appuyez sur Entrée pour poser une question.", "Press Enter to ask a question.")
      : tr(
          "Appuyez sur Entrée pour aller au premier résultat.",
          "Press Enter to go to the first result.",
        );
    return `<div class="app-search" ${question ? "" : 'role="search" aria-label="' + label + '"'}>
   <div class="search-field">
    ${icon(7)}
    <input id="${id}" aria-label="${label}" placeholder="${label}…" value="${safe(value)}"
     ${inline ? 'type="search"' : `type="text" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${prefix}-suggestions" aria-describedby="${prefix}-help"`}
     inputmode="search" enterkeyhint="search" autocomplete="off" spellcheck="false" aria-keyshortcuts="Control+F Meta+F" ${autofocus ? "autofocus" : ""}>
    ${inline ? "" : `<kbd aria-hidden="true">${shortcut}</kbd>`}
    <button type="button" class="search-clear${question ? " mk-clear" : ""}" aria-label="${tr("Effacer la recherche", "Clear search")}" title="${tr("Effacer la recherche", "Clear search")}">${glyph("M6 6l12 12M6 18 18 6")}</button>
    ${question ? `<button type="submit" class="mk-submit" aria-label="${tr("Poser la question", "Ask a question")}" title="${tr("Poser la question", "Ask a question")} (${tr("Entrée", "Enter")})">${glyph("M20 5v8H4m6-6-6 6 6 6")}</button>` : ""}
   </div>
   ${
     inline
       ? ""
       : `<span class="search-sr" id="${prefix}-help">${tr("La saisie filtre les résultats. Utilisez les flèches pour choisir une suggestion.", "Type to filter. Use the arrow keys to choose a suggestion.")} ${hint}</span>
   <div class="search-suggest${question ? " mk-suggest" : ""}" hidden>
    <div class="search-caption" id="${prefix}-caption"></div>
    <div id="${prefix}-suggestions" role="listbox" aria-labelledby="${prefix}-caption"></div>
   </div>`
   }
   ${inline ? "" : `<span class="search-sr" id="${prefix}-status" role="status"></span>`}
  </div>`;
  }
  function bind(id, { change, suggestions, caption, submit, first, escape }) {
    const input = document.getElementById(id);
    const root = input.closest(".app-search"),
      clear = root.querySelector(".search-clear");
    const menu = root.querySelector(".search-suggest"),
      list = menu?.querySelector("[role=listbox]");
    let current = -1,
      values = [];
    function placeMenu() {
      const pane = input.closest("main").getBoundingClientRect();
      const bar = root.getBoundingClientRect();
      const above = bar.top - Math.max(0, pane.top) - 12;
      const below = Math.min(innerHeight, pane.bottom) - bar.bottom - 12;
      const up = below < menu.scrollHeight + 2 && above > below;
      menu.classList.toggle("above", up);
      menu.style.maxHeight = Math.max(96, Math.floor(up ? above : below)) + "px";
      menu.scrollTop = 0;
    }
    function highlight(index) {
      current = index;
      Array.from(list.children).forEach((el, i) =>
        el.setAttribute("aria-selected", String(index === i)),
      );
      if (index === -1) input.removeAttribute("aria-activedescendant");
      else input.setAttribute("aria-activedescendant", list.children[index].id);
    }
    function close() {
      if (!menu) return;
      menu.hidden = true;
      input.setAttribute("aria-expanded", "false");
      highlight(-1);
    }
    function suggest() {
      if (!menu || input.value || !menu.hidden) return;
      values = [...new Set(suggestions().filter(Boolean))].slice(0, 3);
      if (!values.length) return;
      root.querySelector(".search-caption").innerHTML = caption;
      const prefix = list.id.replace(/-suggestions$/, "");
      list.innerHTML = values
        .map(
          (text, i) =>
            `<div role="option" aria-selected="false" id="${prefix}-prompt-${i}"><span>${safe(text)}</span>${glyph("M6 6h12v12M6 6l12 12")}</div>`,
        )
        .join("");
      menu.hidden = false;
      placeMenu();
      input.setAttribute("aria-expanded", "true");
    }
    function update() {
      close();
      change(input.value);
    }
    function reset() {
      input.value = "";
      input.focus();
      update();
    }
    function commit() {
      // Find and replace preserves literal spaces.
      if (!menu) return submit?.(input.value);
      if (current >= 0) {
        input.value = values[current];
        input.focus({ preventScroll: true });
        if (!submit) return update();
      }
      if (!input.value.trim()) {
        reset();
        suggest();
        return;
      }
      close();
      if (submit) submit(input.value.trim());
      else first?.()?.focus();
    }
    root.querySelector(".search-field").onclick = (e) => {
      if (!e.target.closest("button,input")) {
        input.focus();
        suggest();
      }
    };
    if (menu) {
      input.onfocus = input.onclick = suggest;
      input.onblur = close;
      menu.onmousedown = (e) => e.preventDefault();
      list.onclick = (e) => {
        const option = e.target.closest("[role=option]");
        if (option) {
          highlight(Array.from(list.children).indexOf(option));
          commit();
        }
      };
    }
    if (input.form?.matches("[role=search]"))
      input.form.onsubmit = (e) => {
        e.preventDefault();
        commit();
      };
    clear.onclick = reset;
    input.oninput = update;
    input.onkeydown = (e) => {
      if (e.isComposing || e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (!input.value && !menu && !escape) return;
        e.preventDefault();
        e.stopPropagation();
        if (menu && !menu.hidden) close();
        else if (input.value) reset();
        else if (escape) escape();
        else input.blur();
      } else if (e.key === "Enter" && (menu || submit)) {
        e.preventDefault();
        commit();
      } else if (menu && !input.value && ["ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        suggest();
        if (menu.hidden) return;
        const down = e.key === "ArrowDown",
          n = values.length;
        highlight(current < 0 ? (down ? 0 : n - 1) : (current + (down ? 1 : -1) + n) % n);
        list.children[current].scrollIntoView({ block: "nearest" });
      }
    };
  }
  function status(id, count) {
    const input = document.getElementById(id);
    const el = input.closest(".app-search").querySelector("[role=status]");
    el.textContent = input.value.trim()
      ? count + tr(" résultat", " result") + (count === 1 ? "" : "s")
      : "";
  }
  function empty(id, hint = "") {
    return `<div class="search-empty"><p>${tr("Aucun résultat pour cette recherche.", "No results for this search.")}${hint ? " " + hint : ""}</p><button class="quiet" type="button" data-reset-search="${id}">${tr("Effacer la recherche", "Clear search")}</button></div>`;
  }
  document.addEventListener("click", (e) => {
    const id = e.target.closest("[data-reset-search]")?.dataset.resetSearch;
    if (id)
      document
        .getElementById(id)
        .closest(".app-search")
        .querySelector(".search-clear")
        .click();
  });
  document.addEventListener("keydown", (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      !(e.ctrlKey || e.metaKey) ||
      e.shiftKey ||
      e.altKey ||
      e.key.toLowerCase() !== "f"
    )
      return;
    const scope = document.querySelector("dialog[open]") || document.querySelector("article");
    const input = scope?.querySelector(".app-search input");
    if (!input?.getClientRects().length) return;
    e.preventDefault();
    input.focus();
    input.select();
    input.scrollIntoView({ block: "nearest" });
  });
  return { field, bind, matches, status, empty };
})();

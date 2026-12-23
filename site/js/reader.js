(() => {
  const one = (q) => document.querySelector(q),
    all = (q) => [...document.querySelectorAll(q)];
  const en = document.documentElement.lang === "en";
  const menu = one("#menu"),
    links = one("#links"),
    index = one(".index-toggle");
  const mobile = matchMedia("(max-width:860px)");
  function openMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    links.classList.toggle("open", open);
    if (open) links.querySelector("a").focus({ preventScroll: true });
  }
  menu.addEventListener("click", () =>
    openMenu(menu.getAttribute("aria-expanded") !== "true"),
  );
  document.addEventListener("click", (e) => {
    if (!menu.contains(e.target)) openMenu(false);
  });
  document.addEventListener("focusin", (e) => {
    if (!e.target.closest(".mast")) openMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (links.classList.contains("open")) {
      openMenu(false);
      menu.focus();
    } else if (index?.getAttribute("aria-expanded") === "true") {
      index.setAttribute("aria-expanded", "false");
      index.focus();
    }
  });
  mobile.addEventListener("change", () => {
    openMenu(false);
    index?.setAttribute("aria-expanded", "false");
  });
  // Cloudflare removes unpublished release articles. Build the index only
  // from the articles that actually reached the browser.
  if (index && one(".releases")) {
    const container = one("#index");
    for (const article of all("article[data-note]")) {
      const a = document.createElement("a");
      a.href = "#" + article.id;
      const date = document.createElement("span");
      date.textContent = article.querySelector("time").textContent;
      a.append(date, article.querySelector("h2").textContent);
      container.append(a);
    }
    one(".contents").hidden = !container.childElementCount;
  }
  if (index && one("#index a")) {
    const anchors = all("#index a");
    const targets = anchors.map((a) =>
      document.getElementById(decodeURIComponent(a.hash.slice(1))),
    );
    const lang = one("#language"),
      other = new URL(lang.href);
    const sections = all("[data-section]");
    const foreign = sections.map((item) => item.dataset.alternate || item.id);
    let current = -2,
      queued = false;
    index.addEventListener("click", () =>
      index.setAttribute(
        "aria-expanded",
        String(index.getAttribute("aria-expanded") !== "true"),
      ),
    );
    function select(i) {
      if (current === i) return;
      current = i;
      anchors.forEach((a, n) => {
        if (n === Math.max(i, 0)) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
      other.hash = i < 0 ? "" : foreign[i];
      lang.setAttribute("href", lang.getAttribute("href").split("#")[0] + other.hash);
    }
    function update() {
      queued = false;
      const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      const id = decodeHash();
      let i = targets.findLastIndex(
        (t) =>
          t.getBoundingClientRect().top <= Math.max(132, Math.min(190, innerHeight * 0.28)),
      );
      if (bottom) {
        const pinned = targets.findIndex(
          (t) => t.id === id && t.getBoundingClientRect().top >= -1,
        );
        i = pinned < 0 ? targets.length - 1 : pinned;
      }
      if (i < 0 && scrollY > 0 && targets[0].getBoundingClientRect().top < innerHeight * 0.5)
        i = 0;
      select(i);
    }
    function schedule() {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    }
    function decodeHash() {
      try {
        return decodeURIComponent(location.hash.slice(1));
      } catch {
        return "";
      }
    }
    for (const name of ["scroll", "resize", "pageshow", "hashchange"])
      window.addEventListener(name, schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(one(".reading"));
    for (const [i, anchor] of anchors.entries())
      anchor.addEventListener("click", () => {
        index.setAttribute("aria-expanded", "false");
        targets[i].tabIndex = -1;
        targets[i].focus({ preventScroll: true });
        select(i);
      });
    document.fonts.ready.then(schedule);
    update();
  }
  const gallery = one("#gallery");
  if (!gallery) return;
  const shots = all(".capture"),
    image = one("#shot"),
    counter = one("#counter");
  let active = 0,
    opener;
  function show(i) {
    active = (i + shots.length) % shots.length;
    const shot = shots[active];
    one("#shot-title").textContent = shot.dataset.label;
    counter.textContent = active + 1 + " / " + shots.length;
    image.alt = shot.dataset.alt;
    image.src = shot.href;
  }
  if (gallery.showModal)
    shots.forEach((link, i) => {
      link.setAttribute("aria-haspopup", "dialog");
      link.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        opener = link;
        show(i);
        gallery.showModal();
      });
    });
  all("[data-step]").forEach((button) =>
    button.addEventListener("click", () => show(active + Number(button.dataset.step))),
  );
  one("[data-close]").addEventListener("click", () => gallery.close());
  gallery.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      show(active + (e.key === "ArrowLeft" ? -1 : 1));
    }
  });
  gallery.addEventListener("close", () => opener?.focus({ preventScroll: true }));
  gallery.addEventListener("click", (e) => {
    if (e.target === gallery) gallery.close();
  });
  let previous, timer;
  all("[data-copy]").forEach((button) => {
    button.hidden = false;
    button.addEventListener("click", async () => {
      const address = one("[rel=canonical]").href + "#" + button.dataset.copy;
      const message = one("#notice");
      clearTimeout(timer);
      previous?.classList.remove("copied");
      try {
        await navigator.clipboard.writeText(address);
        message.textContent = en ? "Link copied" : "Lien copié";
        button.classList.add("copied");
        previous = button;
      } catch {
        message.textContent = address;
        const range = document.createRange();
        range.selectNodeContents(message);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
      timer = setTimeout(
        () => {
          message.textContent = "";
          button.classList.remove("copied");
        },
        message.textContent === address ? 9500 : 1800,
      );
    });
  });
})();

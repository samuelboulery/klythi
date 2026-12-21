(() => {
  const root = document.documentElement;
  const english = root.lang === "en";
  const controls = document.querySelectorAll("[data-theme-toggle]");
  function applyTheme() {
    const dark = root.classList.contains("dark");
    document.querySelector("meta[name=theme-color]").content = dark ? "#050a14" : "#f4f7fc";
    controls.forEach((button) => {
      const label = dark
        ? english
          ? "Switch to light mode"
          : "Passer en mode clair"
        : english
          ? "Switch to dark mode"
          : "Passer en mode sombre";
      button.setAttribute("aria-label", label);
      button.title = label;
      button.textContent = label;
    });
    document.dispatchEvent(new CustomEvent("trame", { detail: dark ? "dark" : "light" }));
  }
  controls.forEach((button) =>
    button.addEventListener("click", () => {
      const value = root.classList.toggle("dark") ? "dark" : "light";
      try {
        localStorage.setItem("klythi.trame.theme", value);
      } catch {
        /* Storage is optional. */
      }
      const url = new URL(location.href);
      if (url.searchParams.has("theme")) {
        url.searchParams.set("theme", value);
        history.replaceState(history.state, "", url);
      }
      applyTheme();
    }),
  );
  applyTheme();
})();

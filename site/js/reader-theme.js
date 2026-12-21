// Read before layout to avoid flashing the light theme.
const root = document.documentElement;
root.classList.add("js");
let theme = new URLSearchParams(location.search).get("theme");
if (!theme) {
  try {
    theme = localStorage.getItem("klythi.trame.theme");
  } catch {
    /* Storage is optional. */
  }
}
root.classList.toggle("dark", theme === "dark");

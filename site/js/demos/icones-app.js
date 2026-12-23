const symbols = {
  play: "M6 3l14 9-14 9z",
  pause: "M8 4v16M16 4v16",
  undo: "M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v3",
  settings:
    "M10.4 2L13.6 2 14.06 4.58A7.7 7.7 0 0 1 15.79 5.3L17.94 3.8L20.2 6.06 18.7 8.21A7.7 7.7 0 0 1 19.42 9.94L22 10.4L22 13.6 19.42 14.06A7.7 7.7 0 0 1 18.7 15.79L20.2 17.94L17.94 20.2 15.79 18.7A7.7 7.7 0 0 1 14.06 19.42L13.6 22L10.4 22 9.94 19.42A7.7 7.7 0 0 1 8.21 18.7L6.06 20.2L3.8 17.94 5.3 15.79A7.7 7.7 0 0 1 4.58 14.06L2 13.6L2 10.4 4.58 9.94A7.7 7.7 0 0 1 5.3 8.21L3.8 6.06L6.06 3.8 8.21 5.3A7.7 7.7 0 0 1 9.94 4.58L10.4 2ZM12 8.6a3.4 3.4 0 1 1 0 6.8a3.4 3.4 0 1 1 0-6.8Z",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3",
  meeting:
    "M3 20v-2a5 5 0 0 1 10 0v2M5 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 4a3 3 0 0 1 0 6M16 13a5 5 0 0 1 5 5v2",
  keyboard:
    "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8",
  type: "M4 8V5h16v3M12 5v14m-4 0h8",
  folder:
    "M3 7V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18",
  history: "M3 4v5h5M3.55 9a9 9 0 1 1 .3 7M12 7v5l3.5 2",
  sliders: "M3 7h6m4 0h8M3 17h10m4 0h4M9 5h4v4H9zM13 15h4v4h-4z",
  bell: "M6 10a6 6 0 0 1 12 0c0 3 .55 4.65 2.2 6.3a.7.7 0 0 1-.5 1.2H4.3a.7.7 0 0 1-.5-1.2C5.45 14.65 6 13 6 10ZM12 2v2M10 20.25a2.3 2.3 0 0 0 4 0",
  appearance: "M12 2.75a9.25 9.25 0 1 1 0 18.5 9.25 9.25 0 1 1 0-18.5ZM12 3v18M15 6v12M18 8v8",
  info: "M12 2.75a9.25 9.25 0 1 1 0 18.5 9.25 9.25 0 1 1 0-18.5ZM12 7.5v.25M10.5 11H12v5.5m-1.5 0h3",
  external:
    "M14 3.5h6.5V10m0-6.5L11 13M10 5H5.5A2 2 0 0 0 3.5 7v11.5a2 2 0 0 0 2 2H17a2 2 0 0 0 2-2V14",
};
const icons = [
  "M3 9v6m4-10v14m5-17v20m5-16v12m4-9v6",
  "M3 18 15 6l3 3L6 21zM12 9l3 3M5 2v6M2 5h6M19 14v6m-3-3h6",
  "M5 2h10l4 4v16H5zM14 2v6h5M9 12h6m-6 4h6",
  symbols.meeting,
  "M19 3H7Q4 3 4 6v14q0-3 3-3h12zM4 20q0 1 3 1h12M9 13l3-7 3 7m-5-2h4",
  symbols.settings,
  "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
  "M10 3a7 7 0 1 0 .01 0M15 15l6 6",
  "M10 6l6 6-6 6",
  "M15 6l-6 6 6 6",
  "M12 3a9 9 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0",
];
function icon(i) {
  return (
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    (symbols[i] || icons[i]) +
    '"/></svg>'
  );
}
icons.push(
  "M9 8h11v13H9zM15 5V3H4v13h2",
  "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  "M9 6a3 3 0 0 1 6 0v6a3 3 0 1 1-6 0zM5 11a7 7 0 1 0 14 0m-7 7v4m-3 0h6",
  "M3 4h18v13H9l-6 4z",
  "M3 5h18v14H3zM3 5l9 8 9-8",
  "M4 6l6 6-6 6m8 0h8",
  "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M3 12h18M12 3q-7 9 0 18 7-9 0-18",
  "M4 5h2m4 0h10M4 12h2m4 0h10M4 19h2m4 0h10",
  "M3 5h18M3 11h12M3 17h8m7-4v8m-4-4h8",
  "M12 5Q7 0 5 7q-6 4-1 9 1 7 8 4 7 3 8-4 5-5-1-9-2-7-7-2v15M5 7l3 2m11-2-3 2M4 16l4-2m12 2-4-2",
);
function safe(t) {
  return String(t)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
const clean = (t) =>
  t
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const $ = (selector) => document.querySelector(selector);

export { icon, clean, safe, $ };

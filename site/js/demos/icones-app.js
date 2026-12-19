// Icônes des rubriques, copiées de l’app (src/ui/icones/traces.ts, symboles de
// src/app/navigation.ts SYMBOLES_RUBRIQUES), carré de 24, traits de 1,6.
// À regénérer si l’app change ses icônes.

const RUBRIQUES = {
  "dictees": {
    "traits": [
      "M4 9.5V14.5",
      "M8 6.5V17.5",
      "M12 4.5V19.5",
      "M16 6.5V17.5",
      "M20 9.5V14.5"
    ]
  },
  "modes": {
    "traits": [
      "M5.2 18.8 14.4 9.6",
      "M6.3 16.2 7.8 17.7"
    ],
    "pleins": [
      "M18.6 2.4Q19.26 4.74 21.6 5.4Q19.26 6.06 18.6 8.4Q17.94 6.06 15.6 5.4Q17.94 4.74 18.6 2.4Z",
      "M20.3 10.1Q20.72 11.58 22.2 12Q20.72 12.42 20.3 13.9Q19.88 12.42 18.4 12Q19.88 11.58 20.3 10.1Z",
      "M4.8 4.5Q5.17 5.83 6.5 6.2Q5.17 6.57 4.8 7.9Q4.43 6.57 3.1 6.2Q4.43 5.83 4.8 4.5Z"
    ]
  },
  "transcriptions": {
    "traits": [
      "M6 3.2h7.5L18 7.7V20a0.8 0.8 0 0 1-0.8 0.8H6A0.8 0.8 0 0 1 5.2 20V4A0.8 0.8 0 0 1 6 3.2Z",
      "M13.2 3.4v4.4H17.8",
      "M8 12H15",
      "M8 15H15",
      "M8 18H12"
    ]
  },
  "reunions": {
    "traits": [
      "M9.2 4.9A3.3 3.3 0 1 1 9.2 11.5A3.3 3.3 0 1 1 9.2 4.9Z",
      "M3.8 20.4v-1.3a5.4 5.4 0 0 1 10.8 0v1.3"
    ],
    "derriere": {
      "traits": [
        "M16.8 6.7A2.5 2.5 0 1 1 16.8 11.7A2.5 2.5 0 1 1 16.8 6.7Z",
        "M21.6 20.4v-1.4a4.2 4.2 0 0 0-3.3-4"
      ],
      "masque": [
        "M9.2 3.6A4.6 4.6 0 1 1 9.2 12.8A4.6 4.6 0 1 1 9.2 3.6Z",
        "M3.8 20.4v-1.3a5.4 5.4 0 0 1 10.8 0v1.3"
      ]
    }
  },
  "vocabulaire": {
    "traits": [
      "M6.4 3.4H18.6V17.4H6.4A2 2 0 0 0 4.4 19.4V5.4A2 2 0 0 1 6.4 3.4Z",
      "M4.4 19.4A2 2 0 0 0 6.4 21.4H18.6V17.4",
      "M9.4 13.4 11.6 7.2H12.2L14.4 13.4",
      "M10.2 11.2H13.6"
    ]
  },
  "reglages": {
    "traits": [
      "M10.507 3.531A8.6 8.6 0 0 1 13.493 3.531L13.764 5.848A6.4 6.4 0 0 1 15.103 6.402L16.933 4.955A8.6 8.6 0 0 1 19.045 7.067L17.598 8.897A6.4 6.4 0 0 1 18.152 10.236L20.469 10.507A8.6 8.6 0 0 1 20.469 13.493L18.152 13.764A6.4 6.4 0 0 1 17.598 15.103L19.045 16.933A8.6 8.6 0 0 1 16.933 19.045L15.103 17.598A6.4 6.4 0 0 1 13.764 18.152L13.493 20.469A8.6 8.6 0 0 1 10.507 20.469L10.236 18.152A6.4 6.4 0 0 1 8.897 17.598L7.067 19.045A8.6 8.6 0 0 1 4.955 16.933L6.402 15.103A6.4 6.4 0 0 1 5.848 13.764L3.531 13.493A8.6 8.6 0 0 1 3.531 10.507L5.848 10.236A6.4 6.4 0 0 1 6.402 8.897L4.955 7.067A8.6 8.6 0 0 1 7.067 4.955L8.897 6.402A6.4 6.4 0 0 1 10.236 5.848L10.507 3.531Z",
      "M12 9.3A2.7 2.7 0 1 1 12 14.7A2.7 2.7 0 1 1 12 9.3Z"
    ]
  },
  "modeles": {
    "traits": [
      "M7.2 7.2H16.8V16.8H7.2Z",
      "M10 10H14V14H10Z",
      "M9.6 4V7.2",
      "M14.4 4V7.2",
      "M9.6 16.8V20",
      "M14.4 16.8V20",
      "M4 9.6H7.2",
      "M4 14.4H7.2",
      "M16.8 9.6H20",
      "M16.8 14.4H20"
    ]
  }
};

const NS = "http://www.w3.org/2000/svg";
let compteur = 0;

const chemin = (d, attrs = {}) => {
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", d);
  for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
  return p;
};

/** Icône d’une rubrique de la barre latérale (dictees, modes, transcriptions,
    reunions, vocabulaire, reglages, modeles), cachée des lecteurs d’écran. */
export function iconeRubrique(id, cote = 16) {
  const t = RUBRIQUES[id] ?? { traits: [] };
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({
    viewBox: "0 0 24 24", width: String(cote), height: String(cote), fill: "none",
    stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round",
    "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false",
  })) svg.setAttribute(k, v);
  if (t.derriere) {
    compteur += 1;
    const id = `icone-masque-${compteur}`;
    const masque = document.createElementNS(NS, "mask");
    for (const [k, v] of Object.entries({ id, maskUnits: "userSpaceOnUse", x: "0", y: "0", width: "24", height: "24" })) masque.setAttribute(k, v);
    const fond = document.createElementNS(NS, "rect");
    for (const [k, v] of Object.entries({ width: "24", height: "24", fill: "white", stroke: "none" })) fond.setAttribute(k, v);
    masque.append(fond, ...t.derriere.masque.map((d) => chemin(d, { fill: "black", stroke: "black", "stroke-width": "3.4" })));
    const g = document.createElementNS(NS, "g");
    g.setAttribute("mask", `url(#${id})`);
    g.append(...t.derriere.traits.map((d) => chemin(d)));
    svg.append(masque, g);
  }
  svg.append(...t.traits.map((d) => chemin(d)));
  if (t.pleins) svg.append(...t.pleins.map((d) => chemin(d, { fill: "currentColor", stroke: "none" })));
  return svg;
}

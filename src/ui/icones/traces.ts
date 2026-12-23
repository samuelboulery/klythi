// Trame glyphs in a 24-unit viewBox. Preserve symbol IDs stored in modes.

const cerveau =
  "M5.04 12.49A2.7 2.7 0 0 1 6.8 7.38A2.82 2.82 0 0 1 12 5.2A2.82 2.82 0 0 1 17.2 7.38A2.7 2.7 0 0 1 18.96 12.49A7 6.6 0 1 1 5.04 12.49Z";

/** A dot of radius `r` centred on (x, y). */
const point = (x: number, y: number, r: number) =>
  `M${x} ${y - r}A${r} ${r} 0 1 1 ${x} ${y + r}A${r} ${r} 0 1 1 ${x} ${y - r}Z`;

export interface Trace {
  /** Stroked paths, 1.6 wide, round caps and joins. */
  traits: string[];
  /** Filled shapes. */
  pleins?: string[];
  /** Strokes drawn behind `traits` and hidden where `masque` covers them. */
  derriere?: { traits: string[]; masque: string[] };
}

export const TRACES = {
  keyboard: {
    traits: [
      "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8",
    ],
  },
  type: { traits: ["M4 8V5h16v3M12 5v14m-4 0h8"] },
  history: { traits: ["M3 4v5h5M3.55 9a9 9 0 1 1 .3 7M12 7v5l3.5 2"] },
  sliders: { traits: ["M3 7h6m4 0h8M3 17h10m4 0h4M9 5h4v4H9zM13 15h4v4h-4z"] },
  bell: {
    traits: [
      "M6 10a6 6 0 0 1 12 0c0 3 .55 4.65 2.2 6.3a.7.7 0 0 1-.5 1.2H4.3a.7.7 0 0 1-.5-1.2C5.45 14.65 6 13 6 10ZM12 2v2M10 20.25a2.3 2.3 0 0 0 4 0",
    ],
  },
  appearance: {
    traits: [
      "M12 2.75a9.25 9.25 0 1 1 0 18.5 9.25 9.25 0 1 1 0-18.5ZM12 3v18M15 6v12M18 8v8",
    ],
  },
  info: {
    traits: [
      "M12 2.75a9.25 9.25 0 1 1 0 18.5 9.25 9.25 0 1 1 0-18.5ZM12 7.5v.25M10.5 11H12v5.5m-1.5 0h3",
    ],
  },
  folder: {
    traits: [
      "M3 7V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18",
    ],
  },
  "arrow.up": { traits: ["M12 20V4m-7 7 7-7 7 7"] },
  "arrow.right": { traits: ["M4 12h16m-7-7 7 7-7 7"] },
  "arrow.down": { traits: ["M12 4v16m-7-7 7 7 7-7"] },
  waveform: {
    traits: [
      "M4 9.5V14.5",
      "M8 6.5V17.5",
      "M12 4.5V19.5",
      "M16 6.5V17.5",
      "M20 9.5V14.5",
    ],
  },
  "doc.text": { traits: ["M4 2h10l6 6v14H4z M14 2v6h6 M8 12h8 M8 16h6"] },
  "wand.and.sparkles": {
    traits: ["M4 20 17 7l-3-3L1 17zM19 13v6M16 16h6M5 3v5M2.5 5.5h5"],
  },
  gearshape: {
    traits: [
      "M10.4 2L13.6 2 14.06 4.58A7.7 7.7 0 0 1 15.79 5.3L17.94 3.8L20.2 6.06 18.7 8.21A7.7 7.7 0 0 1 19.42 9.94L22 10.4L22 13.6 19.42 14.06A7.7 7.7 0 0 1 18.7 15.79L20.2 17.94L17.94 20.2 15.79 18.7A7.7 7.7 0 0 1 14.06 19.42L13.6 22L10.4 22 9.94 19.42A7.7 7.7 0 0 1 8.21 18.7L6.06 20.2L3.8 17.94 5.3 15.79A7.7 7.7 0 0 1 4.58 14.06L2 13.6L2 10.4 4.58 9.94A7.7 7.7 0 0 1 5.3 8.21L3.8 6.06L6.06 3.8 8.21 5.3A7.7 7.7 0 0 1 9.94 4.58L10.4 2ZM12 8.6a3.4 3.4 0 1 1 0 6.8a3.4 3.4 0 1 1 0-6.8Z",
    ],
  },
  cpu: {
    traits: [
      "M5 5h14v14H5zM9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3",
    ],
  },
  clock: { traits: [point(12, 12, 9.5), "M12 6.5V12l3.5 2"] },
  lock: {
    traits: [
      "M7.5 10V7a4.5 4.5 0 0 1 9 0v3M6.5 10h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14.5v2",
    ],
  },
  globe: {
    traits: [
      "M12 3.6A8.4 8.4 0 1 1 12 20.4A8.4 8.4 0 1 1 12 3.6Z",
      "M12 3.6A3.6 8.4 0 1 1 12 20.4A3.6 8.4 0 1 1 12 3.6Z",
      "M3.8 9.2H20.2",
      "M3.8 14.8H20.2",
    ],
  },
  mic: {
    traits: [
      "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3",
    ],
  },
  "bubble.left": {
    traits: [
      "M4.2 10.6c0-3.5 3.5-6.2 7.8-6.2s7.8 2.7 7.8 6.2-3.5 6.2-7.8 6.2a10 10 0 0 1-2.4-0.3L5.2 19l0.9-3.1a5.9 5.9 0 0 1-1.9-5.3Z",
    ],
    pleins: [
      point(8.6, 10.6, 0.95),
      point(12, 10.6, 0.95),
      point(15.4, 10.6, 0.95),
    ],
  },
  envelope: {
    traits: [
      "M5.4 5.6H18.6A2.2 2.2 0 0 1 20.8 7.8V16.2A2.2 2.2 0 0 1 18.6 18.4H5.4A2.2 2.2 0 0 1 3.2 16.2V7.8A2.2 2.2 0 0 1 5.4 5.6Z",
      "M3.6 6.6 12 13.2l8.4-6.6",
    ],
  },
  // Not in the Mac app: the Vocabulary section, a closed book with a letter.
  "character.book.closed": {
    traits: ["M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"],
  },
  "note.text": {
    traits: [
      "M6.6 3.4H17.4A2.2 2.2 0 0 1 19.6 5.6V18.4A2.2 2.2 0 0 1 17.4 20.6H6.6A2.2 2.2 0 0 1 4.4 18.4V5.6A2.2 2.2 0 0 1 6.6 3.4Z",
      "M8 8.6H16",
      "M8 12H16",
      "M8 15.4H13",
    ],
  },
  "text.append": {
    traits: [
      "M4.6 6.4H19.4",
      "M4.6 11H19.4",
      "M4.6 15.6H14",
      "M17.4 13.8v3.6M15.6 15.6h3.6",
    ],
  },
  terminal: {
    traits: [
      "M5.2 4.6H18.8A2.2 2.2 0 0 1 21 6.8V17.2A2.2 2.2 0 0 1 18.8 19.4H5.2A2.2 2.2 0 0 1 3 17.2V6.8A2.2 2.2 0 0 1 5.2 4.6Z",
      "m7.2 10 2.8 2.4-2.8 2.4",
      "M12.6 14.6H16.6",
    ],
  },
  "list.bullet": {
    traits: ["M9 6.6H20", "M9 12H20", "M9 17.4H17"],
    pleins: [point(5.4, 6.6, 1.1), point(5.4, 12, 1.1), point(5.4, 17.4, 1.1)],
  },
  brain: {
    traits: [
      cerveau,
      "M12 5.4v13",
      "M9.4 8.6a1.9 1.9 0 0 0 0 3 2 2 0 0 0-.4 3.2",
      "M14.6 8.6a1.9 1.9 0 0 1 0 3 2 2 0 0 1 .4 3.2",
    ],
  },
  "person.2": {
    traits: [
      "M3 20v-2a5 5 0 0 1 10 0v2M5 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 4a3 3 0 0 1 0 6M16 13a5 5 0 0 1 5 5v2",
    ],
  },
  ellipsis: {
    traits: [],
    pleins: [point(5, 12, 1.3), point(12, 12, 1.3), point(19, 12, 1.3)],
  },
  "ellipsis.circle": {
    traits: ["M12 3.6A8.4 8.4 0 1 1 12 20.4A8.4 8.4 0 1 1 12 3.6Z"],
    pleins: [point(8, 12, 1.1), point(12, 12, 1.1), point(16, 12, 1.1)],
  },
  "exclamationmark.triangle": {
    traits: ["M12 4.4 20.9 19.6H3.1Z", "M12 10V14.6"],
    pleins: ["M12 16.5A1 1 0 1 1 12 18.5A1 1 0 1 1 12 16.5Z"],
  },
  flag: { traits: ["M6.2 3.6V20.6", "M6.2 4.8H17.4L14.6 9.2L17.4 13.6H6.2"] },
  pause: { traits: ["M8 4v16M16 4v16"] },
  play: { traits: ["M6 3l14 9-14 9z"] },
  stop: {
    traits: [
      "M8 5.8H16A2.2 2.2 0 0 1 18.2 8V16A2.2 2.2 0 0 1 16 18.2H8A2.2 2.2 0 0 1 5.8 16V8A2.2 2.2 0 0 1 8 5.8Z",
    ],
  },
  xmark: { traits: ["M6.8 6.8 17.2 17.2", "M17.2 6.8 6.8 17.2"] },
  minus: { traits: ["M6.4 12H17.6"] },
  "chevron.down": { traits: ["m1.5 4 4.5 4.5L10.5 4"] },
  "chevron.right": { traits: ["M9.4 6.6 14.8 12 9.4 17.4"] },
  // The interface's own controls, drawn like lucide (ISC), so a screen needs
  // no second icon set: lucide stays for the Windows title bar only.
  checkmark: { traits: ["M4 13l5 5L21 5"] },
  magnifyingglass: {
    traits: ["M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6"],
  },
  "xmark.circle": {
    traits: [
      "M12 2A10 10 0 1 1 12 22A10 10 0 1 1 12 2Z",
      "m15 9-6 6",
      "m9 9 6 6",
    ],
  },
  trash: {
    traits: [
      "M10 11v6",
      "M14 11v6",
      "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6",
      "M3 6h18",
      "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
    ],
  },
  "arrow.uturn.backward": { traits: ["M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v3"] },
  "arrow.counterclockwise": {
    traits: ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"],
  },
  "doc.on.doc": {
    traits: [
      "M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2Z",
      "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2",
    ],
  },
  plus: {
    traits: ["M5 12h14", "M12 5v14"],
  },
  "chevron.up": {
    traits: ["m18 15-6-6-6 6"],
  },
  "chevron.left": {
    traits: ["m15 18-6-6 6-6"],
  },
  pencil: {
    traits: [
      "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
      "m15 5 4 4",
    ],
  },
  star: {
    traits: [
      "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z",
    ],
  },
  "square.and.arrow.up": { traits: ["M12 16V2m-5 5 5-5 5 5M4 17v4h16v-4"] },
  "square.and.arrow.down": { traits: ["M12 2v14m-5-5 5 5 5-5M4 17v4h16v-4"] },
  power: {
    traits: ["M12 2v10", "M18.4 6.6a9 9 0 1 1-12.77.04"],
  },
  "doc.badge.plus": {
    traits: [
      "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
      "M14 2v4a2 2 0 0 0 2 2h4",
      "M9 15h6",
      "M12 18v-6",
    ],
  },
  "record.circle": {
    traits: [
      "M12 2A10 10 0 1 1 12 22A10 10 0 1 1 12 2Z",
      "M12 11A1 1 0 1 1 12 13A1 1 0 1 1 12 11Z",
    ],
  },
  internaldrive: {
    traits: [
      "M22 12L2 12",
      "M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",
      "M6 16L6.01 16",
      "M10 16L10.01 16",
    ],
  },
  accessibility: {
    traits: [
      "M12 4A1 1 0 1 1 12 6A1 1 0 1 1 12 4Z",
      "m9 20 3-6 3 6",
      "m6 8 6 2 6-2",
      "M12 10v4",
    ],
  },
  "text.bubble": {
    traits: [
      "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z",
      "M7 11h10",
      "M7 15h6",
      "M7 7h8",
    ],
  },
} satisfies Record<string, Trace>;

export type Symbole = keyof typeof TRACES;
export const SYMBOLES = Object.keys(TRACES) as Symbole[];

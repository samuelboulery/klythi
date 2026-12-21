// The release notes of the simulated backend: vite.config.ts serves them in
// place of src/app/notesVersion.gen.ts when VITE_MOCK=1, so a new note in
// notes-version/ never changes what the tests see. Four notes, the third
// for macOS only. The pictures are real ones, already published.
import image1 from "../../../notes-version/2026-12-17/langue-themes.webp";
import image2 from "../../../notes-version/2026-12-19/vocabulaire.webp";
import image3 from "../../../notes-version/2026-12-19/prise-en-main.webp";
import image4 from "../../../notes-version/2026-12-20/notifications.webp";
import type { NoteVersion, TexteNote } from "@/app/notesVersion";

const texte = (titre: string, resume: string, corrige: string): TexteNote => ({
  titre,
  resume,
  article: [
    { type: "paragraphe", texte: [resume, " ", { gras: titre }, "."] },
    { type: "intertitre", texte: corrige },
    { type: "liste", elements: [["Alpha."], ["Beta."]] },
  ],
});

export const NOTES: readonly NoteVersion[] = [
  {
    id: 1,
    date: "2026-11-02",
    images: [],
    textes: {
      fr: texte("Première note simulée", "Une note d'essai.", "Corrigé"),
      en: texte("First simulated note", "A test note.", "Fixed"),
    },
  },
  {
    id: 2,
    date: "2026-11-09",
    images: [
      {
        src: image2,
        alt: {
          fr: "Image simulée, Vocabulaire.",
          en: "Simulated picture, Vocabulary.",
        },
      },
      {
        src: image3,
        alt: {
          fr: "Image simulée, Prise en main.",
          en: "Simulated picture, Getting started.",
        },
      },
    ],
    textes: {
      fr: texte("Deuxième note simulée", "Une note à deux images.", "Corrigé"),
      en: texte("Second simulated note", "A note with two pictures.", "Fixed"),
    },
  },
  {
    id: 3,
    date: "2026-11-16",
    systemes: ["macos"],
    images: [
      {
        src: image4,
        alt: {
          fr: "Image simulée, Notifications.",
          en: "Simulated picture, Notifications.",
        },
      },
    ],
    textes: {
      fr: texte(
        "Note simulée pour Mac",
        "Une note pour macOS seul.",
        "Corrigé",
      ),
      en: texte("Simulated note for Mac", "A note for macOS only.", "Fixed"),
    },
  },
  {
    id: 4,
    date: "2026-11-23",
    images: [
      {
        src: image1,
        alt: { fr: "Image simulée, Thèmes.", en: "Simulated picture, Themes." },
      },
    ],
    textes: {
      fr: texte("Dernière note simulée", "La note la plus récente.", "Corrigé"),
      en: texte("Last simulated note", "The newest note.", "Fixed"),
    },
  },
];

import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Bouton, Feuille, Icone } from "@/ui";
import type { Bloc, NoteVersion, Segment } from "./notesVersion";
import { openUrl } from "@tauri-apps/plugin-opener";
import { pageNouveautes, useNouveautes } from "./useNouveautes";

type Langue = "fr" | "en";
const useLangue = (): Langue => {
  const { i18n } = useTranslation();
  return i18n.language.startsWith("en") ? "en" : "fr";
};

const dateLisible = (date: string, langue: Langue) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(
    langue === "fr" ? "fr-FR" : "en-US",
    { day: "numeric", month: "long" },
  );

const enLigne = (segments: Segment[]): ReactNode[] =>
  segments.map((s, i) =>
    typeof s === "string" ? (
      s
    ) : "gras" in s ? (
      <strong key={i} className="font-medium text-encre-titre">
        {s.gras}
      </strong>
    ) : (
      <code key={i} className="font-mono text-[0.92em]">
        {s.code}
      </code>
    ),
  );

const Article = ({ blocs }: { blocs: Bloc[] }) => (
  <div className="flex flex-col gap-petit text-corps text-encre-corps select-text">
    {blocs.map((b, i) =>
      b.type === "paragraphe" ? (
        <p key={i}>{enLigne(b.texte)}</p>
      ) : b.type === "intertitre" ? (
        <h3
          key={i}
          className="pt-petit text-legende uppercase text-encre-second"
        >
          {b.texte}
        </h3>
      ) : (
        <ul key={i} className="flex list-disc flex-col gap-serre pl-moyen">
          {b.elements.map((e, j) => (
            <li key={j}>{enLigne(e)}</li>
          ))}
        </ul>
      ),
    )}
  </div>
);

/** The notes not read yet, one page each, images on top. */
const Fenetre = ({
  notes,
  ouvert,
  onFermer,
}: {
  notes: NoteVersion[];
  ouvert: boolean;
  onFermer: () => void;
}) => {
  const { t } = useTranslation("commun");
  const langue = useLangue();
  const idTitre = useId();
  const [page, setPage] = useState(0);
  const [image, setImage] = useState(0);

  const note = notes[page];
  if (!ouvert || !note) return null;
  const texte = note.textes[langue];
  const illustration = note.images[image];

  return (
    <Feuille idTitre={idTitre} onFermer={onFermer} large>
      {illustration && (
        <div className="flex flex-col items-center gap-petit px-page pt-page">
          <img
            src={illustration.src}
            alt={illustration.alt[langue]}
            className="block aspect-[16/9] w-full rounded-controle border border-arete-filet object-cover object-left-top"
          />
          {note.images.length > 1 && (
            // An 8px dot in a 24px target (docs/interface.md); the margin
            // keeps the row as tall as the dots.
            <div className="-my-petit flex">
              {note.images.map((im, i) => (
                <button
                  key={im.src}
                  type="button"
                  aria-label={t("nouveautes.image", { n: i + 1 })}
                  aria-current={i === image}
                  onClick={() => setImage(i)}
                  className="group focus-contour grid size-6 cursor-pointer place-items-center rounded-full"
                >
                  <span className="size-2 rounded-full bg-arete-survol group-aria-[current=true]:bg-encre-second" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-col gap-moyen p-page">
        <div className="flex flex-col gap-serre">
          <p className="text-legende uppercase text-accent-obsidienne">
            {t("nouveautes.titre")} · {dateLisible(note.date, langue)}
          </p>
          <h2 id={idTitre} className="text-titre-section text-encre-titre">
            {texte.titre}
          </h2>
        </div>
        <Article blocs={texte.article} />
        <div className="flex items-center gap-petit pt-petit">
          {notes.length > 1 && (
            <div className="flex items-center gap-serre">
              <Bouton
                variante="icone"
                aria-label={t("nouveautes.precedente")}
                disabled={page === 0}
                icone={<Icone symbole="chevron.right" className="rotate-180" />}
                onClick={() => {
                  setPage(page - 1);
                  setImage(0);
                }}
              />
              <span className="text-corps text-encre-second tabular-nums">
                {page + 1} / {notes.length}
              </span>
              <Bouton
                variante="icone"
                aria-label={t("nouveautes.suivante")}
                disabled={page === notes.length - 1}
                icone={<Icone symbole="chevron.right" />}
                onClick={() => {
                  setPage(page + 1);
                  setImage(0);
                }}
              />
            </div>
          )}
          <Bouton
            className="ml-auto"
            variante="fantome"
            onClick={() =>
              void openUrl(pageNouveautes(langue)).catch((e) =>
                console.error("open url failed:", e),
              )
            }
          >
            {t("nouveautes.toutes")}
          </Bouton>
          <Bouton onClick={onFermer}>{t("nouveautes.compris")}</Bouton>
        </div>
      </div>
    </Feuille>
  );
};

/**
 * What changed since the user last looked, once, at the top of the main
 * window: no window of its own, no sound, no badge. "Voir" opens the notes
 * with their images; "Compris" puts them away for good; Settings, About,
 * turns it off or shows them again.
 */
export const Nouveautes = () => {
  const { t } = useTranslation("commun");
  const langue = useLangue();
  const { entrees, lire } = useNouveautes();
  const [ouvert, setOuvert] = useState(false);
  const derniere = entrees[0];
  if (!derniere) return null;
  const vignette = derniere.images[0];
  const texte = derniere.textes[langue];
  return (
    <section
      aria-labelledby="nouveautes-titre"
      className="mx-page flex items-center gap-moyen rounded-controle border border-arete-bandeau bg-surface-repos p-petit"
    >
      {vignette && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setOuvert(true)}
          className="shrink-0 cursor-pointer overflow-hidden rounded-icone border border-arete-filet"
        >
          <img
            src={vignette.src}
            alt=""
            className="block h-[54px] w-20 object-cover object-left-top"
          />
        </button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-fin">
        <p className="text-legende uppercase text-accent-obsidienne">
          {t("nouveautes.titre")} · {dateLisible(derniere.date, langue)}
          {entrees.length > 1 &&
            ` · ${t("nouveautes.autres", { count: entrees.length - 1 })}`}
        </p>
        <h2
          id="nouveautes-titre"
          className="text-corps font-medium text-encre-titre"
        >
          {texte.titre}
        </h2>
        <p className="line-clamp-2 select-text text-corps text-encre-second">
          {texte.resume}
        </p>
      </div>
      <div className="flex shrink-0 gap-petit">
        <Bouton variante="fantome" onClick={lire}>
          {t("nouveautes.compris")}
        </Bouton>
        <Bouton onClick={() => setOuvert(true)}>{t("nouveautes.voir")}</Bouton>
      </div>
      <Fenetre
        notes={entrees}
        ouvert={ouvert}
        onFermer={() => {
          setOuvert(false);
          lire();
        }}
      />
    </section>
  );
};

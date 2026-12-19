import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, type ProjectKind, type TrashedItem } from "@/bindings";
import { Bandeau, Bouton, Groupe } from "@/ui";
import { appeler } from "./appel";
import { Icone } from "@/ui/icones/Icone";
import { titreProjet } from "@/lib/nomsLivres";

/**
 * The trash of the library, for one kind of project: what was deleted is
 * listed under the list it left, and comes back in one click. Closed until
 * asked for, absent while empty. `signal` changes when the list above does.
 */
export const Corbeille = ({
  genre,
  signal,
  surRestaure,
}: {
  genre: ProjectKind;
  signal: unknown;
  /** A project came back: the list above reads again. */
  surRestaure: () => void;
}) => {
  const { t } = useTranslation("transcriptions");
  const [elements, setElements] = useState<TrashedItem[]>([]);
  const [ouverte, setOuverte] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const lire = useCallback(async () => {
    const r = await appeler(commands.listTrashedProjects());
    if (r.ok) setElements(r.data.filter((e) => e.item.kind === genre));
    else setErreur(r.message);
  }, [genre]);
  useEffect(() => {
    void lire();
  }, [lire, signal]);

  const restaurer = async (fichier: string) => {
    const r = await appeler(commands.restoreProject(fichier));
    if (r.ok) {
      setErreur(null);
      surRestaure();
    } else setErreur(r.message);
    void lire();
  };

  if (elements.length === 0 && !erreur) return null;
  return (
    <div className="flex flex-col items-start gap-petit">
      {erreur && <Bandeau message={erreur} />}
      {elements.length > 0 && (
        <Bouton
          variante="fantome"
          aria-expanded={ouverte}
          onClick={() => setOuverte((o) => !o)}
        >
          {ouverte
            ? t("corbeille.masquer")
            : t("corbeille.afficher", { count: elements.length })}
        </Bouton>
      )}
      {ouverte && elements.length > 0 && (
        <Groupe titre={t("corbeille.groupe")} note={t("corbeille.note")}>
          {elements.map((e) => (
            <div
              key={e.file}
              className="flex items-center gap-moyen px-large py-moyen"
            >
              <span className="min-w-0 flex-1 truncate text-corps text-encre-corps">
                {titreProjet(e.item.title)}
              </span>
              <Bouton
                aria-label={t("corbeille.restaurerNom", {
                  titre: titreProjet(e.item.title),
                })}
                onClick={() => void restaurer(e.file)}
                icone={<Icone symbole="arrow.counterclockwise" cote={14} />}
              >
                {t("corbeille.restaurer")}
              </Bouton>
            </div>
          ))}
        </Groupe>
      )}
    </div>
  );
};

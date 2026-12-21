import { useCallback, useEffect, useRef, useState } from "react";
import { commands, events, type EditOp, type ProjectDetail } from "@/bindings";
import i18n from "@/i18n";
import { appeler, type Reponse } from "../appel";
import { memesSegments } from "../logique";

/** A pause in the typing: the edit goes to Rust then (one undo per burst). */
const PAUSE_FRAPPE_MS = 700;

export interface Brouillon {
  index: number;
  texte: string;
}

/**
 * The open project as Rust holds it. Every edit goes through one queue, so
 * the indices an operation carries are those of the project the previous
 * one returned; the screen shows what Rust returns, never a local copy. The
 * text being typed is a draft: it is sent when the field is left or after a
 * pause, and before any other operation.
 */
export const useProjet = (id: string) => {
  const [detail, setDetailEtat] = useState<ProjectDetail | null>(null);
  const [erreurOuverture, setErreurOuverture] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  /** Rust refused an edit (`busy`): read only until a fresh open succeeds. */
  const [occupe, setOccupe] = useState(false);
  const [brouillon, setBrouillonEtat] = useState<Brouillon | null>(null);

  const detailRef = useRef<ProjectDetail | null>(null);
  const brouillonRef = useRef<Brouillon | null>(null);
  const occupeRef = useRef(false);
  const file = useRef<Promise<unknown>>(Promise.resolve());
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const setDetail = (d: ProjectDetail) => {
    detailRef.current = d;
    setDetailEtat(d);
  };
  const setBrouillon = (b: Brouillon | null) => {
    brouillonRef.current = b;
    setBrouillonEtat(b);
  };
  const setOccupeTout = (v: boolean) => {
    occupeRef.current = v;
    setOccupe(v);
  };

  const enfiler = useCallback(<T>(tache: () => Promise<T>): Promise<T> => {
    const p = file.current.then(tache, tache);
    file.current = p.catch(() => undefined);
    return p;
  }, []);

  const ouvrir = useCallback(async () => {
    const r = await appeler(commands.openProject(id));
    if (r.ok) {
      setDetail(r.data);
      setErreurOuverture(null);
      setOccupeTout(false);
      setErreur(null);
    } else if (detailRef.current) setErreur(r.message);
    else setErreurOuverture(r.message);
    return r.ok;
  }, [id]);

  useEffect(() => {
    let vivant = true;
    void ouvrir();
    // The same project processed elsewhere finishes: read it again.
    const ecoute = events.meetingsState.listen(() => {
      if (vivant && occupeRef.current) void ouvrir();
    });
    return () => {
      vivant = false;
      clearTimeout(minuteur.current);
      void ecoute.then((f) => f());
      // The text typed in the last pause goes before the close, in the
      // same queue: leaving the editor does not lose it.
      const b = brouillonRef.current;
      const segment = b && detailRef.current?.segments[b.index];
      const aEnvoyer =
        b && segment && segment.text !== b.texte && b.texte.trim() !== ""
          ? b
          : null;
      brouillonRef.current = null;
      // The page is gone: a refusal can only be logged, not lost unseen.
      const fermer = () =>
        commands.closeProject(id).then((r) => {
          if (r.status === "error")
            console.error("close_project failed:", r.error.code);
        });
      if (!aEnvoyer || occupeRef.current) {
        void fermer();
        return;
      }
      void enfiler(async () => {
        const r = await commands.editProject(id, {
          op: "set_text",
          index: aEnvoyer.index,
          text: aEnvoyer.texte,
        });
        if (r.status === "error")
          console.error("edit_project refused at close:", r.error.code);
        await fermer();
      });
    };
  }, [id, ouvrir, enfiler]);

  const dire = (r: Reponse<unknown> & { ok: false }) => {
    setErreur(r.message);
    if (r.code === "busy") setOccupeTout(true);
  };

  /** Sends the draft. Runs inside the queue. */
  const envoyerBrouillon = async () => {
    clearTimeout(minuteur.current);
    const b = brouillonRef.current;
    const d = detailRef.current;
    if (!b || !d) return true;
    setBrouillon(null);
    const courant = d.segments[b.index];
    if (!courant || courant.text === b.texte) return true;
    if (b.texte.trim() === "") {
      setErreur(i18n.t("transcriptions:erreurs.segmentVide"));
      return false;
    }
    const r = await appeler(
      commands.editProject(id, {
        op: "set_text",
        index: b.index,
        text: b.texte,
      }),
    );
    if (r.ok) {
      setDetail(r.data);
      setErreur(null);
      return true;
    }
    dire(r);
    return false;
  };

  /**
   * Applies an operation, the draft first. False when Rust refused it;
   * "inchange" when it left the project as it was (no undo step then).
   */
  const executer = useCallback(
    (op: EditOp) =>
      enfiler(async (): Promise<false | "applique" | "inchange"> => {
        if (occupeRef.current || !detailRef.current) return false;
        if (!(await envoyerBrouillon())) return false;
        const avant = detailRef.current.segments;
        const r = await appeler(commands.editProject(id, op));
        if (r.ok) {
          setDetail(r.data);
          setErreur(null);
          return memesSegments(avant, r.data.segments)
            ? "inchange"
            : "applique";
        }
        dire(r);
        return false;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `dire` and `envoyerBrouillon` read refs; stable by design
    [id, enfiler],
  );

  const taper = (index: number, texte: string) => {
    if (occupeRef.current) return;
    setBrouillon({ index, texte });
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(
      () => void enfiler(envoyerBrouillon),
      PAUSE_FRAPPE_MS,
    );
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps -- `envoyerBrouillon` reads refs; stable by design
  const valider = useCallback(() => enfiler(envoyerBrouillon), [enfiler]);

  /** Ctrl+Z: sends the draft, then takes the last edit back. */
  const defaire = useCallback(
    () =>
      enfiler(async () => {
        if (occupeRef.current) return false;
        await envoyerBrouillon();
        if (!detailRef.current?.can_undo) return false;
        const r = await appeler(commands.undoProject(id));
        if (r.ok) {
          setDetail(r.data);
          setErreur(null);
          return true;
        }
        dire(r);
        return false;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `dire` and `envoyerBrouillon` read refs; stable by design
    [id, enfiler],
  );

  /** What an undo took back, done again. A pending draft is a new edit: it
   * goes first, and leaves nothing to redo. */
  const retablir = useCallback(
    () =>
      enfiler(async () => {
        if (occupeRef.current) return false;
        await envoyerBrouillon();
        if (!detailRef.current?.can_redo) return false;
        const r = await appeler(commands.redoProject(id));
        if (r.ok) {
          setDetail(r.data);
          setErreur(null);
          return true;
        }
        dire(r);
        return false;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `dire` and `envoyerBrouillon` read refs; stable by design
    [id, enfiler],
  );

  /** For commands outside the editor's queue (title, tags): the project, read again. */
  const relire = useCallback(() => enfiler(ouvrir), [enfiler, ouvrir]);

  return {
    detail,
    erreurOuverture,
    erreur,
    setErreur,
    occupe,
    brouillon,
    taper,
    valider,
    executer,
    defaire,
    retablir,
    relire,
  };
};

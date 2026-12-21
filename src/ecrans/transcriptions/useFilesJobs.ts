import { useCallback, useEffect, useState } from "react";
import { commands, events, type FileJob } from "@/bindings";
import { appeler } from "./appel";

/** The file queue: read once, then the whole queue arrives with each event. */
export const useFilesJobs = () => {
  const [jobs, setJobs] = useState<FileJob[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    // A quick import may enqueue files while the initial snapshot is in flight.
    // Once an event arrives, that snapshot can no longer replace the queue.
    let lireEtat = true;
    const ecoute = events.fileJobsChanged.listen(({ payload }) => {
      lireEtat = false;
      setJobs(payload.jobs);
    });
    void appeler(commands.listFileJobs()).then((r) => {
      if (!lireEtat) return;
      if (r.ok) setJobs(r.data);
      else setErreur(r.message);
    });
    return () => {
      lireEtat = false;
      void ecoute.then((f) => f());
    };
  }, []);

  const agir = useCallback(
    async (commande: ReturnType<typeof commands.cancelFileJob>) => {
      const r = await appeler(commande);
      setErreur(r.ok ? null : r.message);
    },
    [],
  );

  return {
    jobs,
    erreur,
    annuler: (id: string) => agir(commands.cancelFileJob(id)),
    retirer: (id: string) => agir(commands.dismissFileJob(id)),
    /** Without a language, the same as the first time. */
    reessayer: (id: string, langue: string | null = null) =>
      agir(commands.retryFileJob(id, langue)),
  };
};

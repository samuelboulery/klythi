import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  commands,
  type KnownPerson,
  type ProjectDetail,
  type UnnamedVoice,
  type VoicesStatus,
} from "@/bindings";
import { useNavigation } from "@/app/navigation";
import { Bouton, ChampTexte, Groupe, Menu, Rangee } from "@/ui";
import { appeler } from "./appel";
import { DialogueRenommer } from "./Dialogues";
import { libelleErreur } from "./erreurs";
import { rangVoix } from "./liste";
import { duree } from "@/lib/duree";
import { VoiceSample } from "./LecteurPiste";
import { nomVoix } from "@/lib/nomsLivres";

/** Voices shown at once, the most talkative first (Mac: four). */
const VISIBLES = 4;
const POINTS = [
  "bg-voix-1",
  "bg-voix-2",
  "bg-voix-3",
  "bg-voix-4",
  "bg-voix-5",
  "bg-voix-6",
];

/**
 * "Who was talking?" (Mac: the numbered voices of VueFichiers): each voice
 * with an excerpt to listen to and a name to give, a menu of known people,
 * "Later"; the voices already named, to rename; and the separation itself.
 */
export const QuiParlait = ({
  projet,
  visible,
  surChange,
  surErreur,
}: {
  projet: ProjectDetail;
  visible: boolean;
  /** A voice was named: the project is read again. */
  surChange: () => void;
  surErreur: (message: string) => void;
}) => {
  const { t, i18n } = useTranslation("reunions");
  const aller = useNavigation((s) => s.aller);
  const [statut, setStatut] = useState<VoicesStatus | null>(null);
  const [voix, setVoix] = useState<UnnamedVoice[]>([]);
  const [connues, setConnues] = useState<KnownPerson[]>([]);
  const [reportees, setReportees] = useState<string[]>([]);
  const [noms, setNoms] = useState<Record<string, string>>({});
  const [aRenommer, setARenommer] = useState<string | null>(null);
  const [sepEnCours, setSepEnCours] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);

  // Keep the draft names when leaving People, but stop its audio.
  useEffect(() => {
    if (visible) return;
    const sample = audio.current;
    // A pending play() may reject when pause() is called.
    audio.current = null;
    sample?.pause();
  }, [visible]);
  const id = projet.id;
  const lire = useCallback(async () => {
    const [s, v, k] = await Promise.all([
      appeler(commands.getVoicesStatus()),
      appeler(commands.listUnnamedVoices(id)),
      appeler(commands.listKnownPeople()),
    ]);
    if (s.ok) setStatut(s.data);
    if (v.ok) setVoix(v.data);
    if (k.ok) setConnues(k.data);
    const echec = [s, v, k].find((r) => !r.ok);
    if (echec && !echec.ok) surErreur(libelleErreur(t, echec));
  }, [id, surErreur, t]);
  useEffect(() => {
    void lire();
  }, [lire, projet.modified_at]);

  const renommer = async (de: string, vers: string) => {
    const r = await appeler(commands.renameMeetingSpeaker(id, de, vers));
    if (r.ok) {
      setARenommer(null);
      surChange();
    } else surErreur(libelleErreur(t, r));
  };

  const piste =
    projet.tracks.find((p) => p.label !== "Moi") ?? projet.tracks[0];

  const separer = async () => {
    setSepEnCours(true);
    const r = await appeler(commands.separateVoices(id));
    setSepEnCours(false);
    if (!r.ok) surErreur(libelleErreur(t, r));
  };

  const affichees = voix
    .filter((v) => !reportees.includes(v.label))
    .slice(0, VISIBLES);
  const pret =
    !!statut && statut.enabled && statut.tool_found && statut.models_ready;

  return (
    <>
      {affichees.length > 0 && (
        <Groupe titre={t("voix.titre")} note={t("voix.aide")}>
          {affichees.map((v) => (
            <div key={v.label} className="flex flex-col gap-petit py-large">
              <div className="flex flex-wrap items-center gap-moyen">
                <div className="flex flex-col gap-fin">
                  <span className="text-corps text-encre-corps">
                    {nomVoix(v.label)}
                  </span>
                  <span className="text-corps text-encre-second">
                    {t("voix.parole", {
                      duree: duree(v.speaking_ms / 1000, i18n.language),
                    })}
                  </span>
                </div>
                <div className="ml-auto flex max-w-96 flex-[1_1_260px]">
                  <VoiceSample
                    key={`${piste?.path}-${v.sample_start_ms}-${v.sample_end_ms}`}
                    voice={v}
                    path={piste?.path}
                    current={audio}
                    onError={surErreur}
                  />
                </div>
              </div>
              <form
                className="flex flex-wrap items-center gap-petit"
                onSubmit={(e) => {
                  e.preventDefault();
                  const nom = (noms[v.label] ?? "").trim();
                  if (nom) void renommer(v.label, nom);
                }}
              >
                <ChampTexte
                  className="min-w-0 flex-1 basis-libelle"
                  aria-label={t("voix.nommer", { voix: nomVoix(v.label) })}
                  placeholder={t("voix.nom")}
                  value={noms[v.label] ?? ""}
                  onChange={(e) =>
                    setNoms((n) => ({ ...n, [v.label]: e.target.value }))
                  }
                />
                <Bouton
                  type="submit"
                  disabled={(noms[v.label] ?? "").trim() === ""}
                >
                  {t("voix.valider")}
                </Bouton>
                {connues.length > 0 && (
                  <Menu
                    titre={t("voix.dejaConnu")}
                    alignement="droite"
                    elements={connues.map((p) => ({
                      libelle: p.name,
                      action: () => void renommer(v.label, p.name),
                    }))}
                  />
                )}
                <Bouton
                  variante="fantome"
                  onClick={() => setReportees((r) => [...r, v.label])}
                >
                  {t("voix.plusTard")}
                </Bouton>
              </form>
            </div>
          ))}
        </Groupe>
      )}

      {statut && (
        <Groupe titre={affichees.length > 0 ? undefined : t("voix.titre")}>
          {projet.speakers.length > 0 && (
            <Rangee
              libelle={t("voix.personnes")}
              aide={t("voix.personnesAide")}
              libre
            >
              <div className="flex flex-wrap gap-petit">
                {projet.speakers.map((nom) => (
                  <Bouton
                    key={nom}
                    aria-label={t("voix.renommer", { nom: nomVoix(nom) })}
                    onClick={() => setARenommer(nom)}
                    icone={
                      <span
                        aria-hidden="true"
                        className={`size-2 rounded-full ${POINTS[rangVoix(projet.speakers, nom) - 1]}`}
                      />
                    }
                  >
                    {nomVoix(nom)}
                  </Bouton>
                ))}
              </div>
            </Rangee>
          )}
          <Rangee
            libelle={t("voix.distinguer")}
            aide={
              pret
                ? t("voix.distinguerAide")
                : !statut.tool_found
                  ? t("voix.outilAbsent")
                  : !statut.enabled
                    ? t("voix.desactive")
                    : t("voix.modelesAbsents")
            }
          >
            {statut.tool_found && statut.enabled && !statut.models_ready && (
              <Bouton onClick={() => aller("modeles", "voix")}>
                {t("voix.ouvrirModeles")}
              </Bouton>
            )}
            <Bouton
              disabled={!pret || sepEnCours}
              onClick={() => void separer()}
            >
              {t("voix.distinguerAction")}
            </Bouton>
          </Rangee>
        </Groupe>
      )}

      <DialogueRenommer
        titre={nomVoix(aRenommer ?? "")}
        entete={t("voix.renommer", { nom: nomVoix(aRenommer ?? "") })}
        champ={t("voix.renommerChamp")}
        avertir={(saisie) => {
          const cherche = saisie.toLocaleLowerCase();
          const existant = projet.speakers.find(
            (nom) =>
              nom !== aRenommer &&
              (nom.toLocaleLowerCase() === cherche ||
                nomVoix(nom).toLocaleLowerCase() === cherche),
          );
          return existant ? t("voix.fusion", { nom: nomVoix(existant) }) : null;
        }}
        ouvert={aRenommer !== null}
        surFermer={() => setARenommer(null)}
        surRenommer={(nom) => aRenommer && void renommer(aRenommer, nom)}
      />
    </>
  );
};

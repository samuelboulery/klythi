import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  commands,
  type AppRef,
  type Mode,
  type ModeProcessing,
} from "@/bindings";
import {
  Bouton,
  Page,
  type PageProps,
  Icone,
  Interrupteur,
  Legende,
  Selecteur,
  ZoneTexte,
  ChampTexte,
  Choix,
} from "@/ui";
import { adresseLocale } from "@/ecrans/modeles/format";
import { useKlythi } from "@/ecrans/reglages/useKlythi";
import { appeler } from "./appel";
import { EnregistreurRaccourci } from "./EnregistreurRaccourci";
import { couleurMode } from "./IconeMode";
import {
  appsProposees,
  BUDGET_SECONDES,
  CLES_ICONES,
  egaux,
  ICONES,
  MAX_INSTRUCTIONS,
  teinteDe,
  TEINTES,
  TRAITEMENTS,
} from "./logique";
import { useBrouillons } from "./brouillons";

/**
 * Editor of one mode (Mac: EditeurMode in VueModes.swift): name, look,
 * shortcut, processing, context, apps. Edits a draft; Save sends the whole
 * mode to Rust, whose refusal is shown as it is worded.
 */
export const EditeurMode = ({
  titre,
  retour,
  nomApp,
  mode,
  actif,
  langue,
  surEnregistre,
}: Pick<PageProps, "titre" | "retour"> & {
  nomApp: (id: string) => string;
  mode: Mode;
  /** This mode is the one dictation takes when no app claims one. */
  actif: boolean;
  /** Language dictation answers in, named, or null when not known. */
  langue: string | null;
  /** The mode was saved: the list reads again. */
  surEnregistre: (fermer: boolean) => Promise<void>;
}) => {
  const { t } = useTranslation("modes");
  const nom = useRef<HTMLInputElement>(null);
  const traitementAide = useId();
  const contexteAide = useId();
  const compteur = useId();
  // The context goes where the text model is: another machine for an Ollama
  // whose address isn't local.
  const texte = useKlythi().reglages?.text_model;
  const ollamaDistant =
    texte?.source === "ollama" && !adresseLocale(texte.ollama_url);
  const [brouillon, setBrouillon] = useState(
    () => useBrouillons.getState().brouillons[mode.id] ?? mode,
  );
  const [faute, setFaute] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [ouvertes, setOuvertes] = useState<AppRef[]>([]);
  const [choix, setChoix] = useState<"ferme" | "charge" | "ouvert">("ferme");
  const [erreurApps, setErreurApps] = useState<string | null>(null);

  // What Rust holds changed (a save here, an event): follow it unless the
  // draft has edits of its own.
  const connu = useRef(mode);
  useEffect(() => {
    setBrouillon((b) => (egaux(b, connu.current) ? mode : b));
    connu.current = mode;
  }, [mode]);

  const modifie = !egaux(brouillon, mode);
  // Unsaved edits outlive this editor (another mode, another section).
  useEffect(() => {
    const { garder, oublier } = useBrouillons.getState();
    if (egaux(brouillon, mode)) oublier(mode.id);
    else garder(brouillon);
  }, [brouillon, mode]);
  const modifier = (patch: Partial<Mode>) => {
    setFaute(null);
    setBrouillon((b) => ({ ...b, ...patch }));
  };

  const enregistrer = async (activer = false) => {
    setEnCours(true);
    if (modifie) {
      const r = await appeler(commands.updateMode(brouillon));
      if (!r.ok) {
        setEnCours(false);
        setFaute(r.message);
        return;
      }
      const { brouillons, oublier } = useBrouillons.getState();
      if (brouillons[mode.id] === brouillon) oublier(mode.id);
      connu.current = r.data;
      setBrouillon(r.data);
    }
    if (activer) {
      const r = await appeler(commands.setActiveMode(mode.id));
      if (!r.ok) {
        // The edit was saved even if the second command failed.
        await surEnregistre(false);
        setFaute(r.message);
        setEnCours(false);
        return;
      }
    }
    await surEnregistre(true);
    setEnCours(false);
  };

  const ouvrirApps = async () => {
    if (choix !== "ferme") return setChoix("ferme");
    setChoix("charge");
    setErreurApps(null);
    const r = await appeler(commands.listRunningApps());
    if (r.ok) setOuvertes(r.data);
    else setErreurApps(r.message);
    setChoix("ouvert");
  };

  const nomAffiche = (id: string) =>
    ouvertes.find((a) => a.id === id)?.name ?? nomApp(id);
  const ajouterApp = useRef<HTMLButtonElement>(null);

  const apps = brouillon.apps ?? [];
  const traitement = brouillon.processing ?? "raw";
  const brut = traitement === "raw";
  const proposees = appsProposees(ouvertes, apps);

  const pied = (
    <div className="@container mx-auto w-full max-w-[calc(var(--spacing-colonne)+2*var(--spacing-gouttiere))] shrink-0 px-gouttiere">
      <div className="flex flex-wrap items-center gap-x-moyen gap-y-serre border-t border-arete-filet py-moyen">
        {faute ? (
          <p
            role="alert"
            className="flex w-full items-center gap-petit text-corps text-erreur"
          >
            <Icone symbole="exclamationmark.triangle" cote={14} />
            {faute}
          </p>
        ) : modifie || langue ? (
          <p className="min-w-0 flex-1 text-meta text-encre-second @max-[540px]:basis-full">
            {modifie ? t("pied.nonEnregistre") : t("pied.langue", { langue })}
          </p>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-petit">
          {modifie && (
            <Bouton
              variante="fantome"
              aria-label={t("pied.abandonner")}
              title={t("pied.abandonner")}
              className="@max-[540px]:w-controle"
              disabled={enCours}
              onClick={() => {
                setFaute(null);
                setBrouillon(mode);
                nom.current?.focus();
              }}
            >
              <span className="@max-[540px]:hidden">
                {t("pied.abandonner")}
              </span>
              <span className="hidden @max-[540px]:block">
                <Icone symbole="arrow.uturn.backward" cote={18} />
              </span>
            </Bouton>
          )}
          {actif ? (
            <span className="flex min-h-controle shrink-0 items-center gap-demi text-corps text-succes">
              <Icone symbole="checkmark" cote={14} />
              {t("pied.actif")}
            </span>
          ) : (
            <Bouton disabled={enCours} onClick={() => void enregistrer(true)}>
              {t(modifie ? "pied.enregistrerActiver" : "pied.activer")}
            </Bouton>
          )}
          {modifie && (
            <Bouton
              variante="plein"
              disabled={enCours}
              onClick={() => void enregistrer()}
            >
              {t("pied.enregistrer")}
            </Bouton>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <Page titre={titre} retour={retour} pied={pied}>
      <div className="@container">
        <div
          className="grid gap-bloc @min-[590px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] @min-[590px]:gap-[6%]"
          inert={enCours}
        >
          <div className="flex min-w-0 flex-col gap-page">
            <label className="flex flex-col gap-petit text-corps font-medium text-encre-titre">
              {t("editeur.nom")}
              <ChampTexte
                ref={nom}
                className="w-full font-normal"
                value={brouillon.name}
                onChange={(e) => modifier({ name: e.target.value })}
              />
            </label>
            <div className="flex flex-col gap-petit">
              <Legende>{t("editeur.icone")}</Legende>
              <Choix
                aria-label={t("editeur.icone")}
                forme="icone"
                className="grid max-w-[284px] grid-cols-6 gap-serre [&_[role=radio]]:w-full"
                valeur={brouillon.icon ?? "mic"}
                onChange={(cle) => modifier({ icon: cle })}
                options={CLES_ICONES.map((cle) => ({
                  valeur: cle,
                  libelle: t(`symboles.${cle}`),
                  contenu: <Icone symbole={ICONES[cle]} cote={18} />,
                }))}
              />
            </div>
            <div className="flex flex-col gap-petit">
              <Legende>{t("editeur.teinte")}</Legende>
              <Choix
                aria-label={t("editeur.teinte")}
                forme="icone"
                className="grid max-w-[332px] grid-cols-7 gap-serre [&_[role=radio]]:w-full forced-colors:flex forced-colors:flex-wrap forced-colors:[&_[role=radio]]:w-auto"
                valeur={teinteDe(brouillon.tint ?? "blue")}
                onChange={(tint) => modifier({ tint })}
                options={TEINTES.map((valeur) => ({
                  valeur,
                  libelle: t(`teintes.${valeur}`),
                  contenu: (
                    <>
                      <span className="hidden px-petit text-corps forced-colors:block">
                        {t(`teintes.${valeur}`)}
                      </span>
                      <span
                        className="size-5 rounded-full border border-arete-controle forced-colors:hidden"
                        style={{ backgroundColor: couleurMode(valeur) }}
                      />
                    </>
                  ),
                }))}
              />
            </div>
            <div className="flex flex-col gap-petit">
              <Legende>{t("editeur.raccourci")}</Legende>
              <div className="flex flex-wrap items-center gap-petit">
                <EnregistreurRaccourci
                  nom={t("editeur.raccourci")}
                  valeur={brouillon.shortcut ?? null}
                  onChange={(shortcut) => modifier({ shortcut })}
                  onErreur={setFaute}
                />
              </div>
              <p className="text-meta text-encre-second">
                {t("editeur.raccourciAide")}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-page">
            <div className="flex flex-col gap-petit">
              <label className="flex flex-col gap-petit text-corps font-medium text-encre-titre [&>span]:min-w-full [&>span]:max-w-full">
                {t("editeur.traitement")}
                <Selecteur
                  aria-describedby={traitementAide}
                  options={TRAITEMENTS.map((valeur) => ({
                    valeur,
                    libelle: t(`traitements.${valeur}.libelle`),
                  }))}
                  valeur={traitement}
                  onChange={(processing: ModeProcessing) =>
                    modifier({ processing })
                  }
                />
              </label>
              <p id={traitementAide} className="text-meta text-encre-second">
                {t(`traitements.${traitement}.aide`)}
              </p>
            </div>
            {traitement === "custom" && (
              <div className="flex flex-col gap-petit">
                <label className="flex flex-col gap-petit text-corps font-medium text-encre-titre">
                  {t("editeur.instructions")}
                  <ZoneTexte
                    aria-describedby={compteur}
                    className="font-normal"
                    placeholder={t("editeur.instructionsExemple")}
                    rows={4}
                    value={brouillon.instructions ?? ""}
                    onChange={(e) => modifier({ instructions: e.target.value })}
                    invalide={
                      (brouillon.instructions ?? "").length > MAX_INSTRUCTIONS
                    }
                  />
                </label>
                <p id={compteur} className="text-meta text-encre-second">
                  {t("editeur.compteur", {
                    count: (brouillon.instructions ?? "").length,
                    max: MAX_INSTRUCTIONS,
                  })}
                </p>
              </div>
            )}
            <div className="flex flex-col gap-petit">
              <label className="flex items-center gap-petit text-corps font-medium text-encre-titre">
                <Interrupteur
                  aria-describedby={contexteAide}
                  actif={brouillon.context ?? false}
                  disabled={brut}
                  onChange={(context) => modifier({ context })}
                />
                {t("editeur.contexte")}
              </label>
              <p id={contexteAide} className="text-meta text-encre-second">
                {t(
                  ollamaDistant
                    ? "editeur.contexteAideDistant"
                    : "editeur.contexteAide",
                )}
              </p>
            </div>
            <div className="flex flex-col gap-petit">
              <Legende>{t("editeur.apps")}</Legende>
              <div className="flex flex-wrap items-center gap-petit">
                {apps.map((id) => (
                  <Bouton
                    key={id}
                    className="max-w-full"
                    aria-label={t("editeur.retirer", { app: nomAffiche(id) })}
                    onClick={() => {
                      modifier({ apps: apps.filter((a) => a !== id) });
                      ajouterApp.current?.focus();
                    }}
                    icone={<Icone symbole="minus" cote={14} />}
                  >
                    <span className="truncate">{nomAffiche(id)}</span>
                  </Bouton>
                ))}
                <Bouton
                  ref={ajouterApp}
                  aria-expanded={choix !== "ferme"}
                  onClick={() => void ouvrirApps()}
                  icone={<Icone symbole="plus" cote={14} />}
                >
                  {t("editeur.ajouterApp")}
                </Bouton>
              </div>
              {choix === "ouvert" &&
                (erreurApps ? (
                  <p role="alert" className="text-corps text-erreur">
                    {erreurApps}
                  </p>
                ) : proposees.length === 0 ? (
                  <p className="text-meta text-encre-second">
                    {t("editeur.aucuneApp")}
                  </p>
                ) : (
                  <ul
                    aria-label={t("editeur.appsOuvertes")}
                    className="flex max-h-45 flex-col overflow-y-auto rounded-controle border border-arete-controle bg-surface-repos p-serre"
                  >
                    {proposees.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => {
                            modifier({ apps: [...apps, a.id] });
                            setChoix("ferme");
                            ajouterApp.current?.focus();
                          }}
                          className="focus-contour flex min-h-controle w-full cursor-pointer flex-wrap items-center justify-between gap-petit rounded-controle px-petit text-left text-corps text-encre-corps hover:bg-surface-survol hover:text-encre-titre"
                        >
                          <span className="truncate">{a.name}</span>
                          <span className="truncate text-meta text-encre-second">
                            {a.id}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ))}
              <p className="text-meta text-encre-second">
                {t("editeur.appsNote")}
              </p>
            </div>
            <p className="text-meta text-encre-second">
              {t("editeur.traitementNote", { secondes: BUDGET_SECONDES })}
            </p>
          </div>
        </div>
      </div>
    </Page>
  );
};

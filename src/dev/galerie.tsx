/* The gallery is a developer page (`/?galerie` under VITE_MOCK=1), never
   shipped: its sample text is not interface text and stays out of i18n. */
/* eslint-disable i18next/no-literal-string */
import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "../App.css";
import "../i18n";
import "../i18n/tout";
import type { ColorTheme } from "@/bindings";
import { preparerDocument } from "@/lib/demarrage";
import { appliquerTheme } from "@/lib/theme";
import {
  Bandeau,
  BarreDouce,
  Marque,
  Stamp,
  Bouton,
  Carte,
  ChampRecherche,
  ChampTexte,
  Choix,
  DetailTechnique,
  Dialogue,
  EntetePage,
  EtatVide,
  Feuille,
  Groupe,
  Icone,
  Interrupteur,
  Legende,
  LigneListe,
  Menu,
  Onglets,
  Page,
  PanneauOnglet,
  Rangee,
  Roue,
  Selecteur,
  SYMBOLES,
  Touche,
  Etiquette,
  Touches,
  useConfirmation,
  ZoneTexte,
} from "@/ui";

// Started like the shell (boot.tsx): `?plateforme=macos` and `?theme=` of
// the simulator apply here too.
preparerDocument();

const THEMES: ColorTheme[] = [
  "obsidienne",
  "nuit",
  "ardoise",
  "aubergine",
  "lagune",
  "porcelaine",
  "sauge",
  "glycine",
  "lin",
  "brume",
  "contraste-sombre",
  "contraste-clair",
];

const themeDemande = (): ColorTheme => {
  const t = new URLSearchParams(location.search).get("theme");
  return THEMES.find((x) => x === t) ?? "obsidienne";
};

const Section = ({
  titre,
  children,
}: {
  titre: string;
  children: React.ReactNode;
}) => (
  <section data-galerie={titre} className="flex flex-col gap-petit">
    <Legende>{titre}</Legende>
    {children}
  </section>
);

const Ligne = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-wrap items-center gap-petit">{children}</div>
);

const Galerie = () => {
  const [recherche, setRecherche] = useState("réunion");
  const [vide, setVide] = useState("");
  const [actif, setActif] = useState(true);
  const [inactif, setInactif] = useState(false);
  const [langue, setLangue] = useState("fr");
  const [onglet, setOnglet] = useState("general");
  const [dialogue, setDialogue] = useState(false);
  const [feuille, setFeuille] = useState(false);
  const [filtre, setFiltre] = useState("tout");
  const [ligne, setLigne] = useState("compte-rendu");
  const [tuile, setTuile] = useState("clair");
  const { demander, dialogue: confirmation } = useConfirmation();
  const [theme, setTheme] = useState<ColorTheme>(themeDemande);
  const [geste, setGeste] = useState("maintenir");
  const [glyphe, setGlyphe] = useState("mic");

  return (
    <div className="flex h-screen bg-fond-obsidienne text-corps text-encre-corps">
      <main className="min-w-0 flex-1">
        <Page
          titre="Galerie"
          sousTitre="Chaque primitive de src/ui dans chacun de ses états, sur le fond de l'app."
          actions={
            <>
              <Selecteur
                aria-label="Thème"
                largeur={150}
                options={THEMES.map((valeur) => ({ valeur, libelle: valeur }))}
                valeur={theme}
                onChange={(t) => {
                  setTheme(t);
                  appliquerTheme(t);
                }}
              />
              <ChampRecherche
                valeur={recherche}
                onChange={setRecherche}
                largeur={180}
              />
              <Bouton
                icone={<Icone symbole="plus" cote={14} />}
                variante="plein"
              >
                Action principale
              </Bouton>
            </>
          }
        >
          <Section titre="Bouton">
            <Ligne>
              <Bouton>Doux</Bouton>
              <Bouton variante="fantome">Fantôme</Bouton>
              <Bouton
                variante="icone"
                aria-label="Rechercher"
                icone={<Icone symbole="magnifyingglass" cote={14} />}
              />
              <Bouton disabled>Doux désactivé</Bouton>
              <Bouton variante="fantome" disabled>
                Fantôme désactivé
              </Bouton>
            </Ligne>
            <p className="text-second text-encre-second">
              Le bouton plein n'apparaît qu'une fois par en-tête : il est dans
              celui de la galerie et dans le dialogue.
            </p>
          </Section>

          <Section titre="ChampRecherche, ChampTexte, ZoneTexte">
            <Ligne>
              <ChampRecherche valeur={vide} onChange={setVide} />
              <ChampRecherche
                valeur={recherche}
                onChange={setRecherche}
                invite="Rechercher une réunion"
              />
            </Ligne>
            <Ligne>
              <ChampTexte
                aria-label="Titre"
                placeholder="Titre de la réunion"
                className="w-55"
              />
              <ChampTexte
                aria-label="Durée"
                defaultValue="12a"
                invalide
                className="w-30"
              />
              <ChampTexte
                aria-label="Désactivé"
                defaultValue="Verrouillé"
                disabled
                className="w-40"
              />
              <ChampTexte
                aria-label="Note"
                compacte
                placeholder="Compacte : petites fenêtres"
                className="w-55 text-second"
              />
            </Ligne>
            <ZoneTexte
              aria-label="Notes"
              defaultValue="Une note sur deux lignes, pour voir la zone de texte."
              rows={2}
            />
          </Section>

          <Section titre="Groupe, Rangee, Interrupteur, Selecteur">
            <Groupe
              titre="Dictée"
              note="Une note sous le groupe explique ce qui n'a pas sa place dans une rangée."
            >
              <Rangee
                libelle="Son de début et de fin"
                aide="Un son court quand la dictée commence."
              >
                <Interrupteur actif={actif} onChange={setActif} />
              </Rangee>
              <Rangee libelle="Coller automatiquement">
                <Interrupteur actif={inactif} onChange={setInactif} />
              </Rangee>
              <Rangee libelle="Langue de la dictée">
                <Selecteur
                  aria-label="Langue de la dictée"
                  valeur={langue}
                  onChange={setLangue}
                  options={[
                    { valeur: "fr", libelle: "Français" },
                    { valeur: "en", libelle: "Anglais" },
                  ]}
                />
              </Rangee>
              <Rangee
                libelle="Option indisponible"
                aide="Désactivée avec son contrôle."
                desactive
              >
                <Interrupteur
                  actif={false}
                  onChange={() => undefined}
                  disabled
                />
              </Rangee>
              <Rangee libelle="Téléchargement du modèle" libre>
                <BarreDouce
                  libelle="Parakeet V3"
                  valeur={0.42}
                  detail="270 Mo sur 640"
                />
              </Rangee>
            </Groupe>
          </Section>

          <Section titre="LigneListe">
            <Groupe titre="Aujourd’hui">
              <LigneListe
                onClick={() => {}}
                actions={
                  <Menu
                    titre="Actions pour Point d’équipe"
                    icone={<Icone symbole="ellipsis.circle" cote={14} />}
                    alignement="droite"
                    elements={[{ libelle: "Renommer…", action: () => {} }]}
                  />
                }
              >
                <span className="min-w-10 shrink-0 text-corps tabular-nums text-encre-second">
                  14:00
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-fin">
                  <span className="truncate text-nom text-encre-titre">
                    Point d’équipe
                  </span>
                  <span className="truncate text-corps text-encre-second">
                    42 min · sans compte rendu
                  </span>
                </span>
                <span className="w-controle shrink-0" aria-hidden="true" />
              </LigneListe>
              <LigneListe uneLigne onClick={() => {}}>
                <span className="text-corps tabular-nums text-encre-second">
                  09:35
                </span>
                <span className="min-w-0 flex-1 truncate text-corps text-encre-corps">
                  Une ligne, centrée : une dictée.
                </span>
              </LigneListe>
              <LigneListe compacte onClick={() => {}}>
                <span className="w-14 shrink-0 text-corps tabular-nums text-encre-second">
                  02:14
                </span>
                <span className="min-w-0 flex-1 text-corps text-encre-corps">
                  Compacte : une note dans un groupe.
                </span>
              </LigneListe>
            </Groupe>
          </Section>

          <Section titre="Onglets, PanneauOnglet, Menu">
            <Ligne>
              <Onglets
                id="galerie-onglets"
                aria-label="Sections"
                valeur={onglet}
                onChange={setOnglet}
                options={[
                  { valeur: "general", libelle: "Général" },
                  { valeur: "avance", libelle: "Avancé" },
                  { valeur: "apropos", libelle: "À propos" },
                ]}
              />
              <Menu
                titre="Exporter"
                elements={[
                  { libelle: "Texte brut", action: () => undefined },
                  { libelle: "Markdown", action: () => undefined },
                  {
                    libelle: "Sous-titres",
                    action: () => undefined,
                    desactive: true,
                  },
                ]}
              />
              <Menu
                titre="Plus d'actions"
                icone={<Icone symbole="ellipsis.circle" />}
                alignement="droite"
                elements={[{ libelle: "Renommer", action: () => undefined }]}
              />
              <Onglets
                filtre
                aria-label="Filtre"
                valeur={filtre}
                onChange={setFiltre}
                options={[
                  { valeur: "tout", libelle: "Tout" },
                  { valeur: "favoris", libelle: "Favoris" },
                ]}
              />
            </Ligne>
            <PanneauOnglet id="galerie-onglets" valeur={onglet}>
              <p className="text-corps text-encre-second">
                Le panneau de l’onglet choisi ({onglet}).
              </p>
            </PanneauOnglet>
          </Section>

          <Section titre="Bandeau, DetailTechnique">
            <Bandeau
              message="Le micro n'est pas accessible."
              actions={<Bouton>Ouvrir les réglages</Bouton>}
            />
            <Bandeau message="Un bandeau sans action." />
            <Bandeau
              message="Un échec, et ce que le moteur en a dit."
              detail="connection refused (os error 111)"
            />
            <DetailTechnique texte="No such file or directory (os error 2)" />
            <Bandeau
              ton="info"
              icone={<Icone symbole="waveform" cote={14} />}
              message="Une invitation, en role status."
              actions={<Bouton>Commencer</Bouton>}
            />
          </Section>

          <Section titre="Touche, Touches, Etiquette, Roue, BarreDouce">
            <Ligne>
              <Touche libelle="Ctrl" />
              <Touches libelle="Ctrl+Maj+Espace" />
              <Touches libelle="⇧⌘Espace" />
              <Touches libelle="⌃⌥N" compacte />
            </Ligne>
            <Ligne>
              <Etiquette>Conseillé</Etiquette>
              <Etiquette>Nom propre</Etiquette>
              <Etiquette className="tabular-nums">12 / 800</Etiquette>
              <Etiquette compacte className="text-second">
                Compacte
              </Etiquette>
            </Ligne>
            <Ligne>
              <Roue />
              <Roue cote={20} />
              <BarreDouce libelle="Transcription en cours" />
            </Ligne>
            <BarreDouce
              libelle="Transcription"
              valeur={0.7}
              detail="3 min restantes"
            />
          </Section>

          <Section titre="Choix">
            <Choix
              aria-label="Geste"
              compacte
              className="grid grid-cols-3 gap-petit"
              valeur={geste}
              onChange={setGeste}
              options={[
                [
                  "maintenir",
                  "Maintenir",
                  "Parlez tant que la touche est enfoncée.",
                ],
                [
                  "appuyer",
                  "Appuyer",
                  "Un appui pour commencer, un pour finir.",
                ],
                [
                  "desactive",
                  "Indisponible",
                  "Une option qu’on ne peut pas choisir.",
                ],
              ].map(([valeur, nom, aide]) => ({
                valeur,
                desactive: valeur === "desactive",
                contenu: (
                  <span className="flex flex-col gap-fin">
                    <span className="text-corps text-encre-titre">{nom}</span>
                    <span className="text-corps text-encre-second">{aide}</span>
                  </span>
                ),
              }))}
            />
            <Ligne>
              <Choix
                aria-label="Icône"
                forme="icone"
                className="flex gap-fin"
                valeur={glyphe}
                onChange={setGlyphe}
                options={(
                  ["mic", "wand.and.sparkles", "envelope"] as const
                ).map((v) => ({
                  valeur: v,
                  libelle: v,
                  contenu: <Icone symbole={v} cote={16} />,
                }))}
              />
            </Ligne>
            <Choix
              aria-label="Gabarit"
              forme="ligne"
              className="flex w-90 flex-col gap-fin"
              valeur={ligne}
              onChange={setLigne}
              options={[
                { valeur: "compte-rendu", contenu: "Compte rendu" },
                { valeur: "decisions", contenu: "Décisions et actions" },
                {
                  valeur: "indisponible",
                  contenu: "Indisponible",
                  desactive: true,
                },
              ]}
            />
            <Choix
              aria-label="Aperçu"
              forme="tuile"
              className="grid w-90 grid-cols-3 gap-petit"
              valeur={tuile}
              onChange={setTuile}
              options={[
                { valeur: "clair", libelle: "Clair", groupe: "Un groupe" },
                { valeur: "sombre", libelle: "Sombre", groupe: "Un groupe" },
                { valeur: "autre", libelle: "Autre", groupe: "Un second" },
              ].map((o) => ({
                ...o,
                contenu: <span className="flex-1 bg-surface-repos" />,
              }))}
            />
          </Section>

          <Section titre="Carte, EtatVide, Legende">
            <Carte>
              <h3 className="text-titre-section text-encre-titre">Une carte</h3>
              <p className="text-corps text-encre-second">
                Surface taillée, grand rayon, contenu à gauche.
              </p>
            </Carte>
            <Carte marge={false}>
              <EtatVide
                titre="Aucune transcription"
                texte="Glissez un fichier audio ou vidéo dans la fenêtre."
                icone={<Icone symbole="doc.text" cote={28} />}
                actions={<Bouton>Choisir un fichier</Bouton>}
              />
            </Carte>
          </Section>

          <Section titre="Dialogue, useConfirmation, Feuille">
            <Ligne>
              <Bouton onClick={() => setDialogue(true)}>
                Ouvrir le dialogue
              </Bouton>
              <Bouton
                onClick={() =>
                  demander({
                    titre: "Vider la corbeille ?",
                    texte: "Trois dictées seront effacées pour de bon.",
                    libelle: "Vider",
                    annuler: "Annuler",
                    action: () => undefined,
                  })
                }
              >
                Demander une confirmation
              </Bouton>
              <Bouton onClick={() => setFeuille(true)}>
                Ouvrir la feuille
              </Bouton>
            </Ligne>
            {confirmation}
            {feuille && (
              <Feuille
                idTitre="galerie-feuille"
                onFermer={() => setFeuille(false)}
              >
                <div className="flex flex-col gap-moyen">
                  <h2
                    id="galerie-feuille"
                    className="text-titre-section text-encre-titre"
                  >
                    Une feuille
                  </h2>
                  <Legende>Un intertitre, un niveau plus bas</Legende>
                  <p className="text-corps text-encre-corps">
                    Le détail d’une dictée, les nouveautés.
                  </p>
                  <div className="flex justify-end">
                    <Bouton onClick={() => setFeuille(false)}>Fermer</Bouton>
                  </div>
                </div>
              </Feuille>
            )}
            <Dialogue
              ouvert={dialogue}
              titre="Supprimer la réunion ?"
              texte="L'enregistrement et son compte rendu partent à la corbeille."
              confirmer={{
                libelle: "Supprimer",
                action: () => setDialogue(false),
              }}
              annuler="Annuler"
              onFermer={() => setDialogue(false)}
            />
          </Section>

          <Section titre="Marque, Stamp">
            <div className="flex flex-wrap items-center gap-moyen">
              <Marque className="text-marque" />
              {["0", "1", "2", "3", "4", "5"].map((id) => (
                <Stamp key={id} id={id} />
              ))}
            </div>
          </Section>
          <Section titre="Icone">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-petit">
              {SYMBOLES.map((symbole) => (
                <div
                  key={symbole}
                  className="flex items-center gap-petit text-mention text-encre-second"
                >
                  <Icone symbole={symbole} className="text-encre-corps" />
                  {symbole}
                </div>
              ))}
            </div>
          </Section>

          <Section titre="Page, EntetePage">
            <Carte marge={false}>
              <EntetePage
                titre="Point hebdomadaire"
                sousTitre="26 novembre, 31 min"
                retour={{ libelle: "Réunions", action: () => undefined }}
                actions={<Bouton>Exporter</Bouton>}
              />
            </Carte>
          </Section>
        </Page>
      </main>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Galerie />
  </React.StrictMode>,
);

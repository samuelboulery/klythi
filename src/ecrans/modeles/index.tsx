import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@/app/navigation";
import { useModelStore } from "@/stores/modelStore";
import { Onglets, Page, PanneauOnglet } from "@/ui";
import { PreferenceList } from "@/ui/preferences";
import { formatOctets, speechBytes } from "./format";
import { ModeleTexte } from "./ModeleTexte";
import { Transcription, SYSTEME } from "./Transcription";
import { Voix } from "./Voix";

const families = [
  { valeur: "transcription", icon: "waveform", color: "bg-accent" },
  { valeur: "texte", icon: "wand.and.sparkles", color: "bg-accent/50" },
  { valeur: "voix", icon: "mic", color: "bg-encre-titre" },
] as const;

type Family = (typeof families)[number]["valeur"];

/** Catalog sizes of complete downloads only. OS services and remote
 * models occupy no known space in the Klythi library. */
const Storage = ({ sizes }: { sizes: Record<Family, number | null> }) => {
  const { t, i18n } = useTranslation("modeles");
  const total = Object.values(sizes).reduce<number>(
    (n, size) => n + (size ?? 0),
    0,
  );
  const complete = Object.values(sizes).every((size) => size !== null);
  const format = (size: number | null) =>
    size === null ? t("storage.unknown") : formatOctets(size, i18n.language);
  return (
    <section
      aria-label={t("storage.label")}
      className="flex flex-col gap-petit rounded-carte bg-fond px-5 py-large text-corps"
    >
      <div className="flex flex-wrap justify-between gap-petit text-encre-titre">
        <span className="font-medium">{t("storage.label")}</span>
        <strong className="tabular-nums">
          {format(complete ? total : null)}
        </strong>
      </div>
      <div
        aria-hidden="true"
        className="storage-trame flex h-[10px] overflow-hidden rounded-sm bg-nav-active"
      >
        {complete &&
          families.map((f) => {
            const size = sizes[f.valeur];
            return size ? (
              <span key={f.valeur} className={f.color} style={{ flex: size }} />
            ) : null;
          })}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-demi text-meta text-encre-second">
        {families.map((f) => (
          <li key={f.valeur} className="flex items-center gap-petit">
            <span className={"size-2 " + f.color} aria-hidden="true" />
            {t("storage." + f.valeur)} · {format(sizes[f.valeur])}
          </li>
        ))}
      </ul>
    </section>
  );
};

export const EcranModeles = () => {
  const { t: tc } = useTranslation("commun");
  const { t } = useTranslation("modeles");
  const selected = useNavigation((s) => s.element);
  const open = useNavigation((s) => s.ouvrir);
  const tab =
    selected === "texte" || selected === "voix" ? selected : "transcription";
  const [textSize, setTextSize] = useState<number | null>(null);
  const [voiceSize, setVoiceSize] = useState<number | null>(null);
  const models = useModelStore((s) => s.models);
  const loading = useModelStore((s) => s.loading);
  const error = useModelStore((s) => s.error);
  const speechSize =
    models.length === 0 && (loading || error)
      ? null
      : models.reduce(
          (n, m) =>
            m.is_downloaded && m.id !== SYSTEME
              ? n + speechBytes(m.size_mb)
              : n,
          0,
        );
  return (
    <Page
      titre={tc("rubriques.modeles.titre")}
      sousTitre={tc("rubriques.modeles.sousTitre")}
    >
      <Storage
        sizes={{ transcription: speechSize, texte: textSize, voix: voiceSize }}
      />
      <Onglets<Family>
        id="models"
        underline
        aria-label={t("storage.families")}
        options={families.map((f) => ({
          ...f,
          libelle: t("storage." + f.valeur),
        }))}
        valeur={tab}
        onChange={open}
      />
      {/* Keep download subscriptions and pending edits alive when switching. */}
      <PanneauOnglet id="models" valeur={tab} className="pt-petit">
        <PreferenceList value>
          <div hidden={tab !== "transcription"}>
            <Transcription />
          </div>
          <div hidden={tab !== "texte"}>
            <ModeleTexte onSize={setTextSize} />
          </div>
          <div hidden={tab !== "voix"}>
            <Voix onSize={setVoiceSize} />
          </div>
        </PreferenceList>
      </PanneauOnglet>
    </Page>
  );
};

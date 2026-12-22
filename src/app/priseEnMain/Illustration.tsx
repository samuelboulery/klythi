import { useTranslation } from "react-i18next";
import {
  MicrophoneButton,
  PillFrame,
  ProposalCard,
} from "@/fenetres/pastille/PillFrame";

const ignore = () => undefined;
const exampleApp = "Zoom";

/** A video call behind the actual proposal. This illustration is inert and
 * never mounts the native window's listeners, commands or drag regions. */
export const Illustration = () => {
  const { t } = useTranslation("fenetres");
  return (
    <div
      inert
      aria-hidden="true"
      className="pointer-events-none relative flex min-h-50 items-start justify-end overflow-hidden rounded-carte border border-arete-filet bg-fond pl-moyen max-[440px]:min-h-56 [--spacing-controle:var(--spacing-controle-fenetre)]"
    >
      <div className="absolute top-chapitre bottom-large left-large grid w-2/3 max-[440px]:top-24 max-[440px]:w-4/5 grid-cols-2 gap-demi rounded-ligne border border-arete-controle bg-surface-taillee p-petit pt-page">
        <span className="absolute top-petit left-moyen flex gap-serre">
          <span className="size-2 rounded-full bg-surface-piste" />
          <span className="size-2 rounded-full bg-surface-piste" />
          <span className="size-2 rounded-full bg-surface-piste" />
        </span>
        {["bg-voix-2/10 text-voix-2", "bg-voix-1/10 text-voix-1"].map(
          (tone) => (
            <span
              key={tone}
              className={`grid place-items-center rounded-controle ${tone}`}
            >
              <svg
                viewBox="0 0 16 16"
                fill="currentColor"
                className="w-9 max-w-2/3"
              >
                <path d="M6 1h4v1h1v5h-1v1H6V7H5V2h1ZM4 10h8v1h2v2h1v2H1v-2h1v-2h2Z" />
              </svg>
            </span>
          ),
        )}
      </div>
      <div className="relative flex min-w-0 animate-flottant">
        <PillFrame
          edge="right"
          shape="proposed"
          card={<ProposalCard name={exampleApp} onAnswer={ignore} />}
        >
          <MicrophoneButton
            forme="proposed"
            niveau={0}
            pourcent={null}
            titre={t("pastille.nom")}
            ouvert={undefined}
            onClick={ignore}
          />
        </PillFrame>
      </div>
    </div>
  );
};

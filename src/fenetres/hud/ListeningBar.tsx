import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { horloge } from "@/lib/duree";
import { PixelMeter } from "./PixelMeter";

// Same dimensions and surface in the native window and the silent example.
export function HudFrame({
  children,
  mini = false,
  phase,
  preview = false,
}: {
  children: ReactNode;
  mini?: boolean;
  phase?: string;
  preview?: boolean;
}) {
  return (
    <div
      data-fenetre={preview ? undefined : "hud"}
      data-phase={phase}
      className="surface-taillee mouvement-doux flex max-h-full flex-col overflow-hidden rounded-carte text-corps text-encre-corps shadow-flottant transition-[opacity,scale] starting:scale-96 starting:opacity-0 max-w-full"
      style={{ width: mini ? 180 : 392 }}
    >
      {children}
    </div>
  );
}

export function ListeningBar({
  samples,
  level,
  still,
  modeName,
  seconds,
}: {
  samples: number[];
  level: number;
  still: boolean;
  modeName: string | null;
  seconds: number | null;
}) {
  const { t } = useTranslation("fenetres");
  return (
    <div className="flex h-11 items-center gap-moyen bg-(--hud-fond) pr-large text-(--hud-encre)">
      <PixelMeter
        samples={samples}
        level={level}
        still={still}
        label={t("hud.niveauMicro")}
      />
      {modeName && (
        <span className="flex h-8 min-w-20 max-w-40 items-center justify-center rounded-controle bg-(--hud-mode) px-moyen text-second font-semibold">
          <span className="truncate">{modeName}</span>
        </span>
      )}
      {seconds != null && (
        <span
          role="timer"
          className="shrink-0 font-mono text-meta tabular-nums"
          aria-label={t("hud.duree")}
        >
          {horloge(seconds)}
        </span>
      )}
    </div>
  );
}

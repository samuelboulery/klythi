import { cx } from "@/ui";

// A narrow track has less room than the dictation HUD. A fixed pixel grid
// stays legible at either width and in the system high-contrast palette.
const bars = [1, 3, 5, 3, 3, 1, 3, 5, 3, 1, 3, 5, 3, 1];

export const TrackLevel = ({ mic, value }: { mic: boolean; value: number }) => (
  <span
    aria-hidden
    data-jauge
    className={cx(
      "flex h-5 min-w-0 w-full items-center gap-px",
      mic ? "text-succes" : "text-accent",
    )}
  >
    {bars.map((height, i) => {
      const lit = i < Math.round(value * bars.length);
      return (
        <span
          key={i}
          data-eteinte={!lit || undefined}
          className={cx(
            "mouvement-vif flex-1 bg-current transition-opacity [mask-image:repeating-linear-gradient(currentColor_0_3px,transparent_3px_4px)]",
            !lit && "opacity-desactive forced-colors:opacity-100",
          )}
          style={{ height: height * 4 - 1 }}
        />
      );
    })}
  </span>
);

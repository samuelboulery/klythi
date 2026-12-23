import type { ReactNode } from "react";
import { cx } from "./cx";
import { EntetePage, type EntetePageProps } from "./EntetePage";

export interface PageProps extends EntetePageProps {
  children: ReactNode;
  /** Fixed strip under the scrolling content. */
  pied?: ReactNode;
  /**
   * The content fills the height left and does not scroll as a whole: for a
   * screen whose own list or table scrolls.
   */
  fixe?: boolean;
  /** The content takes the full width instead of the reading width. */
  large?: boolean;
}

/**
 * A screen: header, then scrolling content at the same gutter, bounded to the
 * reading width (1070px) unless `large`. The header always spans the window, so
 * its actions keep their place from one screen to the next.
 */
export const Page = ({
  children,
  pied,
  fixe = false,
  large = false,
  ...entete
}: PageProps) => (
  <div className="flex h-full min-h-0 flex-col">
    <EntetePage {...entete} />
    <div
      className={cx(
        "min-h-0 flex-1",
        fixe ? "flex flex-col" : "-mt-serre scroll-pt-serre overflow-y-auto",
      )}
    >
      <div
        className={cx(
          "flex flex-col gap-large px-gouttiere pb-page mx-auto w-full",
          // Leave the first focus ring inside the scrolling viewport.
          fixe ? "min-h-0 flex-1" : "pt-serre",
          !large &&
            "max-w-[calc(var(--spacing-colonne)+2*var(--spacing-gouttiere))]",
        )}
      >
        {children}
      </div>
    </div>
    {pied}
  </div>
);

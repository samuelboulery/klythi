import { Roue } from "@/ui";
import { BarreTitre } from "./BarreTitre";
import { Fond } from "./Shell";

/**
 * What the window shows while the launch reads the permissions and the
 * model: the ground, the title strip (it still moves and closes on Windows)
 * and a waiting wheel, never an empty window.
 */
export const Verification = () => (
  <div className="relative isolate flex h-screen cursor-default select-none overflow-hidden">
    <Fond />
    <BarreTitre />
    <main className="relative grid min-w-0 flex-1 place-items-center pt-titre">
      <Roue cote={20} />
    </main>
  </div>
);

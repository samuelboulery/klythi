import { useEffect, useState } from "react";
import { commands } from "@/bindings";

/**
 * Whether a meeting that starts now has a live transcript: as chosen in the
 * settings, or, when nobody chose (`meeting.live_transcript` null), only
 * with a transcription model that keeps up on this machine (the backend
 * decides, `get_live_transcript_default`).
 */
export function useDirect(choisi: boolean | null | undefined): boolean {
  const [parDefaut, setParDefaut] = useState(false);
  useEffect(() => {
    if (choisi !== null && choisi !== undefined) return;
    let actif = true;
    commands
      .getLiveTranscriptDefault()
      .then((v) => {
        if (actif) setParDefaut(v);
      })
      .catch((e) => console.error("get_live_transcript_default failed:", e));
    return () => {
      actif = false;
    };
  }, [choisi]);
  return choisi ?? parDefaut;
}

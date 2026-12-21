import { useState } from "react";
import type { SourceContext } from "./QuestionATous";
import { useNavigation } from "@/app/navigation";
import { Editeur } from "@/ecrans/transcriptions/editeur/Editeur";
import { Fiche } from "./Fiche";
import { EDITER } from "./liste";
import { ListeReunions } from "./ListeReunions";

/**
 * Meetings screen: the list, or one meeting when the navigation holds its id,
 * or the editor of its transcript, which stays in this section (MAC-B-01).
 * Mac: VueReunions in Reunions.swift, the page of VueFichiers.
 */
export const Reunions = () => {
  const [source, setSource] = useState<SourceContext | null>(null);
  const element = useNavigation((s) => s.element);
  const ouvrir = useNavigation((s) => s.ouvrir);
  if (element?.startsWith(EDITER)) {
    const id = element.slice(EDITER.length);
    return <Editeur key={element} id={id} surFiche={() => ouvrir(id)} />;
  }
  return element ? (
    <Fiche key={element} id={element} />
  ) : (
    <ListeReunions source={source} onSource={setSource} />
  );
};

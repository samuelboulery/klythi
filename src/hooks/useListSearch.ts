import { useState } from "react";
import type { Rubrique } from "@/app/navigation";

type SearchKey = Rubrique | "vocabulaire-packs" | "vocabulaire-remplacements";

// Kept in this window only. No document text in preferences, URLs or logs.
const queries = new Map<SearchKey, string>();

export function useListSearch(section: SearchKey) {
  const [query, setQuery] = useState(() => queries.get(section) ?? "");
  return [
    query,
    (value: string) => {
      if (value) queries.set(section, value);
      else queries.delete(section);
      setQuery(value);
    },
  ] as const;
}

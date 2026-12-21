import { useState } from "react";
import type { Rubrique } from "@/app/navigation";

// Kept in this window only. No document text in preferences, URLs or logs.
const queries = new Map<Rubrique, string>();

export function useListSearch(section: Rubrique) {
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

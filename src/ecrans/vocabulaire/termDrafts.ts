import { create } from "zustand";
import type { TermKind, VocabularyTerm } from "@/bindings";

/** Keep the exact input, including a trailing separator before the next alias. */
export interface TermFields {
  form: string;
  aliases: string;
  kind: TermKind;
}

export const termFields = (term: VocabularyTerm | null): TermFields => ({
  form: term?.form ?? "",
  aliases: (term?.aliases ?? []).join(", "),
  kind: term?.kind ?? "proper-name",
});

/** Compare the stored values, not the current positions in a filtered list. */
export const sameTerm = (a: VocabularyTerm, b: VocabularyTerm | undefined) =>
  a.form === b?.form &&
  a.kind === b.kind &&
  JSON.stringify(a.aliases ?? []) === JSON.stringify(b.aliases ?? []);

// A saved term is keyed by its original spelling. null is the addition form.
// This store lives only in this window. It does not update Rust or settings.
type Key = string | null;
interface Draft {
  original: VocabularyTerm | null;
  fields: TermFields;
}
interface TermDrafts {
  selected: Key | undefined;
  drafts: Map<Key, Draft>;
  select: (key: Key | undefined) => void;
  change: (term: VocabularyTerm | null, fields: TermFields) => void;
  discard: (key: Key, submitted: Draft | undefined) => void;
}

export const useTermDrafts = create<TermDrafts>((set) => ({
  selected: undefined,
  drafts: new Map(),
  select: (selected) => set({ selected }),
  change: (term, fields) =>
    set((state) => {
      const key = term?.form ?? null;
      const original = state.drafts.get(key)?.original ?? term;
      const initial = termFields(original);
      const drafts = new Map(state.drafts);
      if (
        initial.form === fields.form &&
        initial.aliases === fields.aliases &&
        initial.kind === fields.kind
      )
        drafts.delete(key);
      else drafts.set(key, { original, fields });
      return { drafts };
    }),
  discard: (key, submitted) =>
    set((state) => {
      // A save may finish after a different row was opened or edited.
      if (state.drafts.get(key) !== submitted) return state;
      const drafts = new Map(state.drafts);
      drafts.delete(key);
      return {
        drafts,
        selected: state.selected === key ? undefined : state.selected,
      };
    }),
}));

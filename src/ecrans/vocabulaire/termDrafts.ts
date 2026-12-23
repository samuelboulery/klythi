import { create } from "zustand";
import type { Remplacement } from "@/ecrans/reglages/dictionnaire";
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
interface Draft<T, F> {
  original: T | null;
  fields: F;
}
interface DraftStore<T, F> {
  selected: Key | undefined;
  drafts: Map<Key, Draft<T, F>>;
  select: (key: Key | undefined) => void;
  change: (term: T | null, fields: F) => void;
  discard: (key: Key, submitted: Draft<T, F> | undefined) => void;
}

function createDraftStore<T, F>(
  keyFor: (record: T) => string,
  initial: (record: T | null) => F,
  equal: (a: F, b: F) => boolean,
) {
  return create<DraftStore<T, F>>((set) => ({
    selected: undefined,
    drafts: new Map(),
    select: (selected) => set({ selected }),
    change: (record, fields) =>
      set((state) => {
        const key = record === null ? null : keyFor(record);
        const original = state.drafts.get(key)?.original ?? record;
        const drafts = new Map(state.drafts);
        if (equal(initial(original), fields)) drafts.delete(key);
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
}

export const useTermDrafts = createDraftStore<VocabularyTerm, TermFields>(
  (term) => term.form,
  termFields,
  (a, b) => a.form === b.form && a.aliases === b.aliases && a.kind === b.kind,
);

// The settings format allows repeated phrases. A filtered list or an
// import can also change the order, so only number identical pairs.
export function identifyRules(rules: Remplacement[]) {
  const occurrences = new Map<string, number>();
  return rules.map((rule) => {
    const pair = JSON.stringify([rule.from, rule.to]);
    const count = occurrences.get(pair) ?? 0;
    occurrences.set(pair, count + 1);
    return { ...rule, id: pair + count };
  });
}
export const useRuleDrafts = createDraftStore<
  Remplacement & { id: string },
  Remplacement
>(
  (rule) => rule.id,
  (rule) => ({ from: rule?.from ?? "", to: rule?.to ?? "" }),
  (a, b) => a.from === b.from && a.to === b.to,
);

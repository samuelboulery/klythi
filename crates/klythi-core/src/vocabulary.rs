//! The user's vocabulary, corrected into a transcript after the engine ran.
//!
//! Most engines (Parakeet, Canary, Cohere, macOS) never hear the custom
//! words, so the text they return spells a name as it sounds: "clitie" for
//! Klythi, "lefebvre" for Lefèvre, "R G A A" for RGAA. This brings those
//! spellings back to the user's own, by a French phonetic key rather than
//! Soundex (an English algorithm that also skipped every accented term), and
//! by the pronunciations a term declares (`alias`), which match exactly.
//!
//! Rules that keep ordinary words alone: a term shorter than four letters
//! only matches exactly, a group of words never starts or ends on a short
//! function word ("à", "la", "est") unless an alias spells it so, and a
//! candidate whose length differs by more than a quarter is skipped.

use serde::{Deserialize, Serialize};

use crate::text::fold;

/// One term of the vocabulary: how it is written, and how the engine may
/// hear it.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct Term {
    #[serde(rename = "forme")]
    pub form: String,
    /// Spellings the engine produces for it ("figue ma" for Figma), matched
    /// exactly after folding.
    #[serde(rename = "alias", default, skip_serializing_if = "Vec::is_empty")]
    pub aliases: Vec<String>,
    /// Matched by its spellings only, never by sound: the terms of a pack,
    /// which nobody chose one by one, must not touch ordinary words.
    #[serde(skip)]
    pub exact: bool,
}

impl Term {
    pub fn new(form: impl Into<String>) -> Self {
        Self {
            form: form.into(),
            aliases: Vec::new(),
            exact: false,
        }
    }

    /// The same term, matched by its spellings only.
    pub fn exact(mut self) -> Self {
        self.exact = true;
        self
    }

    pub fn with_aliases(mut self, aliases: &[&str]) -> Self {
        self.aliases = aliases.iter().map(|a| a.to_string()).collect();
        self
    }
}

/// The terms Klythi knows without being told: its own name, which no engine
/// spells right ("Cliti", "Clitty" in the recorded bench). They come after
/// the person's own terms and before the packs', and never show in the
/// list the person edits.
pub fn built_in() -> Vec<Term> {
    vec![Term::new("Klythi").with_aliases(&[
        "cliti", "clitty", "clitie", "clity", "kliti", "klity", "klitie", "klyti", "clithy",
    ])]
}

/// A corrected text and which terms it wrote, by index, once per change.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Corrected {
    pub text: String,
    pub hits: Vec<usize>,
}

/// Largest phonetic distance accepted, as a share of the longer key.
const MAX_DISTANCE: f64 = 0.25;
/// Added per extra word of a group, so one word beats a group at equal sound.
const GROUP_COST: f64 = 0.05;
/// Shortest term key matched by sound; shorter terms match exactly only.
const MIN_FUZZY_LEN: usize = 4;
/// Longest group of words tried; spelled letters ("R G A A") use all of it.
const MAX_GROUP: usize = 4;

/// French function words that may not open or close a group matched by
/// sound: "à Cyriel" is not "Cyrielle", "Kubernetes est" is not Kubernetes.
/// Elided ones ("l'", "d'") need no entry: the word after them never joins
/// a group.
const FUNCTION_WORDS: &[&str] = &[
    "a", "au", "aux", "ce", "de", "des", "du", "en", "est", "et", "la", "le", "les", "ne", "on",
    "ou", "par", "se", "sur", "un", "une", "y",
];

/// Elided articles and pronouns split from the word they lean on, so
/// "d'écuilly" reads as "d'" + "écuilly".
const ELISIONS: &[&str] = &[
    "jusqu", "lorsqu", "puisqu", "qu", "c", "d", "j", "l", "m", "n", "s", "t",
];

/// `text` with the terms written as the user writes them.
pub fn correct(text: &str, terms: &[Term]) -> Corrected {
    let keys = TermKeys::new(terms);
    let words = split_words(text);
    if keys.is_empty() || words.is_empty() {
        return Corrected {
            text: text.to_string(),
            hits: Vec::new(),
        };
    }

    let mut out = String::with_capacity(text.len());
    let mut hits = Vec::new();
    let mut i = 0;
    while i < words.len() {
        let found = best_match(&words[i..], &keys);
        let (n, replacement) = match found {
            Some(m) => {
                let original: String = words[i..i + m.words]
                    .iter()
                    .map(|w| w.core)
                    .collect::<Vec<_>>()
                    .join(" ");
                let written = with_case(&terms[m.term].form, words[i].core);
                if written != original {
                    hits.push(m.term);
                }
                (m.words, Some(written))
            }
            None => (1, None),
        };
        let first = &words[i];
        let last = &words[i + n - 1];
        if i > 0 && !first.glued {
            out.push(' ');
        }
        out.push_str(first.prefix);
        match replacement {
            Some(written) => out.push_str(&written),
            None => out.push_str(first.core),
        }
        out.push_str(last.suffix);
        i += n;
    }
    Corrected { text: out, hits }
}

/// The forms of `terms` written in `text`, word for word after folding, in
/// the order of `terms`: what the text model must keep spelled as is.
pub fn present<'a>(text: &str, terms: &'a [Term]) -> Vec<&'a str> {
    let words: Vec<String> = split_words(text).into_iter().map(|w| w.key).collect();
    terms
        .iter()
        .filter(|term| {
            let wanted: Vec<String> = term
                .form
                .split_whitespace()
                .map(match_key)
                .filter(|k| !k.is_empty())
                .collect();
            !wanted.is_empty() && words.windows(wanted.len()).any(|w| w == wanted.as_slice())
        })
        .map(|term| term.form.as_str())
        .collect()
}

struct Match {
    term: usize,
    words: usize,
    score: f64,
}

/// The closest term to a group starting at `words[0]`; one word wins ties.
fn best_match(words: &[Word], keys: &TermKeys) -> Option<Match> {
    let mut best: Option<Match> = None;
    for n in 1..=MAX_GROUP.min(words.len()) {
        let group = &words[..n];
        // Punctuation inside a group closes it: "Charge B, che".
        if group[..n - 1].iter().any(|w| !w.suffix.is_empty())
            || group[1..].iter().any(|w| !w.prefix.is_empty() || w.glued)
            || group.iter().any(|w| w.key.is_empty())
        {
            break;
        }
        let spelled = group.iter().all(|w| w.key.chars().count() == 1);
        if n == MAX_GROUP && !spelled {
            break;
        }
        let candidate: String = group.iter().map(|w| w.key.as_str()).collect();
        if candidate.is_empty() {
            continue;
        }
        let edge_word = n > 1
            && !spelled
            && (is_function_word(&group[0].key) || is_function_word(&group[n - 1].key));
        let sound = phonetic(&candidate);
        let candidate_len = candidate.chars().count();

        for key in &keys.keys {
            // On a group with a function word at its edge, only a spelling
            // the user wrote word for word: "du beuf" as an alias, or a form
            // of as many words ("Le Monde"), never "du bœuf" for Dubœuf.
            let exact_allowed = !edge_word || key.alias || key.words == n;
            let score = if key.text == candidate && exact_allowed {
                0.0
            } else if edge_word || key.exact_only {
                continue;
            } else {
                let key_len = key.text.chars().count() as f64;
                let len = candidate_len as f64;
                if (len - key_len).abs() > (len.max(key_len) * 0.25).max(2.0) {
                    continue;
                }
                let longest = sound.chars().count().max(key.sound.chars().count()) as f64;
                if longest == 0.0 {
                    continue;
                }
                levenshtein(&sound, &key.sound) as f64 / longest + GROUP_COST * (n - 1) as f64
            };
            if score < MAX_DISTANCE && best.as_ref().is_none_or(|b| score < b.score) {
                best = Some(Match {
                    term: key.term,
                    words: n,
                    score,
                });
            }
        }
    }
    best
}

fn is_function_word(key: &str) -> bool {
    FUNCTION_WORDS.contains(&key)
}

/// The term's own spelling, capitalised when it opens a sentence and is
/// written in lower case ("design tokens" at the start of a dictation).
fn with_case(form: &str, original: &str) -> String {
    let opens_upper = original.chars().next().is_some_and(char::is_uppercase);
    let form_has_upper = form.chars().any(char::is_uppercase);
    if opens_upper && !form_has_upper {
        let mut chars = form.chars();
        match chars.next() {
            Some(first) => first.to_uppercase().chain(chars).collect(),
            None => String::new(),
        }
    } else {
        form.to_string()
    }
}

struct Key {
    term: usize,
    alias: bool,
    /// Words of the spelling, for exact matches across function words.
    words: usize,
    text: String,
    sound: String,
    exact_only: bool,
}

struct TermKeys {
    keys: Vec<Key>,
}

impl TermKeys {
    fn new(terms: &[Term]) -> Self {
        let mut keys = Vec::new();
        for (term, t) in terms.iter().enumerate() {
            let form = match_key(&t.form);
            if form.is_empty() {
                continue;
            }
            keys.push(Key {
                term,
                alias: false,
                words: t.form.split_whitespace().count(),
                exact_only: t.exact || form.chars().count() < MIN_FUZZY_LEN,
                sound: phonetic(&form),
                text: form,
            });
            for alias in &t.aliases {
                let text = match_key(alias);
                if !text.is_empty() {
                    keys.push(Key {
                        term,
                        alias: true,
                        words: alias.split_whitespace().count(),
                        exact_only: true,
                        sound: String::new(),
                        text,
                    });
                }
            }
        }
        Self { keys }
    }

    fn is_empty(&self) -> bool {
        self.keys.is_empty()
    }
}

/// Folded letters and digits only: "Next.js" and "next j s" both give
/// "nextjs", "Dubœuf" gives "duboeuf".
fn match_key(text: &str) -> String {
    let mut out = String::new();
    for c in fold(text).chars() {
        match c {
            'œ' => out.push_str("oe"),
            'æ' => out.push_str("ae"),
            c if c.is_alphanumeric() => out.push(c),
            _ => {}
        }
    }
    out
}

/// A rough French sound of a folded key: "clitie" and "klythi" both give
/// "kliti", "lefebvre" and "lefevre" sit one letter apart.
fn phonetic(key: &str) -> String {
    const RULES: &[(&str, &str)] = &[
        ("eau", "o"),
        ("au", "o"),
        ("ou", "u"),
        ("oo", "u"),
        ("ee", "i"),
        ("ph", "f"),
        ("qu", "k"),
        ("ck", "k"),
        ("q", "k"),
        ("ai", "e"),
        ("ei", "e"),
        ("oe", "e"),
        ("ea", "i"),
        ("th", "t"),
        ("sh", "ch"),
        ("w", "v"),
        ("y", "i"),
        ("x", "ks"),
        ("z", "s"),
        ("gu", "g"),
        ("ge", "je"),
        ("gi", "ji"),
        ("ce", "se"),
        ("ci", "si"),
        ("c", "k"),
        ("h", ""),
    ];
    let mut sound = key.to_string();
    for (from, to) in RULES {
        sound = sound.replace(from, to);
    }
    let mut out = String::with_capacity(sound.len());
    for c in sound.chars() {
        if !out.ends_with(c) {
            out.push(c);
        }
    }
    // Silent endings: "grégoire" and "grégoir", "cyrielle" and "cyriel".
    while out.chars().count() > 3 && out.ends_with(['e', 's', 't', 'd']) {
        out.pop();
    }
    out
}

fn levenshtein(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let mut previous: Vec<usize> = (0..=b.len()).collect();
    let mut current = vec![0; b.len() + 1];
    for (i, ca) in a.iter().enumerate() {
        current[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let substitution = previous[j] + usize::from(ca != cb);
            current[j + 1] = substitution.min(previous[j + 1] + 1).min(current[j] + 1);
        }
        std::mem::swap(&mut previous, &mut current);
    }
    previous[b.len()]
}

/// A word of the text: its punctuation around, its letters, and whether it
/// leans on the previous one without a space (the word after an elision).
struct Word<'a> {
    prefix: &'a str,
    core: &'a str,
    suffix: &'a str,
    key: String,
    glued: bool,
}

fn split_words(text: &str) -> Vec<Word<'_>> {
    let mut words = Vec::new();
    for raw in text.split_whitespace() {
        let (prefix, rest) = split_prefix(raw);
        // An elision: "d'écuilly" is "d'" then "écuilly", written back joined.
        if let Some(at) = rest.find(['\'', '’']) {
            let head = &rest[..at];
            let after = at + rest[at..].chars().next().map_or(1, char::len_utf8);
            if ELISIONS.contains(&fold(head).as_str()) && after < rest.len() {
                words.push(Word {
                    prefix,
                    core: &rest[..after],
                    suffix: "",
                    key: match_key(head),
                    glued: false,
                });
                let (core, suffix) = split_suffix(&rest[after..]);
                words.push(Word {
                    prefix: "",
                    core,
                    suffix,
                    key: match_key(core),
                    glued: true,
                });
                continue;
            }
        }
        let (core, suffix) = split_suffix(rest);
        words.push(Word {
            prefix,
            core,
            suffix,
            key: match_key(core),
            glued: false,
        });
    }
    words
}

fn split_prefix(word: &str) -> (&str, &str) {
    let at = word
        .char_indices()
        .find(|(_, c)| c.is_alphanumeric())
        .map_or(word.len(), |(i, _)| i);
    word.split_at(at)
}

fn split_suffix(word: &str) -> (&str, &str) {
    let at = word
        .char_indices()
        .rev()
        .find(|(_, c)| c.is_alphanumeric())
        .map_or(0, |(i, c)| i + c.len_utf8());
    word.split_at(at)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn klythi_knows_its_own_name() {
        let terms = built_in();
        for heard in [
            "Cliti transcrit la réunion sans rien envoyer en ligne.",
            "Est-ce que Clitty gère bien les noms propres ?",
            "J'ouvre clitie pour dicter.",
        ] {
            let corrected = correct(heard, &terms).text;
            assert!(corrected.contains("Klythi"), "{corrected}");
        }
        let neutral = "Le client a cité trois clichés de la cité.";
        assert_eq!(correct(neutral, &terms).text, neutral);
    }

    fn vocabulary() -> Vec<Term> {
        vec![
            Term::new("Kubernetes"),
            Term::new("Jira"),
            Term::new("GitHub"),
            Term::new("Lefèvre"),
            Term::new("Figma").with_aliases(&["figue ma"]),
            Term::new("RGAA"),
            Term::new("Supabase"),
            Term::new("Klythi"),
            Term::new("Tauri").with_aliases(&["taux rit"]),
            Term::new("Next.js"),
            Term::new("Villeurbanne"),
            Term::new("Dubœuf").with_aliases(&["du beuf"]),
            Term::new("Postgres"),
            Term::new("Écully"),
            Term::new("design tokens"),
            Term::new("Cyrielle"),
            Term::new("Grégoire"),
        ]
    }

    fn fixed(text: &str) -> String {
        correct(text, &vocabulary()).text
    }

    #[test]
    fn writes_terms_heard_otherwise() {
        let cases = [
            (
                "on déploie sur cube ernetes demain",
                "on déploie sur Kubernetes demain",
            ),
            ("le ticket est dans gira", "le ticket est dans Jira"),
            ("j'ai poussé sur guit hub", "j'ai poussé sur GitHub"),
            (
                "réunion avec madame lefebvre",
                "réunion avec madame Lefèvre",
            ),
            (
                "ouvre la maquette dans figue ma",
                "ouvre la maquette dans Figma",
            ),
            ("audit de conformité R G A A.", "audit de conformité RGAA."),
            ("la base est sur supa base", "la base est sur Supabase"),
            ("j'ai testé clitie hier", "j'ai testé Klythi hier"),
            (
                "l'app est faite avec taux rit",
                "l'app est faite avec Tauri",
            ),
            (
                "le front tourne sous next j s",
                "le front tourne sous Next.js",
            ),
            ("on se voit à ville urbaine", "on se voit à Villeurbanne"),
            ("mail de Hélène du beuf", "mail de Hélène Dubœuf"),
            ("migration vers post gress", "migration vers Postgres"),
            ("le bureau d'écuilly", "le bureau d'Écully"),
            (
                "on renomme les design tokène",
                "on renomme les design tokens",
            ),
            ("demande à Cyriel", "demande à Cyrielle"),
            ("appelle grégoir", "appelle Grégoire"),
            ("kubernetes est à jour", "Kubernetes est à jour"),
        ];
        for (heard, expected) in cases {
            assert_eq!(fixed(heard), expected, "{heard}");
        }
    }

    #[test]
    fn leaves_ordinary_sentences_alone() {
        for sentence in [
            "il fait beau ce matin à Lyon",
            "la gare est loin du centre",
            "on a fixé la date du point",
            "le taux de réussite a augmenté",
            "il a acheté du bœuf et des tomates",
            "la poste est fermée",
            "Il l'a dit, puis il est parti.",
        ] {
            assert_eq!(fixed(sentence), sentence);
        }
    }

    #[test]
    fn keeps_punctuation_and_spacing() {
        assert_eq!(fixed("« clitie », puis gira !"), "« Klythi », puis Jira !");
        assert_eq!(fixed("Clitie, c'est prêt"), "Klythi, c'est prêt");
    }

    #[test]
    fn opens_a_sentence_with_a_capital() {
        assert_eq!(fixed("design tokène renommés"), "design tokens renommés");
        assert_eq!(fixed("Design tokène renommés"), "Design tokens renommés");
    }

    #[test]
    fn counts_each_change_once() {
        let result = correct("clitie et clitie, Klythi", &vocabulary());
        assert_eq!(result.text, "Klythi et Klythi, Klythi");
        assert_eq!(result.hits, vec![7, 7]);
    }

    #[test]
    fn short_terms_match_exactly_only() {
        let terms = [Term::new("RTE"), Term::new("CI")];
        assert_eq!(correct("le réseau RTE", &terms).text, "le réseau RTE");
        assert_eq!(correct("la rate et le ci", &terms).text, "la rate et le CI");
    }

    #[test]
    fn matches_a_form_spelled_with_function_words() {
        let terms = [Term::new("Le Monde")];
        assert_eq!(
            correct("lu dans le monde hier", &terms).text,
            "lu dans Le Monde hier"
        );
    }

    #[test]
    fn an_exact_term_is_not_matched_by_sound() {
        let fuzzy = [Term::new("Redis")];
        let exact = [Term::new("Redis").with_aliases(&["rédisse"]).exact()];
        assert_eq!(
            correct("le cache redit tout", &fuzzy).text,
            "le cache Redis tout"
        );
        assert_eq!(
            correct("le cache redit tout", &exact).text,
            "le cache redit tout"
        );
        assert_eq!(correct("le cache rédisse", &exact).text, "le cache Redis");
        assert_eq!(correct("le cache redis", &exact).text, "le cache Redis");
    }

    #[test]
    fn finds_the_terms_a_text_holds() {
        let terms = vocabulary();
        assert_eq!(
            present("Lefèvre renomme les design tokens dans Figma.", &terms),
            vec!["Lefèvre", "Figma", "design tokens"]
        );
        assert!(present("la poste est fermée", &terms).is_empty());
    }

    #[test]
    fn nothing_to_do_without_terms() {
        assert_eq!(correct("bonjour", &[]).text, "bonjour");
        assert_eq!(correct("", &vocabulary()).text, "");
    }

    #[test]
    fn reads_the_file_format() {
        let term: Term =
            serde_json::from_str(r#"{ "forme": "Figma", "alias": ["figue ma"] }"#).unwrap();
        assert_eq!(term, Term::new("Figma").with_aliases(&["figue ma"]));
        let bare: Term = serde_json::from_str(r#"{ "forme": "RGAA" }"#).unwrap();
        assert!(bare.aliases.is_empty());
    }
}

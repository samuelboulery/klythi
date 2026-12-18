//! Vocabulary packs: the terms of a trade, shared as one `.klythipack` file
//! (JSON, French keys like the rest of the library). Two come with the app;
//! others are imported from a file. A pack never holds what was dictated.
//!
//! ```json
//! { "format": 1, "id": "design-ux", "version": "1.0.0",
//!   "nom": { "fr": "Design et UX", "en": "Design and UX" },
//!   "description": { "fr": "…", "en": "…" },
//!   "langues": ["fr"],
//!   "termes": [{ "forme": "Figma", "type": "nom-propre", "alias": ["figue ma"] }],
//!   "remplacements": [{ "de": "ds", "vers": "design system" }] }
//! ```

use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::vocabulary::Term;

/// The only format this build reads.
pub const FORMAT: u32 = 1;
/// Largest pack file read, in bytes.
pub const MAX_BYTES: usize = 512 * 1024;
/// Most terms in one pack.
pub const MAX_TERMS: usize = 500;
/// Longest id: lowercase letters, digits and dashes.
const MAX_ID: usize = 40;

/// A name or a description in the two languages of the interface. English
/// falls back to French.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct Label {
    pub fr: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub en: String,
}

impl Label {
    pub fn get(&self, language: &str) -> &str {
        if language.starts_with("en") && !self.en.is_empty() {
            &self.en
        } else {
            &self.fr
        }
    }
}

/// One term of a pack, in the pack's own words.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct PackTerm {
    pub forme: String,
    /// `nom-propre`, `sigle`, `lieu`, `jargon` or `autre`.
    #[serde(rename = "type", default, skip_serializing_if = "String::is_empty")]
    pub kind: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub alias: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackReplacement {
    pub de: String,
    pub vers: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Pack {
    pub format: u32,
    pub id: String,
    pub version: String,
    pub nom: Label,
    #[serde(default)]
    pub description: Label,
    #[serde(default)]
    pub langues: Vec<String>,
    pub termes: Vec<PackTerm>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub remplacements: Vec<PackReplacement>,
}

impl Pack {
    /// The terms for `vocabulary::correct`, matched by their spellings only.
    pub fn terms(&self) -> Vec<Term> {
        self.termes
            .iter()
            .map(|t| Term {
                form: t.forme.clone(),
                aliases: t.alias.clone(),
                exact: true,
            })
            .collect()
    }
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum PackError {
    #[error("the file is larger than {MAX_BYTES} bytes")]
    TooLarge,
    #[error("not a pack: {0}")]
    Json(String),
    #[error("format {0} is not read by this version")]
    Format(u32),
    #[error("the id must be lowercase letters, digits and dashes")]
    Id,
    #[error("the pack has no name")]
    Name,
    #[error("the pack has no term")]
    Empty,
    #[error("{0} terms, {MAX_TERMS} at most")]
    TooMany(usize),
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= MAX_ID
        && id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// Reads a `.klythipack`, checks it and cleans its terms: trimmed, empty
/// and duplicate forms (case aside) dropped.
pub fn parse(bytes: &[u8]) -> Result<Pack, PackError> {
    if bytes.len() > MAX_BYTES {
        return Err(PackError::TooLarge);
    }
    let mut pack: Pack =
        serde_json::from_slice(bytes).map_err(|e| PackError::Json(e.to_string()))?;
    if pack.format != FORMAT {
        return Err(PackError::Format(pack.format));
    }
    if !valid_id(&pack.id) {
        return Err(PackError::Id);
    }
    if pack.nom.fr.trim().is_empty() {
        return Err(PackError::Name);
    }
    let mut seen: Vec<String> = Vec::new();
    pack.termes.retain_mut(|t| {
        t.forme = t.forme.trim().to_string();
        t.alias.retain(|a| !a.trim().is_empty());
        let key = t.forme.to_lowercase();
        if t.forme.is_empty() || seen.contains(&key) {
            return false;
        }
        seen.push(key);
        true
    });
    pack.remplacements
        .retain(|r| !r.de.trim().is_empty() && !r.vers.trim().is_empty());
    if pack.termes.is_empty() {
        return Err(PackError::Empty);
    }
    if pack.termes.len() > MAX_TERMS {
        return Err(PackError::TooMany(pack.termes.len()));
    }
    Ok(pack)
}

/// The pack as a file, indented for a person to read.
pub fn to_json(pack: &Pack) -> String {
    serde_json::to_string_pretty(pack).unwrap_or_default()
}

const BUNDLED: [&str; 8] = [
    include_str!("../packs/developpement.klythipack"),
    include_str!("../packs/design-ux.klythipack"),
    include_str!("../packs/sante.klythipack"),
    include_str!("../packs/droit.klythipack"),
    include_str!("../packs/finance.klythipack"),
    include_str!("../packs/energie.klythipack"),
    include_str!("../packs/enseignement.klythipack"),
    include_str!("../packs/marketing.klythipack"),
];

/// The packs that come with the app.
pub fn bundled() -> Vec<Pack> {
    BUNDLED
        .iter()
        .filter_map(|text| parse(text.as_bytes()).ok())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_bundled_packs_are_valid() {
        let packs = bundled();
        assert_eq!(packs.len(), BUNDLED.len());
        for pack in &packs {
            assert!(pack.termes.len() >= 15, "{} is too thin", pack.id);
            let again = parse(to_json(pack).as_bytes()).unwrap();
            assert_eq!(&again, pack);
        }
    }

    #[test]
    fn a_pack_is_checked_and_cleaned() {
        let ok = br#"{"format":1,"id":"essai","version":"1","nom":{"fr":"Essai"},
            "termes":[{"forme":" Alpha ","alias":["alfa",""]},{"forme":"alpha"},{"forme":""}]}"#;
        let pack = parse(ok).unwrap();
        assert_eq!(pack.termes.len(), 1);
        assert_eq!(pack.termes[0].forme, "Alpha");
        assert_eq!(pack.termes[0].alias, ["alfa"]);
        assert_eq!(pack.nom.get("en"), "Essai");
        assert_eq!(
            pack.terms()[0],
            Term::new("Alpha").with_aliases(&["alfa"]).exact()
        );

        let bad_id = br#"{"format":1,"id":"Mon Pack","version":"1","nom":{"fr":"x"},"termes":[{"forme":"a"}]}"#;
        assert_eq!(parse(bad_id), Err(PackError::Id));
        let future = br#"{"format":2,"id":"x","version":"1","nom":{"fr":"x"},"termes":[]}"#;
        assert_eq!(parse(future), Err(PackError::Format(2)));
        let empty = br#"{"format":1,"id":"x","version":"1","nom":{"fr":"x"},"termes":[]}"#;
        assert_eq!(parse(empty), Err(PackError::Empty));
        assert!(matches!(parse(b"[1,2]"), Err(PackError::Json(_))));
        assert_eq!(parse(&vec![b' '; MAX_BYTES + 1]), Err(PackError::TooLarge));
    }
}

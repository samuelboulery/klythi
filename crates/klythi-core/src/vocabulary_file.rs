//! The whole personal vocabulary in one file, to take it to another
//! computer: the person's own terms (with their pronunciations and kind),
//! their replacement rules, the packs they imported or downloaded, and which
//! packs are on. JSON with French keys, like the rest of the library; the
//! extension is `.klythivocab`. The file never holds what was dictated.
//!
//! ```json
//! { "format": 1, "type": "klythi-vocabulaire",
//!   "termes": [{ "forme": "Figma", "type": "nom-propre", "alias": ["figue ma"] }],
//!   "remplacements": [{ "de": "ds", "vers": "design system" }],
//!   "packsActifs": ["design-ux"],
//!   "packs": [{ "origine": "telecharge", "pack": { "format": 1, "id": "…", … } }] }
//! ```

use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::packs::{self, Pack, PackTerm};
use crate::replacements::Replacement;

/// The only format this build reads.
pub const FORMAT: u32 = 1;
/// What the `type` key says, so that a pack or a replacement list given by
/// mistake is told apart.
pub const KIND: &str = "klythi-vocabulaire";
/// Largest file read: 40 packs at their largest, and the rest.
pub const MAX_BYTES: usize = 41 * packs::MAX_BYTES;

/// Where a pack of the file came from on the computer that wrote it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Origin {
    /// Imported from a `.klythipack`.
    Importe,
    /// Downloaded from klythi.app.
    Telecharge,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedPack {
    pub origine: Origin,
    pub pack: Pack,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VocabularyFile {
    pub format: u32,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub termes: Vec<PackTerm>,
    #[serde(default)]
    pub remplacements: Vec<Replacement>,
    /// The ids of the packs that were on, included ones too.
    #[serde(default, rename = "packsActifs")]
    pub packs_actifs: Vec<String>,
    #[serde(default)]
    pub packs: Vec<SavedPack>,
}

impl VocabularyFile {
    pub fn new(
        termes: Vec<PackTerm>,
        remplacements: Vec<Replacement>,
        packs_actifs: Vec<String>,
        packs: Vec<SavedPack>,
    ) -> Self {
        Self {
            format: FORMAT,
            kind: KIND.to_string(),
            termes,
            remplacements,
            packs_actifs,
            packs,
        }
    }
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum VocabularyFileError {
    #[error("the file is larger than {MAX_BYTES} bytes")]
    TooLarge,
    #[error("not a vocabulary file: {0}")]
    Json(String),
    #[error("not a vocabulary file")]
    Kind,
    #[error("format {0} is not read by this version")]
    Format(u32),
}

/// What `parse` read, and how many packs it left out because they no
/// longer pass `packs::parse`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Read {
    pub file: VocabularyFile,
    pub bad_packs: usize,
}

/// Reads a `.klythivocab`. Terms and rules are left as written (the app
/// checks them against its own limits); each pack goes through
/// `packs::parse`, and one that fails is dropped and counted.
pub fn parse(bytes: &[u8]) -> Result<Read, VocabularyFileError> {
    if bytes.len() > MAX_BYTES {
        return Err(VocabularyFileError::TooLarge);
    }
    let value: serde_json::Value =
        serde_json::from_slice(bytes).map_err(|e| VocabularyFileError::Json(e.to_string()))?;
    if value.get("type").and_then(|k| k.as_str()) != Some(KIND) {
        return Err(VocabularyFileError::Kind);
    }
    let mut file: VocabularyFile =
        serde_json::from_value(value).map_err(|e| VocabularyFileError::Json(e.to_string()))?;
    if file.format != FORMAT {
        return Err(VocabularyFileError::Format(file.format));
    }
    let before = file.packs.len();
    file.packs = file
        .packs
        .into_iter()
        .filter_map(|saved| {
            let bytes = serde_json::to_vec(&saved.pack).ok()?;
            packs::parse(&bytes).ok().map(|pack| SavedPack {
                origine: saved.origine,
                pack,
            })
        })
        .collect();
    let bad_packs = before - file.packs.len();
    // Only a rule with nothing to find is dropped: an empty target removes
    // a word ("euh"), a line break is what "à la ligne" writes.
    file.remplacements.retain(|r| !r.from.trim().is_empty());
    Ok(Read { file, bad_packs })
}

/// The file, indented for a person to read.
pub fn to_json(file: &VocabularyFile) -> String {
    serde_json::to_string_pretty(file).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::packs::Label;

    fn pack(id: &str) -> Pack {
        Pack {
            format: packs::FORMAT,
            id: id.into(),
            version: "1.0.0".into(),
            nom: Label {
                fr: "Essai".into(),
                en: String::new(),
            },
            description: Label::default(),
            langues: vec!["fr".into()],
            termes: vec![PackTerm {
                forme: "Alpha".into(),
                kind: "jargon".into(),
                alias: vec![],
            }],
            remplacements: vec![],
        }
    }

    fn sample() -> VocabularyFile {
        VocabularyFile::new(
            vec![PackTerm {
                forme: "Bêta".into(),
                kind: "nom-propre".into(),
                alias: vec!["beta".into()],
            }],
            vec![Replacement::new("ds", "design system")],
            vec!["design-ux".into(), "essai".into()],
            vec![SavedPack {
                origine: Origin::Telecharge,
                pack: pack("essai"),
            }],
        )
    }

    #[test]
    fn a_file_is_read_back_as_written() {
        let file = sample();
        let json = to_json(&file);
        assert!(json.contains("\"packsActifs\""));
        assert!(json.contains("\"origine\": \"telecharge\""));
        let read = parse(json.as_bytes()).unwrap();
        assert_eq!(read.file, file);
        assert_eq!(read.bad_packs, 0);
    }

    #[test]
    fn a_pack_or_a_list_given_by_mistake_is_refused() {
        let pack_json = packs::to_json(&pack("essai"));
        assert_eq!(
            parse(pack_json.as_bytes()).unwrap_err(),
            VocabularyFileError::Kind
        );
        assert_eq!(
            parse(br#"[{"de":"a","vers":"b"}]"#).unwrap_err(),
            VocabularyFileError::Kind
        );
        assert!(matches!(
            parse(b"not json").unwrap_err(),
            VocabularyFileError::Json(_)
        ));
        let later = r#"{"format":2,"type":"klythi-vocabulaire"}"#;
        assert_eq!(
            parse(later.as_bytes()).unwrap_err(),
            VocabularyFileError::Format(2)
        );
    }

    #[test]
    fn a_broken_pack_is_dropped_and_counted() {
        let mut file = sample();
        let mut broken = pack("Pas Un Id");
        broken.termes.clear();
        file.packs.push(SavedPack {
            origine: Origin::Importe,
            pack: broken,
        });
        file.remplacements.push(Replacement::new(" ", "x"));
        let read = parse(to_json(&file).as_bytes()).unwrap();
        assert_eq!(read.file.packs.len(), 1);
        assert_eq!(read.bad_packs, 1);
        assert_eq!(read.file.remplacements.len(), 1);
    }

    #[test]
    fn rules_that_remove_a_word_or_break_a_line_come_back() {
        let mut file = sample();
        file.remplacements.extend([
            Replacement::new("euh", ""),
            Replacement::new("à la ligne", "\n"),
            Replacement::new("nouveau paragraphe", "\n\n"),
            Replacement::new("", "rien à trouver"),
        ]);
        let read = parse(to_json(&file).as_bytes()).unwrap();
        file.remplacements.pop();
        assert_eq!(read.file.remplacements, file.remplacements);
    }

    #[test]
    fn missing_lists_read_as_empty() {
        let read = parse(br#"{"format":1,"type":"klythi-vocabulaire"}"#).unwrap();
        assert!(read.file.termes.is_empty());
        assert!(read.file.packs.is_empty());
    }
}

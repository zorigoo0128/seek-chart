//! Settings and drawings, kept as JSON files on this computer.

use std::{fs, io::Write, path::Path};

use serde::{Deserialize, Serialize};

use crate::model::Environment;

#[derive(Clone, Serialize, Deserialize, Default)]
pub struct Settings {
    #[serde(default)]
    pub token: String,
    #[serde(default)]
    pub environment: Environment,
}

/// Write through a temporary file so a crash cannot leave a half-written file.
/// The file is readable by the current user only, because it may hold a token.
pub fn write_atomic(path: &Path, data: &[u8]) -> Result<(), String> {
    let run = || -> std::io::Result<()> {
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir)?;
        }
        let tmp = path.with_extension("tmp");
        let mut options = fs::OpenOptions::new();
        options.write(true).create(true).truncate(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        let mut file = options.open(&tmp)?;
        file.write_all(data)?;
        file.sync_all()?;
        fs::rename(&tmp, path)
    };
    run().map_err(|e| format!("Could not save {}: {e}", path.display()))
}

/// Instrument names are used in URLs and file names, so only allow safe ones.
pub fn check_instrument(name: &str) -> Result<(), String> {
    let ok = !name.is_empty()
        && name.len() <= 32
        && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_');
    ok.then_some(())
        .ok_or_else(|| "Invalid instrument name".into())
}

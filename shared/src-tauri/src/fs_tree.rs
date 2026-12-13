//! Lazy directory reader, file preview, path existence checks and safe CRUD for the Project
//! Folder Tree View. Reads only one directory level at a time with pagination so opening huge
//! repositories (100k+ files) stays instant and memory-light.

use std::cmp::Ordering;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::Serialize;

use crate::msg;
use crate::msg::Msg;

const DEFAULT_PAGE_LIMIT: usize = 500;
const MAX_PAGE_LIMIT: usize = 2000;
const MAX_TEXT_PREVIEW_BYTES: usize = 1024 * 1024;
const MAX_IMAGE_PREVIEW_BYTES: usize = 2 * 1024 * 1024;

/// Common build/dependency directories dimmed by default when not explicitly git-tracked.
const HEAVY_DIRS: &[&str] = &[
    "node_modules", ".git", "target", "dist", "build", ".next", ".nuxt", ".venv", "venv",
    "__pycache__", ".gradle", ".cache", "out", "coverage", ".turbo", ".parcel-cache",
];

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TreeEntry {
    pub name: String,
    pub path: String,
    /// "dir", "file", or "symlink"
    pub kind: &'static str,
    pub size: u64,
    pub modified_ms: u64,
    pub hidden: bool,
    pub heavy: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirPage {
    pub path: String,
    pub entries: Vec<TreeEntry>,
    pub total: usize,
    pub has_more: bool,
    pub next_offset: usize,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FilePreview {
    pub path: String,
    /// "text", "image", or "binary"
    pub kind: &'static str,
    pub content: String,
    pub mime: String,
    pub size: u64,
    pub truncated: bool,
    pub total_lines: usize,
    pub extension: String,
    pub sha256: String,
}

/// Walks up from `cwd` looking for a project root marker (`.git`, `package.json`, `Cargo.toml`,
/// `pyproject.toml`, `go.mod`, `settings.gradle.kts`). Falls back to `cwd` if none found.
pub fn find_project_root(cwd: &str) -> String {
    let start = Path::new(cwd);
    if !start.is_dir() {
        return cwd.to_string();
    }
    const MARKERS: &[&str] = &[".git", "Cargo.toml", "package.json", "pyproject.toml", "go.mod", "settings.gradle.kts", "Makefile"];
    let mut cur = Some(start);
    let mut best_marker: Option<PathBuf> = None;
    let mut depth = 0usize;
    while let Some(dir) = cur {
        if dir.join(".git").exists() {
            return dir.to_string_lossy().into_owned();
        }
        if best_marker.is_none() && MARKERS[1..].iter().any(|m| dir.join(m).exists()) {
            best_marker = Some(dir.to_path_buf());
        }
        depth += 1;
        if depth > 16 {
            break;
        }
        cur = dir.parent();
    }
    best_marker.unwrap_or_else(|| start.to_path_buf()).to_string_lossy().into_owned()
}

/// Reads immediate entries of `dir_path`, sorted folders-first then case-insensitive alphabetical,
/// returning a single page `[offset .. offset + limit)`.
pub fn list_dir(dir_path: &str, show_hidden: bool, offset: usize, limit: usize) -> Result<DirPage, Msg> {
    let path = Path::new(dir_path);
    if !path.is_dir() {
        return Err(msg!("error.treeRead", detail = "not a folder"));
    }
    let cap = if limit == 0 { DEFAULT_PAGE_LIMIT } else { limit.min(MAX_PAGE_LIMIT) };
    let rd = fs::read_dir(path).map_err(|e| msg!("error.treeRead", detail = e))?;
    let mut items: Vec<TreeEntry> = Vec::new();
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let hidden = is_hidden_name(&name);
        if !show_hidden && hidden {
            continue;
        }
        // Use symlink_metadata so broken or cyclic symlinks never cause errors or loops.
        let Ok(meta) = fs::symlink_metadata(entry.path()) else { continue };
        let ft = meta.file_type();
        let kind = if ft.is_symlink() {
            if fs::metadata(entry.path()).is_ok_and(|m| m.is_dir()) { "dir" } else { "symlink" }
        } else if ft.is_dir() {
            "dir"
        } else {
            "file"
        };
        let modified_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map_or(0, |d| d.as_millis() as u64);
        let heavy = kind == "dir" && HEAVY_DIRS.contains(&name.as_str());
        items.push(TreeEntry {
            name,
            path: entry.path().to_string_lossy().into_owned(),
            kind,
            size: if kind == "file" { meta.len() } else { 0 },
            modified_ms,
            hidden,
            heavy,
        });
    }
    items.sort_by(compare_entries);
    let total = items.len();
    let start = offset.min(total);
    let end = (start + cap).min(total);
    let entries = items[start..end].to_vec();
    Ok(DirPage {
        path: dir_path.to_string(),
        entries,
        total,
        has_more: end < total,
        next_offset: end,
    })
}

fn compare_entries(a: &TreeEntry, b: &TreeEntry) -> Ordering {
    let ad = a.kind == "dir";
    let bd = b.kind == "dir";
    match (ad, bd) {
        (true, false) => Ordering::Less,
        (false, true) => Ordering::Greater,
        _ => a.name.to_ascii_lowercase().cmp(&b.name.to_ascii_lowercase()).then_with(|| a.name.cmp(&b.name)),
    }
}

pub fn is_hidden_name(name: &str) -> bool {
    name.starts_with('.') && name != ".env" && name != ".gitignore" && name != ".ksforge"
}

/// Reads a file safely for Quick Preview: detects images, binary files (null byte check),
/// and truncates large text files to keep memory and IPC fast.
pub fn read_preview(file_path: &str) -> Result<FilePreview, Msg> {
    let path = Path::new(file_path);
    let meta = fs::metadata(path).map_err(|e| msg!("error.treeRead", detail = e))?;
    if !meta.is_file() {
        return Err(msg!("error.treeRead", detail = "not a file"));
    }
    let size = meta.len();
    let extension = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
    let mut f = fs::File::open(path).map_err(|e| msg!("error.treeRead", detail = e))?;

    if let Some(mime) = image_mime(&extension)
        && size as usize <= MAX_IMAGE_PREVIEW_BYTES
    {
        let mut bytes = Vec::with_capacity(size as usize);
        f.read_to_end(&mut bytes).map_err(|e| msg!("error.treeRead", detail = e))?;
        let sha256 = ks_utility::sha256::sha256_hex(&bytes);
        return Ok(FilePreview {
            path: file_path.to_string(),
            kind: "image",
            content: encode_base64(&bytes),
            mime: mime.to_string(),
            size,
            truncated: false,
            total_lines: 0,
            extension,
            sha256,
        });
    }

    let read_cap = (size as usize).min(MAX_TEXT_PREVIEW_BYTES);
    let mut buf = vec![0u8; read_cap];
    let n = f.read(&mut buf).map_err(|e| msg!("error.treeRead", detail = e))?;
    buf.truncate(n);
    let sha256 = ks_utility::sha256::sha256_hex(&buf);

    let sample_len = n.min(8192);
    let is_binary = buf[..sample_len].contains(&0);
    if is_binary {
        return Ok(FilePreview {
            path: file_path.to_string(),
            kind: "binary",
            content: String::new(),
            mime: "application/octet-stream".into(),
            size,
            truncated: (size as usize) > n,
            total_lines: 0,
            extension,
            sha256,
        });
    }

    let content = String::from_utf8_lossy(&buf).into_owned();
    let total_lines = content.lines().count();
    Ok(FilePreview {
        path: file_path.to_string(),
        kind: "text",
        content,
        mime: "text/plain".into(),
        size,
        truncated: (size as usize) > n,
        total_lines,
        extension,
        sha256,
    })
}

fn image_mime(ext: &str) -> Option<&'static str> {
    match ext {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        "gif" => Some("image/gif"),
        "ico" => Some("image/x-icon"),
        "svg" => Some("image/svg+xml"),
        _ => None,
    }
}

fn encode_base64(data: &[u8]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for c in data.chunks(3) {
        let n = (u32::from(c[0]) << 16) | (u32::from(*c.get(1).unwrap_or(&0)) << 8) | u32::from(*c.get(2).unwrap_or(&0));
        for (i, shift) in [18, 12, 6, 0].into_iter().enumerate() {
            if i <= c.len() {
                out.push(A[((n >> shift) & 63) as usize] as char);
            } else {
                out.push('=');
            }
        }
    }
    out
}

/// Validates a single-segment file or folder name (rejects path traversal and separators).
pub fn is_valid_name(name: &str) -> bool {
    let t = name.trim();
    !t.is_empty()
        && t != "."
        && t != ".."
        && !t.contains('/')
        && !t.contains('\\')
        && !t.contains('\0')
        && t.len() <= 255
}

pub fn create_entry(parent: &str, name: &str, is_dir: bool) -> Result<String, Msg> {
    if !is_valid_name(name) {
        return Err(msg!("error.treeInvalidName"));
    }
    let dir = Path::new(parent);
    if !dir.is_dir() {
        return Err(msg!("error.treeRead", detail = "parent is not a folder"));
    }
    let target = dir.join(name.trim());
    if target.exists() {
        return Err(msg!("error.treeExists"));
    }
    if is_dir {
        fs::create_dir(&target).map_err(|e| msg!("error.treeWrite", detail = e))?;
    } else {
        fs::File::create(&target).map_err(|e| msg!("error.treeWrite", detail = e))?;
    }
    Ok(target.to_string_lossy().into_owned())
}

pub fn rename_entry(path_str: &str, new_name: &str) -> Result<String, Msg> {
    if !is_valid_name(new_name) {
        return Err(msg!("error.treeInvalidName"));
    }
    let src = Path::new(path_str);
    let Some(parent) = src.parent() else {
        return Err(msg!("error.treeWrite", detail = "cannot rename root"));
    };
    let dst = parent.join(new_name.trim());
    if dst.exists() {
        return Err(msg!("error.treeExists"));
    }
    fs::rename(src, &dst).map_err(|e| msg!("error.treeWrite", detail = e))?;
    Ok(dst.to_string_lossy().into_owned())
}

pub fn delete_entry(path_str: &str) -> Result<(), Msg> {
    let p = Path::new(path_str);
    if !p.exists() {
        return Ok(());
    }
    if p.parent().is_none() {
        return Err(msg!("error.treeWrite", detail = "refusing to delete root"));
    }
    if p.is_dir() && !p.is_symlink() {
        fs::remove_dir_all(p).map_err(|e| msg!("error.treeWrite", detail = e))
    } else {
        fs::remove_file(p).map_err(|e| msg!("error.treeWrite", detail = e))
    }
}

/// Checks which candidate paths exist relative to `base_dir` (for terminal diagnostic links).
pub fn paths_exist(base_dir: &str, candidates: &[String]) -> Vec<String> {
    let base = Path::new(base_dir);
    let mut found = Vec::new();
    for raw in candidates.iter().take(64) {
        let p = Path::new(raw);
        let full = if p.is_absolute() { p.to_path_buf() } else { base.join(p) };
        if full.is_file() {
            found.push(full.to_string_lossy().into_owned());
        }
    }
    found
}

/// Returns directory mtimes for a set of expanded directories so the UI can refresh only
/// folders that actually changed while focused.
pub fn dir_fingerprints(paths: &[String]) -> Vec<(String, u64)> {
    paths
        .iter()
        .take(64)
        .filter_map(|p| {
            let m = fs::metadata(p).ok()?.modified().ok()?;
            let ms = m.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64;
            Some((p.clone(), ms))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("ksforge-fstree-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn list_dir_sorts_folders_first_and_paginates() {
        let d = temp_dir("sort");
        fs::create_dir(d.join("zeta")).unwrap();
        fs::create_dir(d.join("Alpha")).unwrap();
        fs::write(d.join("beta.txt"), "hello").unwrap();
        fs::write(d.join("apple.rs"), "fn main() {}").unwrap();
        fs::write(d.join(".secret"), "hidden").unwrap();
        fs::write(d.join(".gitignore"), "target/\n").unwrap();

        let p1 = list_dir(d.to_str().unwrap(), false, 0, 3).unwrap();
        assert_eq!(p1.total, 5); // Alpha, zeta, .gitignore, apple.rs, beta.txt
        assert!(p1.has_more);
        assert_eq!(p1.entries.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(), vec!["Alpha", "zeta", ".gitignore"]);

        let p2 = list_dir(d.to_str().unwrap(), false, 3, 10).unwrap();
        assert!(!p2.has_more);
        assert_eq!(p2.entries.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(), vec!["apple.rs", "beta.txt"]);

        let all = list_dir(d.to_str().unwrap(), true, 0, 100).unwrap();
        assert_eq!(all.total, 6);
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn preview_detects_text_and_binary_files() {
        let d = temp_dir("preview");
        let txt = d.join("hello.rs");
        fs::write(&txt, "fn main() {\n  println!(\"hi\");\n}\n").unwrap();
        let pv = read_preview(txt.to_str().unwrap()).unwrap();
        assert_eq!(pv.kind, "text");
        assert_eq!(pv.total_lines, 3);
        assert_eq!(pv.extension, "rs");
        assert!(!pv.truncated);

        let bin = d.join("raw.bin");
        fs::write(&bin, b"\x00\x01\x02\x03").unwrap();
        let pb = read_preview(bin.to_str().unwrap()).unwrap();
        assert_eq!(pb.kind, "binary");
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn crud_rejects_path_traversal_names() {
        let d = temp_dir("crud");
        assert!(!is_valid_name("../evil"));
        assert!(!is_valid_name("a/b"));
        assert!(!is_valid_name(".."));
        assert!(is_valid_name("notes.md"));
        let created = create_entry(d.to_str().unwrap(), "notes.md", false).unwrap();
        let renamed = rename_entry(&created, "readme.md").unwrap();
        assert!(Path::new(&renamed).is_file());
        delete_entry(&renamed).unwrap();
        assert!(!Path::new(&renamed).exists());
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn large_dir_paginates_in_500_chunks() {
        let d = temp_dir("large");
        for i in 0..2050 {
            fs::write(d.join(format!("f_{i:04}.txt")), "").unwrap();
        }
        let page1 = list_dir(d.to_str().unwrap(), false, 0, 500).unwrap();
        assert_eq!(page1.total, 2050);
        assert_eq!(page1.entries.len(), 500);
        assert!(page1.has_more);
        assert_eq!(page1.next_offset, 500);

        let page5 = list_dir(d.to_str().unwrap(), false, 2000, 500).unwrap();
        assert_eq!(page5.entries.len(), 50);
        assert!(!page5.has_more);
        let _ = fs::remove_dir_all(&d);
    }

    #[cfg(unix)]
    #[test]
    fn symlink_loops_and_broken_symlinks_are_safe() {
        use std::os::unix::fs::symlink;
        let d = temp_dir("symlink");
        symlink(&d, d.join("self_loop")).unwrap();
        symlink(d.join("missing_target"), d.join("broken_link")).unwrap();
        let page = list_dir(d.to_str().unwrap(), false, 0, 500).unwrap();
        assert_eq!(page.total, 2);
        let loop_entry = page.entries.iter().find(|e| e.name == "self_loop").unwrap();
        assert_eq!(loop_entry.kind, "dir");
        let broken_entry = page.entries.iter().find(|e| e.name == "broken_link").unwrap();
        assert_eq!(broken_entry.kind, "symlink");
        let _ = fs::remove_dir_all(&d);
    }
}

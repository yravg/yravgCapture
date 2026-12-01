//! Item model (same shape as the extension) and the JSON store at %LOCALAPPDATA%\yravgCapture\items.json.
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Clone, Default, Debug, PartialEq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

#[derive(Serialize, Deserialize, Clone, Default, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Target {
    pub kind: String, // "control" | "region"
    pub process: String,
    pub exe_path: String,
    pub window_title: String,
    pub control_type: String,
    pub name: String,
    pub automation_id: String,
    pub class_name: String,
    pub value: String,
    pub path: Vec<String>, // ancestors, root first: `Type "name"`
    pub rect: Rect,
    pub screenshot: String,
}

#[derive(Serialize, Deserialize, Clone, Default, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    pub n: u32,
    pub comment: String,
    pub intent: String,
    pub targets: Vec<Target>,
    pub created_at: u64,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Store {
    pub next_n: u32,
    pub items: Vec<Item>,
}

impl Default for Store {
    fn default() -> Self {
        Store { next_n: 1, items: vec![] }
    }
}

pub fn data_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    base.join("yravgCapture")
}

fn file() -> PathBuf {
    data_dir().join("items.json")
}

impl Store {
    pub fn load() -> Store {
        std::fs::read_to_string(file()).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
    }

    pub fn save(&self) {
        let _ = std::fs::create_dir_all(data_dir());
        if let Ok(s) = serde_json::to_string_pretty(self) {
            let _ = std::fs::write(file(), s);
        }
    }

    /// New item (no known id) gets a fresh `n`; an existing id is replaced in place. Returns the stored item.
    pub fn upsert(&mut self, mut it: Item, now_ms: u64) -> Item {
        if let Some(old) = self.items.iter_mut().find(|o| !it.id.is_empty() && o.id == it.id) {
            it.n = old.n;
            it.created_at = old.created_at;
            *old = it.clone();
            return it;
        }
        it.n = self.next_n;
        self.next_n += 1;
        it.id = format!("i{now_ms:x}-{}", it.n);
        it.created_at = now_ms;
        self.items.push(it.clone());
        it
    }

    /// Removes the item and returns its screenshot paths so the caller can delete the files.
    pub fn delete(&mut self, id: &str) -> Vec<String> {
        let shots = self.items.iter().filter(|i| i.id == id).flat_map(|i| i.targets.iter().map(|t| t.screenshot.clone())).collect();
        self.items.retain(|i| i.id != id);
        shots
    }

    /// Clear resets numbering (the only time `n` is reused).
    pub fn clear(&mut self) -> Vec<String> {
        let shots = self.items.iter().flat_map(|i| i.targets.iter().map(|t| t.screenshot.clone())).collect();
        *self = Store::default();
        shots
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(comment: &str) -> Item {
        Item { comment: comment.into(), intent: "fix".into(), ..Default::default() }
    }

    #[test]
    fn n_is_stable_and_never_reused_until_clear() {
        let mut s = Store::default();
        let a = s.upsert(item("a"), 1);
        let b = s.upsert(item("b"), 2);
        assert_eq!((a.n, b.n), (1, 2));
        s.delete(&a.id);
        let c = s.upsert(item("c"), 3);
        assert_eq!(c.n, 3, "deleted n is not reused");
        let mut edited = b.clone();
        edited.comment = "b2".into();
        let e = s.upsert(edited, 9);
        assert_eq!((e.n, e.created_at), (2, 2), "edit keeps n and createdAt");
        s.clear();
        assert_eq!(s.upsert(item("d"), 4).n, 1, "clear restarts numbering");
    }

    #[test]
    fn json_roundtrip_uses_camel_case() {
        let mut s = Store::default();
        s.upsert(item("x"), 5);
        let j = serde_json::to_string(&s).unwrap();
        assert!(j.contains("nextN") && j.contains("createdAt"));
        assert_eq!(serde_json::from_str::<Store>(&j).unwrap(), s);
    }
}

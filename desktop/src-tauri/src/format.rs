//! Markdown for linked feedback items. Same shape as extension/feedback.js.
use crate::store::{Item, Target};
use std::collections::HashMap;

/// Collapse whitespace so a value stays on one Markdown line.
fn inline(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn code(s: &str) -> String {
    format!("`{}`", inline(s).replace('`', "'"))
}

/// Unique `#N` references in a comment, in order of first appearance.
pub fn refs_in(text: &str) -> Vec<u32> {
    let mut out = vec![];
    for part in text.split('#').skip(1) {
        let digits: String = part.chars().take_while(|c| c.is_ascii_digit()).collect();
        // `#12abc` is not a reference (mirrors the extension's ), `#12.` is.
        let boundary = part[digits.len()..].chars().next().map_or(true, |c| !c.is_alphanumeric() && c != '_');
        if let (Ok(n), true) = (digits.parse::<u32>(), boundary) {
            if !out.contains(&n) {
                out.push(n);
            }
        }
    }
    out
}

pub fn target_label(t: &Target) -> String {
    if t.kind == "region" {
        let at = if t.window_title.is_empty() { &t.process } else { &t.window_title };
        return format!("Region {}x{} in {}", t.rect.w, t.rect.h, inline(at));
    }
    let ty = if t.control_type.is_empty() { "Control" } else { &t.control_type };
    let name = [&t.name, &t.automation_id, &t.class_name].into_iter().find(|s| !s.is_empty());
    match name {
        Some(n) => format!("{ty} \"{}\"", inline(n)),
        None => ty.to_string(),
    }
}

pub fn format_feedback(items: &[Item]) -> String {
    let items: Vec<&Item> = items.iter().filter(|i| !i.targets.is_empty()).collect();
    if items.is_empty() {
        return String::new();
    }
    let by_n: HashMap<u32, &Item> = items.iter().map(|i| (i.n, *i)).collect();
    let refs_of = |it: &Item| -> Vec<u32> { refs_in(&it.comment).into_iter().filter(|n| *n != it.n && by_n.contains_key(n)).collect() };
    let mut l: Vec<String> = vec!["## Desktop Feedback".into(), String::new()];
    if items.iter().any(|i| !refs_of(i).is_empty()) {
        l.push("Items are numbered. `#N` inside feedback means \"item N below\".".into());
        l.push(String::new());
    }
    for it in &items {
        let t = &it.targets;
        let more = if t.len() > 1 { format!(" (+{} more)", t.len() - 1) } else { String::new() };
        l.push(format!("### {}. {}{more}", it.n, target_label(&t[0])));
        l.push(format!("**Intent:** {}", it.intent));
        let fb = if it.comment.trim().is_empty() { "_(reference only, no change asked)_".to_string() } else { inline(&it.comment) };
        l.push(format!("**Feedback:** {fb}"));
        let refs = refs_of(it);
        if !refs.is_empty() {
            l.push("**Refers to:**".into());
            for n in refs {
                let r = &by_n[&n].targets[0];
                l.push(format!("- #{n}: {}, {}", target_label(r), [&r.process, &r.window_title].iter().filter(|s| !s.is_empty()).map(|s| inline(s)).collect::<Vec<_>>().join(" / ")));
            }
        }
        if t.len() > 1 {
            l.push(format!("**Applies to {} elements:** the same feedback holds for each one below.", t.len()));
        }
        for (i, p) in t.iter().enumerate() {
            if t.len() > 1 {
                l.push(String::new());
                l.push(format!("#### {}{}. {}", it.n, (b'a' + (i % 26) as u8) as char, target_label(p)));
            }
            l.push(format!("**App:** {} ({})", inline(&p.process), code(&p.exe_path)));
            if !p.window_title.is_empty() {
                l.push(format!("**Window:** {}", inline(&p.window_title)));
            }
            if p.kind != "region" {
                let id = if p.automation_id.is_empty() { String::new() } else { format!(" (automation id {})", code(&p.automation_id)) };
                l.push(format!("**Control:** {}{id}", target_label(p)));
                if !p.value.is_empty() {
                    l.push(format!("**Text:** \"{}\"", inline(&p.value)));
                }
                if !p.path.is_empty() {
                    l.push(format!("**Path:** {}", p.path.iter().map(|s| inline(s)).collect::<Vec<_>>().join(" > ")));
                }
            }
            l.push(format!("**Bounds:** x={} y={} {}x{}", p.rect.x, p.rect.y, p.rect.w, p.rect.h));
            l.push(format!("**Screenshot:** {}", code(&p.screenshot)));
        }
        l.push(String::new());
    }
    l.join("
").trim_end().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Rect;

    fn ctl(kind: &str, ty: &str, name: &str) -> Target {
        Target {
            kind: kind.into(),
            process: "notepad.exe".into(),
            exe_path: r"C:\Windows\notepad.exe".into(),
            window_title: "Untitled - Notepad".into(),
            control_type: ty.into(),
            name: name.into(),
            automation_id: "15".into(),
            path: vec![r#"Window "Untitled - Notepad""#.into(), r#"Pane "Text""#.into()],
            rect: Rect { x: 10, y: 20, w: 300, h: 40 },
            screenshot: r"C:\data\shots\pick-1.png".into(),
            ..Default::default()
        }
    }

    fn item(n: u32, comment: &str, targets: Vec<Target>) -> Item {
        Item { id: format!("i{n}"), n, comment: comment.into(), intent: "fix".into(), targets, created_at: 0 }
    }

    #[test]
    fn refs_in_dedupes_and_keeps_order() {
        assert_eq!(refs_in("like #3 and #1, again #3, not #x or a#"), vec![3, 1]);
        assert!(refs_in("").is_empty());
    }

    #[test]
    fn empty_list_is_empty_string() {
        assert_eq!(format_feedback(&[]), "");
        assert_eq!(format_feedback(&[item(1, "x", vec![])]), "", "items without targets are skipped");
    }

    #[test]
    fn single_item_has_all_target_fields() {
        let md = format_feedback(&[item(1, "Make it bigger", vec![ctl("control", "Button", "Save")])]);
        assert!(md.starts_with("## Desktop Feedback\n"), "{md}");
        for want in [
            "### 1. Button \"Save\"\n",
            "**Intent:** fix",
            "**Feedback:** Make it bigger",
            "**App:** notepad.exe (`C:\\Windows\\notepad.exe`)",
            "**Window:** Untitled - Notepad",
            "**Control:** Button \"Save\" (automation id `15`)",
            "**Path:** Window \"Untitled - Notepad\" > Pane \"Text\"",
            "**Bounds:** x=10 y=20 300x40",
            "**Screenshot:** `C:\\data\\shots\\pick-1.png`",
        ] {
            assert!(md.contains(want), "missing {want:?} in\n{md}");
        }
        assert!(!md.contains("Applies to"), "single target has no multi section");
        assert!(!md.contains("Items are numbered"));
    }

    #[test]
    fn multi_target_comment_written_once() {
        let md = format_feedback(&[item(2, "Same padding", vec![ctl("control", "Button", "OK"), ctl("region", "", "")])]);
        assert!(md.contains("### 2. Button \"OK\" (+1 more)"), "{md}");
        assert!(md.contains("**Applies to 2 elements:**"));
        assert!(md.contains("#### 2a. Button \"OK\"") && md.contains("#### 2b. Region 300x40"), "{md}");
        assert_eq!(md.matches("Same padding").count(), 1);
        assert_eq!(md.matches("**Feedback:**").count(), 1);
    }

    #[test]
    fn reference_only_item() {
        let md = format_feedback(&[item(1, "", vec![ctl("control", "Edit", "Body")])]);
        assert!(md.contains("**Feedback:** _(reference only, no change asked)_"), "{md}");
    }

    #[test]
    fn refers_to_resolves_existing_items_only() {
        let a = item(1, "", vec![ctl("control", "Edit", "Body")]);
        let b = item(2, "Match #1, ignore #9 and #2", vec![ctl("control", "Button", "Go")]);
        let md = format_feedback(&[a, b]);
        assert!(md.contains("Items are numbered."), "{md}");
        assert!(md.contains("**Refers to:**\n- #1: Edit \"Body\", notepad.exe / Untitled - Notepad"), "{md}");
        assert!(!md.contains("- #9") && !md.contains("- #2:"), "unknown and self refs are dropped");
    }

    #[test]
    fn region_without_window_title_falls_back_to_process() {
        let mut t = ctl("region", "", "");
        t.window_title = String::new();
        let md = format_feedback(&[item(1, "x", vec![t])]);
        assert!(md.contains("### 1. Region 300x40 in notepad.exe"), "{md}");
        assert!(!md.contains("**Window:**"), "empty window line is dropped:
{md}");
    }

    #[test]
    fn region_has_no_control_or_path_lines() {
        let md = format_feedback(&[item(1, "x", vec![ctl("region", "", "")])]);
        assert!(md.contains("### 1. Region 300x40 in Untitled - Notepad"), "{md}");
        assert!(!md.contains("**Control:**") && !md.contains("**Path:**"));
        assert!(md.contains("**Bounds:**") && md.contains("**Screenshot:**"));
    }
}

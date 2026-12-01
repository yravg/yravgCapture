# Roadmap: linked feedback items + desktop capture

Goal: one capture tool that (a) keeps every grabbed/annotated element as a visible, editable item,
(b) lets one item point at another ("make A like B") and one comment cover several elements, and
(c) works in any Windows desktop app, not only Chrome tabs, as an installable app.

Owner decisions (2026-12-01): extension upgrades first; desktop app on Tauri + Rust;
desktop select = UI Automation control pick + drag region, both with screenshot crop.

## Gap list
- Items live only in memory, shown as a count. No list, edit, delete, persistence.
- No relation between items; the model gets unrelated comments.
- One comment = one element; repeated text for repeated elements.
- Capture stops at the browser tab.

## Steps
1. Item model v2 (extension): `{ id, n, comment, intent, targets[], createdAt }`; `n` stable, never reused until Clear.
   Acceptance: items persist across reload/navigation (chrome.storage.local).
2. Items panel: list with number, intent, element label, comment; Show (scroll + flash), Edit, Delete, Copy one.
   Acceptance: every grab and annotate appears in the panel.
3. Links: `#N` in a comment refers to item N; composer chips insert `#N`; "Refer to element" picks a new element
   as a reference item and inserts its `#N`. Output resolves each `#N` to label + selector.
4. Multi-element comment: composer "+ Element" adds more targets to the same comment.
   Output lists "Applies to (k elements)" once, comment once.
5. Local formatter `extension/feedback.js` built on Orca helpers exported by sync-orca.mjs. Test in scripts/test.mjs.
6. Desktop app `desktop/` (Tauri 2 + Rust): tray + global hotkey, full-screen transparent overlay,
   hover = UI Automation element under cursor (name, control type, automation id, window title, process),
   drag = region; screenshot crop per target; same item model, panel, links, multi-target; same Markdown shape.
   Acceptance: pick a button in Notepad/Explorer and a region in any app, copy Markdown, paste into Claude.
7. Installer: `tauri build` NSIS .exe; README install section.

## Open questions
- Desktop: send items straight to an agent (Orca terminal / file drop) or clipboard only? (owner) Default: clipboard + save PNG crops to a folder and list their paths.

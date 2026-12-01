# yravgCapture Desktop (Windows)

Pick a control or a region in any desktop app, comment on it, link items with `#N`, copy Markdown for an AI agent.
Tauri 2 + Rust. The Markdown output mirrors `extension/feedback.js` (headings `## Desktop Feedback`, `### N. label`, Intent / Feedback / Refers to / Applies to).

## Install

Run `src-tauri/target/release/bundle/nsis/yravgCapture_0.1.0_x64-setup.exe` (per-user install, no admin).
The app lives in the tray; the tray menu has Pick control, Pick region, Items and Quit.

## Hotkeys

| Keys | Action |
|------|--------|
| Ctrl+Alt+N | Pick a control: hover highlights it (UI Automation), click picks it |
| Ctrl+Alt+R | Pick a region: drag a rectangle |
| Ctrl+Alt+I | Open the Items window |

While the comment window is open, a new pick adds a target to the draft instead of replacing it.
Type `#N` in a comment to link item N. The Refer button in the comment window saves the picked control as a reference-only item and inserts `#N`.

Cancel a pick with the orange Cancel button at the bottom centre of the screen, right-click, or Esc.
The button works even when another always-on-top app (a top panel, for example) keeps keyboard focus and Esc never reaches us.
Esc is a global shortcut registered only while a pick is running.
The overlay and the comment window are re-raised above other always-on-top windows each time they show.

## Items window

Show (flashes where the target was and brings its window forward), Edit, Copy (that item as Markdown), Delete, Copy all, Clear (asks first).
Item numbers `#N` stay stable and are never reused until Clear.

## Data

- `%LOCALAPPDATA%\yravgCapture\items.json`: items and the next number.
- `%LOCALAPPDATA%\yravgCapture\shots\pick-<ms>.png`: screenshot of each pick. Delete and Clear remove the files of removed items.

## Build

```
cd desktop/src-tauri
cargo test          # Markdown formatter and store tests
cargo tauri build   # NSIS installer (needs cargo-tauri 2.x)
cargo tauri dev     # run from source
```

## Known limits

- Windows only. Controls that do not expose UI Automation (some games, custom-drawn UIs) pick as their parent window.
- Password fields: the value is never read.
- A pick that is closed without saving leaves its screenshot in `shots\` (cleaned only when an item is deleted).
- Not tested against elevated (administrator) apps: Windows normally blocks a non-elevated app from reading or hooking them.
- The Cancel button position assumes one scale factor across monitors (mixed-DPI setups may be a few pixels off).
- The installer is unsigned: SmartScreen will warn.
- While a control pick is active, left click is swallowed system-wide (that is how a click picks instead of pressing the button). Right-click, Esc or the Cancel button ends it.

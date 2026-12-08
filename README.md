![Robo Capture](assets/preview.png)

# yravgCapture

Chrome extension to hand a page to an AI agent. Same moves as the **Annotate** menu in Orca's browser, plus the original Robo Capture.

| Mode | Shortcut | What you get |
|---|---|---|
| **Annotate page element** | Alt+Shift+A | Click an element, type feedback, repeat. **Copy** puts all notes on the clipboard as Orca's "Design Feedback" Markdown. |
| **Grab page element** | Alt+Shift+G | Click an element. Orca's "Attached browser context" text is copied at once. |
| **Draw on screenshot** | Alt+Shift+D | Snapshot of the visible tab, mark it with pen or box, copy as PNG or save. |
| **Robo Capture** | - | The original picker: `<web-capture>` JSON for Claude Design. |

Right-click while grabbing opens the note box too. Esc cancels. The bar remembers your last mode.

### Items, links, one comment for many elements
- Every grab and annotation is stored (survives reload, shared across tabs). **Items** on the bar lists them: **Show** scrolls to and highlights the element, **Edit**, **Copy** one item (plus the items it refers to), **✕** delete. **Clear** deletes all after a confirm.
- **+ Element** in the note box adds another element to the same comment, so you write it once.
- Type `#N` to point at item N, click a `#N` chip, or click **Refer…** and pick any element: it is stored as a reference item and its `#N` goes into your text. Example: pick a button, type "make this look like ", click **Refer…**, pick the other button.
- **Copy** writes one Markdown block: each item once, with **Refers to** (label + selector of each `#N`) and **Applies to N elements** (details per element), so the model sees the relation without guessing.

## Desktop app (any Windows app)
`desktop/` is a Tauri app with the same items, links and Markdown for native windows: Ctrl+Alt+N picks a control, Ctrl+Alt+R a region, Ctrl+Alt+I lists items. Build the installer with `cd desktop/src-tauri && cargo tauri build`; see [desktop/README.md](desktop/README.md).

## Install (Mac and Windows), with auto-update
Download, unzip, double-click:

| Mac | Windows |
|---|---|
| [yravgCapture-Mac.zip](https://github.com/yravg/yravgCapture/raw/main/installers/yravgCapture-Mac.zip) | [yravgCapture-Windows.zip](https://github.com/yravg/yravgCapture/raw/main/installers/yravgCapture-Windows.zip) |

The files are not code-signed. Mac: if macOS blocks it, System Settings -> Privacy & Security -> **Open Anyway**. Windows: if SmartScreen appears, **More info** -> **Run anyway**.

Same thing from a terminal:
```bash
curl -fsSL https://raw.githubusercontent.com/yravg/yravgCapture/main/install.sh | bash
```
```powershell
irm https://raw.githubusercontent.com/yravg/yravgCapture/main/install.ps1 | iex
```

The installer clones to `~/yravgCapture` (`YRAVG_CAPTURE_DIR` changes it), installs the Claude skill and schedules `scripts/update.sh` / `update.ps1` every hour (launchd on Mac, Task Scheduler on Windows).

**First time only** (Chrome does not let a script do this): `chrome://extensions` -> Developer mode -> **Load unpacked** -> pick `~/yravgCapture/extension` (the path is on your clipboard). Remove any older yravgCapture card. Keep Developer mode on.

After that, updates need no clicks: when the updater pulls a new commit, the extension reloads itself within a minute. A bar already open in a tab stops responding after a reload; click the toolbar icon to get a fresh one.

Auto-update runs whatever is on `main`, so protect push access to this repo.

Stop auto-update:
- Mac: `launchctl bootout gui/$(id -u)/com.yravg.capture.update; rm ~/Library/LaunchAgents/com.yravg.capture.update.plist`
- Windows: `Unregister-ScheduledTask yravgCaptureUpdate -Confirm:$false`

Click the toolbar icon to start. On a Mac, Alt is the Option key. Change shortcuts from the mode menu (**Change shortcuts…**) or at `chrome://extensions/shortcuts`.

Does nothing until you click the icon (`activeTab`, no host permissions). Won't run on `chrome://` pages or the Web Store.

## Stays in sync with Orca
The element picker, overlay, extraction budgets, secret redaction and both text formats are **generated from [stablyai/orca](https://github.com/stablyai/orca)**, not copied by hand.

```bash
node scripts/sync-orca.mjs           # pull latest Orca main, rebuild extension/vendor/*
node scripts/sync-orca.mjs --check   # exit 1 when Orca has moved
node scripts/test.mjs                # parse + formatter checks
```

- `upstream/orca/` holds the verbatim upstream files, `upstream/ORCA_SYNC.json` the pinned commit and file hashes.
- A weekly GitHub Action (`.github/workflows/sync-orca.yml`) runs the sync and opens a PR when upstream changed. Installed copies pick it up on their own after merging.
- If Orca refactors a file we extract from, the sync fails loudly (`upstream moved: ...`) instead of shipping a broken build.
- Draw is local code: Orca's markup editor is React and cannot be generated. It stays small on purpose.

Needs Node 22.13+ for `node:module` `stripTypeScriptTypes` (CI uses 24).

## Skill
`skills/yravg-capture/SKILL.md` teaches Claude to read the pasted output and to run the sync. The install script copies it into `~/.claude/skills/`.

## Notes
- Page code runs in the MAIN world to read React fibers (component names, source file), the same way Orca's guest script does. A hostile page could forge its own capture result; the output is only your clipboard.
- Cross-origin iframes are not entered.

## Licenses
MIT for this repo. Annotate/Grab engine: (c) stablyai/orca, MIT. Robo Capture picker (`extension/robo.js`, fonts): CC BY 4.0, created by Jay from RoboLabs ([RoboNuggets](https://robonuggets.com)); see `NOTICE-robo-capture.txt`.

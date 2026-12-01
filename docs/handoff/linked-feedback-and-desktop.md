# Handoff: linked feedback items + desktop capture

Roadmap: [docs/roadmap/linked-feedback-and-desktop.md](../roadmap/linked-feedback-and-desktop.md)

| Step | State | Evidence |
|---|---|---|
| 1 Item model v2 + persistence | done | uncommitted; harness test 2026-12-01 |
| 2 Items panel | done | Show/Edit/Copy/Delete checked in harness |
| 3 Links (#N) | done | Refer… + chips; scripts/test.mjs |
| 4 Multi-element comment | done | + Element; scripts/test.mjs |
| 5 Local formatter + test | done | extension/feedback.js; `node scripts/test.mjs` ok |
| 6 Desktop app (Tauri) | done | cargo test 10 passed; live pick on test WinForms target (worker) |
| 7 Installer | done | desktop/src-tauri/target/release/bundle/nsis/yravgCapture_0.1.0_x64-setup.exe (unsigned; install run not tested) |

Open questions: see roadmap.
Known failures / limits: installer run, multi-monitor + mixed DPI, elevated apps, beating Kasi topmost not tested. Controls without UIA pick as parent window. Left click swallowed system-wide during a control pick.
Next: owner installs and tries the desktop app; commit extension + desktop together (nothing committed yet).

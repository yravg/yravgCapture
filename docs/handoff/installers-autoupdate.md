# Handoff: one-click installers + auto-update

## Continue prompt
> Repo github.com/yravg/yravgCapture, branch main. Read AGENTS.md and docs/handoff/installers-autoupdate.md. Next: confirm the owner's Chrome loads `~/yravgCapture/extension` (1.2.0) and that `~/Library/Logs/yravgCapture-update.log` shows status=0. `node scripts/test.mjs` must pass.

| Item | State | Evidence |
|---|---|---|
| Updaters + schedule (Mac, Windows) | done | CI run 47979009356: both jobs pass (install, then pull a new commit through launchd / the task command) |
| Extension self-reload | done | headless Chromium: new version live 60 s after update, enabled, one bar in a stale tab, 0 page errors |
| Double-click installers | built, not clicked | zips fetch `install.*` from `main`, so they work only after the merge; Gatekeeper / SmartScreen prompts not seen |
| Merge to `main` | done | owner approved 2026-12-08 |
| Load unpacked in owner's Chrome | owner step | old copy was 1.0.0 from `~/Downloads/yravgCapture-main` |

Limits: needs Developer mode on (Chrome disables unpacked extensions on reload without it; reproduced). A reload during an open note orphans that bar. Hourly Windows trigger firing by itself was not waited for; its command was run directly. Real Chrome (not Chromium for Testing) self-reload not observed.

#!/usr/bin/env bash
# Pull the latest yravgCapture and refresh the Claude skill. Run hourly by launchd (see install.sh).
set -euo pipefail
export GIT_TERMINAL_PROMPT=0
DIR="$(cd "$(dirname "$0")/.." && pwd)"

# A failed pull (offline, local edits) must not stop the rest: report it and exit 1 at the end.
status=0
git -C "$DIR" pull --ff-only --quiet || status=1

mkdir -p "$HOME/.claude/skills"
rm -rf "$HOME/.claude/skills/yravg-capture"
cp -R "$DIR/skills/yravg-capture" "$HOME/.claude/skills/yravg-capture"

# The extension reloads itself when this id changes.
git -C "$DIR" rev-parse HEAD > "$DIR/extension/build.txt"
echo "$(date '+%F %T') $(cat "$DIR/extension/build.txt") status=$status"
exit $status

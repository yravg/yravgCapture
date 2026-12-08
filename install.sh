#!/usr/bin/env bash
# yravgCapture installer for macOS (and Linux), with hourly auto-update on macOS.
# Double-click installers/yravgCapture-Mac.zip, or run:
#   curl -fsSL https://raw.githubusercontent.com/yravg/yravgCapture/main/install.sh | bash
# Stop auto-update: launchctl bootout gui/$(id -u)/com.yravg.capture.update; rm ~/Library/LaunchAgents/com.yravg.capture.update.plist
set -euo pipefail

REPO="${YRAVG_CAPTURE_REPO:-https://github.com/yravg/yravgCapture.git}"
DIR="${YRAVG_CAPTURE_DIR:-$HOME/yravgCapture}"
LABEL="com.yravg.capture.update"

git --version >/dev/null 2>&1 || { echo "git is required (macOS: run 'xcode-select --install', then run this again)." >&2; exit 1; }

if [ ! -d "$DIR/.git" ]; then
  echo "Cloning into $DIR"
  git clone "$REPO" "$DIR"
fi

bash "$DIR/scripts/update.sh"

if [ "$(uname)" = "Darwin" ]; then
  PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
  mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$DIR/scripts/update.sh</string></array>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>3600</integer>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/yravgCapture-update.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/yravgCapture-update.log</string>
</dict></plist>
EOF
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
  echo "Auto-update on: every hour. Log: ~/Library/Logs/yravgCapture-update.log"
fi

EXT="$DIR/extension"
if command -v pbcopy >/dev/null; then printf '%s' "$EXT" | pbcopy; echo "Extension path copied to clipboard."; fi

cat <<EOF

Chrome extension folder: $EXT
FIRST INSTALL ONLY (Chrome does not allow a script to do this):
  1. chrome://extensions -> turn on Developer mode
  2. Load unpacked -> press Cmd+Shift+G, paste, Enter, Select
  3. Remove any older yravgCapture card
After that it updates and reloads itself.
EOF

if [ "$(uname)" = "Darwin" ]; then
  [ -n "${CI:-}" ] || open -a "Google Chrome" "chrome://extensions" 2>/dev/null || true
fi

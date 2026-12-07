#!/usr/bin/env bash
# yravgCapture installer / updater for macOS (and Linux).
# Run:  curl -fsSL https://raw.githubusercontent.com/yravg/yravgCapture/main/install.sh | bash
# Run again any time to update.
set -euo pipefail

REPO="https://github.com/yravg/yravgCapture.git"
DIR="${YRAVG_CAPTURE_DIR:-$HOME/yravgCapture}"

command -v git >/dev/null || { echo "git is required (macOS: run 'xcode-select --install')." >&2; exit 1; }

if [ -d "$DIR/.git" ]; then
  echo "Updating $DIR"
  git -C "$DIR" pull --ff-only
else
  echo "Cloning into $DIR"
  git clone "$REPO" "$DIR"
fi

# Claude skill
mkdir -p "$HOME/.claude/skills"
rm -rf "$HOME/.claude/skills/yravg-capture"
cp -R "$DIR/skills/yravg-capture" "$HOME/.claude/skills/yravg-capture"
echo "Skill installed to ~/.claude/skills/yravg-capture"

EXT="$DIR/extension"
if command -v pbcopy >/dev/null; then printf '%s' "$EXT" | pbcopy; echo "Extension path copied to clipboard."; fi

cat <<EOF

Chrome extension folder: $EXT
First install: chrome://extensions -> Developer mode -> Load unpacked -> pick that folder.
Update: click the reload arrow on the yravgCapture card in chrome://extensions.
(Chrome does not allow scripts to load an unpacked extension for you.)
The desktop app (desktop/) is Windows only.
EOF

if [ "$(uname)" = "Darwin" ]; then
  open -a "Google Chrome" "chrome://extensions" 2>/dev/null || true
fi

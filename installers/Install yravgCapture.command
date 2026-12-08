#!/bin/bash
# Double-click to install yravgCapture and turn on auto-update.
f="$(mktemp)"
if curl -fsSL https://raw.githubusercontent.com/yravg/yravgCapture/main/install.sh -o "$f"; then bash "$f"; else echo "Download failed. Check your internet connection."; fi
rm -f "$f"
echo; read -r -p "Press Enter to close."

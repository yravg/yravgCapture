@echo off
rem Double-click to install yravgCapture and turn on auto-update.
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/yravg/yravgCapture/main/install.ps1 | iex"
echo.
pause

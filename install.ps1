# yravgCapture installer for Windows, with hourly auto-update.
# Double-click installers/yravgCapture-Windows.zip, or run:
#   irm https://raw.githubusercontent.com/yravg/yravgCapture/main/install.ps1 | iex
# Stop auto-update: Unregister-ScheduledTask yravgCaptureUpdate -Confirm:$false
$ErrorActionPreference = 'Stop'

$Repo = if ($env:YRAVG_CAPTURE_REPO) { $env:YRAVG_CAPTURE_REPO } else { 'https://github.com/yravg/yravgCapture.git' }
$Dir = if ($env:YRAVG_CAPTURE_DIR) { $env:YRAVG_CAPTURE_DIR } else { Join-Path $HOME 'yravgCapture' }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { throw 'git is required: https://git-scm.com/download/win' }
  Write-Host 'Installing Git...'
  winget install --id Git.Git -e --silent --accept-source-agreements --accept-package-agreements
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'Git installed. Close this window and run the installer again.' }
}

if (-not (Test-Path (Join-Path $Dir '.git'))) {
  Write-Host "Cloning into $Dir"
  git clone $Repo $Dir
  if ($LASTEXITCODE -ne 0) { throw 'git clone failed' }
}

$Update = Join-Path $Dir 'scripts\update.ps1'
powershell -NoProfile -ExecutionPolicy Bypass -File $Update
if ($LASTEXITCODE -ne 0) { Write-Warning 'Update failed (offline or local edits); installing what is there.' }

# Hourly task for the current user, no admin needed. conhost --headless = no window flash.
$Action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell -NoProfile -ExecutionPolicy Bypass -File `"$Update`""
$Trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1)
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'yravgCaptureUpdate' -Action $Action -Trigger $Trigger -Settings $Settings -Force | Out-Null
Write-Host 'Auto-update on: every hour (task yravgCaptureUpdate).'

$Ext = Join-Path $Dir 'extension'
Set-Clipboard -Value $Ext
Write-Host ''
Write-Host "Chrome extension folder: $Ext (path copied to clipboard)"
Write-Host 'FIRST INSTALL ONLY (Chrome does not allow a script to do this):'
Write-Host '  1. chrome://extensions -> turn on Developer mode'
Write-Host '  2. Load unpacked -> paste the path into the folder box, Select Folder'
Write-Host '  3. Remove any older yravgCapture card'
Write-Host 'After that it updates and reloads itself.'
Write-Host "Desktop app: see $Dir\desktop\README.md"

try { Start-Process chrome 'chrome://extensions' } catch { }

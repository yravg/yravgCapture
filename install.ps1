# yravgCapture installer / updater for Windows.
# Run:  irm https://raw.githubusercontent.com/yravg/yravgCapture/main/install.ps1 | iex
# Run again any time to update.
$ErrorActionPreference = 'Stop'

$Repo = 'https://github.com/yravg/yravgCapture.git'
$Dir = if ($env:YRAVG_CAPTURE_DIR) { $env:YRAVG_CAPTURE_DIR } else { Join-Path $HOME 'yravgCapture' }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw 'git is required: winget install Git.Git'
}

if (Test-Path (Join-Path $Dir '.git')) {
  Write-Host "Updating $Dir"
  git -C $Dir pull --ff-only
} else {
  Write-Host "Cloning into $Dir"
  git clone $Repo $Dir
}
if ($LASTEXITCODE -ne 0) { throw 'git failed' }

# Claude skill
$Skills = Join-Path $HOME '.claude\skills'
New-Item -ItemType Directory -Force $Skills | Out-Null
$SkillDst = Join-Path $Skills 'yravg-capture'
if (Test-Path $SkillDst) { Remove-Item -Recurse -Force $SkillDst }
Copy-Item -Recurse (Join-Path $Dir 'skills\yravg-capture') $SkillDst
Write-Host "Skill installed to $SkillDst"

$Ext = Join-Path $Dir 'extension'
Set-Clipboard -Value $Ext
Write-Host ''
Write-Host "Chrome extension folder: $Ext (path copied to clipboard)"
Write-Host 'First install: chrome://extensions -> Developer mode -> Load unpacked -> pick that folder.'
Write-Host 'Update: click the reload arrow on the yravgCapture card in chrome://extensions.'
Write-Host '(Chrome does not allow scripts to load an unpacked extension for you.)'
Write-Host "Desktop app: see $Dir\desktop\README.md (build with cargo tauri build)."

try { Start-Process chrome 'chrome://extensions' } catch { }

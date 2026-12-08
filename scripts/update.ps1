# Pull the latest yravgCapture and refresh the Claude skill. Run hourly by Task Scheduler (see install.ps1).
$env:GIT_TERMINAL_PROMPT = '0'
$Dir = Split-Path -Parent $PSScriptRoot

# A failed pull (offline, local edits) must not stop the rest: report it and exit 1 at the end.
git -C $Dir pull --ff-only --quiet
$status = $LASTEXITCODE

$Skills = Join-Path $HOME '.claude\skills'
New-Item -ItemType Directory -Force $Skills | Out-Null
$SkillDst = Join-Path $Skills 'yravg-capture'
if (Test-Path $SkillDst) { Remove-Item -Recurse -Force $SkillDst }
Copy-Item -Recurse (Join-Path $Dir 'skills\yravg-capture') $SkillDst

# The extension reloads itself when this id changes.
$Build = git -C $Dir rev-parse HEAD
Set-Content -Path (Join-Path $Dir 'extension\build.txt') -Value $Build -Encoding ascii
$line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Build status=$status"
Add-Content -Path (Join-Path $Dir '.git\yravg-update.log') -Value $line
Write-Host $line
exit $status

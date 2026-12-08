# Select a retained kit and print its local package path for DSH Desktop Plugin Manager.
# No CLI invocation and no automatic uninstall: the user explicitly chooses remove/install in the app.
param([string]$Version)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'DSH-Template-Center\versions'
if (-not (Test-Path -LiteralPath $root)) { throw 'No retained kits found.' }
$versions = @(Get-ChildItem -LiteralPath $root -Directory | Where-Object { $_.Name -match '^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$' } | Sort-Object Name -Descending)
if ($versions.Count -eq 0) { throw 'No retained kits found.' }
Write-Host 'Retained template-center versions:'
$versions | ForEach-Object { Write-Host ('  ' + $_.Name) }
if (-not $Version) { $Version = Read-Host 'Version to restore' }
if ($Version -notmatch '^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$') { throw 'Invalid version.' }
$dir = Join-Path $root $Version
if (-not (Test-Path -LiteralPath $dir -PathType Container)) { throw 'Retained version not found.' }
$current = Get-Content -Raw (Join-Path (Join-Path $PSScriptRoot '..') 'offline-manifest.json') | ConvertFrom-Json
$previous = Get-Content -Raw (Join-Path $dir 'offline-manifest.json') | ConvertFrom-Json
if ($previous.dsh -cne $current.dsh) { throw 'Retained kit has a different host compatibility declaration. Review it separately; do not bypass host compatibility.' }
$node = Join-Path $dir 'runtime\node\node.exe'
if (-not (Test-Path -LiteralPath $node -PathType Leaf)) { throw 'Retained private Node is missing.' }
& $node (Join-Path $dir 'tools\verify-kit.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Retained kit verification failed.' }
$pkg = Join-Path $dir 'plugin.tgz'
Write-Host ''
Write-Host "Verified package to restore: $pkg"
Write-Host 'In DSH Desktop Plugin Management, remove the currently installed dsh-template-center, then add this local package path.'
Write-Host 'Alternatively, ask plugin_manager to remove_bundle then install_bundle with this exact absolute path. Review and approve each operation.'

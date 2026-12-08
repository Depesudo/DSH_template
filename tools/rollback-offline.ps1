# Choose an already retained, trusted self-contained version; same guarded installer.
param([string]$Profile, [string]$Version, [string]$DshCliPath)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'DSH-Template-Center\versions'
if (-not (Test-Path -LiteralPath $root)) { throw 'No retained kits found' }
Get-ChildItem -LiteralPath $root -Directory | Where-Object { $_.Name -match '^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$' } | Select-Object -ExpandProperty Name
if (-not $Version) { $Version = Read-Host 'Retained version to install' }
if ($Version -notmatch '^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$') { throw 'Invalid retained version' }
$script = Join-Path (Join-Path $root $Version) 'tools\install-offline.ps1'
if (-not (Test-Path -LiteralPath $script)) { throw 'Retained installer missing' }
& $script -Profile $Profile -DshCliPath $DshCliPath

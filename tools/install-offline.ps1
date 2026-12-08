# Prepare the verified self-contained kit for DSH Desktop's native Plugin Manager.
# This script does not search for or invoke dsh.cmd. Desktop owns plugin installation.
param([string]$InstallRoot, [switch]$VerifyOnly, [switch]$ConfirmTrustAndBackup, [string]$DesktopExePath)
$ErrorActionPreference = 'Stop'
$kit = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$node = Join-Path $kit 'runtime\node\node.exe'
if (-not (Test-Path -LiteralPath $node -PathType Leaf)) { throw 'Private Node missing; use the complete Windows x64 kit.' }
& $node (Join-Path $kit 'tools\verify-kit.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Offline kit preflight failed. Do not prepare or install.' }
$manifest = Get-Content -Raw (Join-Path $kit 'offline-manifest.json') | ConvertFrom-Json
if ($manifest.kind -ne 'self-contained' -or $manifest.dsh -ne '0.2.3-alpha.3' -or $manifest.desktop.product -ne 'DSH Desktop' -or $manifest.desktop.version -ne '0.15.0') {
  throw 'This package targets DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3. Use a matching complete kit.'
}
if ($VerifyOnly) { Write-Host 'Self-contained DSH Desktop kit preflight passed.'; return }
if (-not $ConfirmTrustAndBackup) {
  $answer = Read-Host 'Confirm this kit came from the trusted project release and DSH profile/templates are backed up. Prepare for offline install? (y/N)'
  if ($answer -ne 'y') { Write-Host 'Cancelled; no files changed.'; return }
}
if (-not $InstallRoot) { $InstallRoot = Join-Path $env:LOCALAPPDATA 'DSH-Template-Center\versions' }
$InstallRoot = [IO.Path]::GetFullPath($InstallRoot)
$dest = Join-Path $InstallRoot $manifest.version
New-Item -ItemType Directory -Force -Path $InstallRoot | Out-Null
if (-not (Test-Path -LiteralPath $dest)) {
  $stage = Join-Path $InstallRoot ('.stage-' + [guid]::NewGuid().ToString('N'))
  try {
    Copy-Item -LiteralPath $kit -Destination $stage -Recurse
    $stagedNode = Join-Path $stage 'runtime\node\node.exe'
    & $stagedNode (Join-Path $stage 'tools\verify-kit.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Persistent staged kit failed verification.' }
    for ($attempt = 0; ; $attempt++) {
      if (Test-Path -LiteralPath $dest) { throw 'Destination already exists; refusing to overwrite.' }
      try { Move-Item -LiteralPath $stage -Destination $dest -ErrorAction Stop; break }
      catch {
        if ($attempt -ge 5 -or (Test-Path -LiteralPath $dest)) { throw }
        Start-Sleep -Milliseconds ([Math]::Min(250 * [Math]::Pow(2,$attempt),2000))
      }
    }
  } finally { if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force } }
} else {
  if ((Get-FileHash (Join-Path $dest 'offline-manifest.json')).Hash -ne (Get-FileHash (Join-Path $kit 'offline-manifest.json')).Hash) {
    throw 'Existing version differs; refusing to overwrite. Use a new version directory.'
  }
}
$privateNode = Join-Path $dest 'runtime\node\node.exe'
& $privateNode (Join-Path $dest 'tools\verify-kit.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Persistent kit verification failed.' }
$packagePath = Join-Path $dest 'plugin.tgz'
if (-not (Test-Path -LiteralPath $packagePath -PathType Leaf)) { throw 'Persistent plugin.tgz is missing.' }

if (-not $DesktopExePath) {
  $running = Get-Process -Name 'DSH Desktop' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($running) { try { $DesktopExePath = $running.Path } catch {} }
}
if (-not $DesktopExePath -and $env:ProgramFiles) {
  $candidate = Join-Path $env:ProgramFiles 'DSH Desktop\DSH Desktop.exe'
  if (Test-Path -LiteralPath $candidate -PathType Leaf) { $DesktopExePath = $candidate }
}
if ($DesktopExePath -and (Test-Path -LiteralPath $DesktopExePath -PathType Leaf)) {
  $desktopVersion = (Get-Item -LiteralPath $DesktopExePath).VersionInfo.ProductVersion
  Write-Host "Detected DSH Desktop: $desktopVersion ($DesktopExePath)"
  if ($desktopVersion -notmatch '^0\.15\.0(?:\.0)?$') {
    Write-Warning 'This kit is built for DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3. The native Plugin Manager will enforce compatibility.'
  }
} else {
  Write-Warning 'DSH Desktop executable was not auto-detected. The kit is prepared, but install it only into DSH Desktop 0.15.0.'
}

Write-Host ''
Write-Host 'OFFLINE KIT PREPARED. No DSH CLI was invoked and no profile was modified.'
Write-Host "Plugin package (local absolute path): $packagePath"
Write-Host ''
Write-Host 'Recommended zero-registry-probe method: in DSH Desktop, ask the agent to call its built-in plugin_manager tool:'
Write-Host '  action = install_bundle'
Write-Host ('  target = "' + $packagePath + '"')
Write-Host '  enabled = true'
Write-Host 'Approve the plugin-management operation if DSH asks. Do not approve unknown dependency scripts without reviewing them.'
Write-Host ''
Write-Host 'UI alternative: Settings > Plugin Management > Add Plugin; enter the same local absolute path.'
Write-Host 'The Plugin Manager installs into the currently selected Desktop profile. It may report restart-required; follow the Desktop restart prompt.'
Write-Host ''
Write-Host "Persistent kit: $dest"
Write-Host "Management tool: $(Join-Path $dest 'tools\start-admin.cmd')"
Write-Host 'After successful plugin installation and a template_health check, the original transfer ZIP/extracted folder may be removed. Keep the persistent version directory.'

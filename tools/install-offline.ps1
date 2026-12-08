# Install from a verified full Windows kit; no global PATH/config changes.
param([string]$Profile, [switch]$VerifyOnly, [string]$InstallRoot, [switch]$ConfirmBackupAndOffline, [string]$DshCliPath)
$ErrorActionPreference = 'Stop'
$kit = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$node = Join-Path $kit 'runtime\node\node.exe'
if (-not (Test-Path -LiteralPath $node -PathType Leaf)) { throw 'Private Node missing; use the full Windows x64 kit.' }
& $node (Join-Path $kit 'tools\verify-kit.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Offline kit preflight failed. Do not install.' }
$manifest = Get-Content -Raw (Join-Path $kit 'offline-manifest.json') | ConvertFrom-Json
if ($manifest.kind -ne 'self-contained' -or $manifest.version -notmatch '^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$') { throw 'Expected full Windows kit.' }
if ($VerifyOnly) { Write-Host 'Self-contained kit preflight passed.'; return }
if (-not $Profile) { $Profile = Read-Host 'DSH profile [desktop]'; if (-not $Profile) { $Profile = 'desktop' } }
if ($Profile -notmatch '^[A-Za-z0-9_-]+$') { throw 'Invalid profile name' }
# Resolve the installed host before adding our private Node/pnpm to child PATH.
. (Join-Path $PSScriptRoot 'dsh-discovery.ps1')
try { $dsh = Resolve-DshCli -Profile $Profile -DshCliPath $DshCliPath }
catch {
  if ($Profile -ne 'desktop' -or $DshCliPath -or $ConfirmBackupAndOffline) { throw }
  Write-Host $_.Exception.Message
  $manual = Read-Host 'Desktop installation folder or full dsh.cmd path (Enter to cancel)'
  if (-not $manual) { throw 'Desktop launcher selection cancelled; nothing installed.' }
  $dsh = Resolve-DshCli -Profile $Profile -DshCliPath $manual
}
Write-Host "Selected DSH launcher: $dsh"
Write-Host "Selected profile: $Profile"
if ($Profile -eq 'desktop') {
  Assert-DesktopStopped -Launcher $dsh
  Write-Host 'Desktop must be fully quit from the tray before installing. The installer never kills processes.'
}
if (-not $InstallRoot) { $InstallRoot = Join-Path $env:LOCALAPPDATA 'DSH-Template-Center\versions' }
$InstallRoot = [IO.Path]::GetFullPath($InstallRoot)
$dest = Join-Path $InstallRoot $manifest.version
if (-not $ConfirmBackupAndOffline) {
  $answer = Read-Host 'Confirm external network is disconnected, source is trusted, and profile/templates are backed up; install or select version? (y/N)'
  if ($answer -ne 'y') { return }
}
New-Item -ItemType Directory -Force -Path $InstallRoot | Out-Null
# Preserve prior versions. Never overwrite a different kit with the same version.
if (-not (Test-Path -LiteralPath $dest)) {
  $stage = Join-Path $InstallRoot ('.stage-' + [guid]::NewGuid().ToString('N'))
  try {
    Copy-Item -LiteralPath $kit -Destination $stage -Recurse
    $stagedNode = Join-Path $stage 'runtime\node\node.exe'
    & $stagedNode (Join-Path $stage 'tools\verify-kit.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Copied kit failed verification' }
    # Windows security scanners may transiently lock a verified directory.
    # Recheck destination before each retry; never overwrite retained kits.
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
  if ((Get-FileHash (Join-Path $dest 'offline-manifest.json')).Hash -ne (Get-FileHash (Join-Path $kit 'offline-manifest.json')).Hash) { throw 'Existing version differs; do not overwrite. Build a new version.' }
}
$privateNode = Join-Path $dest 'runtime\node'
& (Join-Path $privateNode 'node.exe') (Join-Path $dest 'tools\verify-kit.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Persistent kit verification failed' }
$settings = @{Path="$privateNode;$env:Path"; npm_config_offline='true'; npm_config_registry='http://127.0.0.1:9/'; npm_config_fetch_retries='0'; npm_config_audit='false'; npm_config_fund='false'; COREPACK_ENABLE_NETWORK='0'}
$previous = @{}
try {
  foreach ($key in $settings.Keys) { $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process'); [Environment]::SetEnvironmentVariable($key, $settings[$key], 'Process') }
  if ($Profile -eq 'desktop') { Assert-DesktopStopped -Launcher $dsh }
  $version = (& $dsh --version | Out-String)
  $versionExit = $LASTEXITCODE
  if ($versionExit -ne 0 -or $version -notmatch '(?<![\w.])0\.2\.2-rc\.3(?![\w.-])') { throw "Expected DSH 0.2.2-rc.3; launcher returned exit=$versionExit, version=$($version.Trim()). Do not bypass compatibility." }
  & $dsh plugin --profile $Profile add (Join-Path $dest 'plugin.tgz')
  if ($LASTEXITCODE -ne 0) { throw 'DSH installation failed. Keep backup and retained kit; do not enable network. For existing versions, follow DSH UI update/uninstall guidance and retry.' }
} finally { foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process') } }
Write-Host "DSH installer returned success. Enable plugin and configure templateDir/outputDir (Python automatic). Run template_health."
Write-Host "Persistent management entry: $dest\tools\start-admin.cmd"
Write-Host 'Keep the persistent versions directory. Original transfer ZIP/directory may now be removed after successful DSH verification.'

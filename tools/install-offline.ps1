# Verify and retain the kit. Native Plugin Manager is the safe default for both desktop products.
# Optional CLI mode uses only the explicitly selected trusted launcher.
param([string]$InstallRoot, [switch]$VerifyOnly, [switch]$ConfirmTrustAndBackup, [ValidateSet('Native','HarnessCli')][string]$Mode, [string]$Profile, [string]$DshCliPath)
$ErrorActionPreference = 'Stop'
$kit = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$node = Join-Path $kit 'runtime\node\node.exe'
if (-not (Test-Path -LiteralPath $node -PathType Leaf)) { throw 'Private Node missing; use the complete Windows x64 kit.' }
& $node (Join-Path $kit 'tools\verify-kit.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Offline kit preflight failed. Do not prepare or install.' }
$manifest = Get-Content -Raw (Join-Path $kit 'offline-manifest.json') | ConvertFrom-Json
if ($manifest.kind -ne 'self-contained') { throw 'Use the complete Windows x64 kit.' }
if ($VerifyOnly) { Write-Host 'Self-contained kit preflight passed.'; return }
. (Join-Path $PSScriptRoot 'host-selection.ps1')
foreach ($found in @(Get-DataElementDesktop)) { Write-Host ("DataElement Desktop: "+$found.Version+" | "+$found.Path+" | supported="+$found.Supported) }
foreach ($found in @(Get-HarnessLaunchers)) { Write-Host ("DeepSeek Harness launcher: "+$found) }
Write-Host ('Supported Harness versions: '+($manifest.harnessVersions -join ', '))
if (-not $Mode) {
  if ($DshCliPath -or $Profile) { $Mode='HarnessCli' }
  elseif ($ConfirmTrustAndBackup) { $Mode='Native' }
  else {
    Write-Host '1. Prepare local package for native Plugins page (both desktop products; recommended)'
    Write-Host '2. Install with selected DeepSeek Harness CLI (NOT DataElement Desktop)'
    $choice=Read-Host 'Choose 1 or 2 [1]'
    if (-not $choice -or $choice -eq '1') { $Mode='Native' }
    elseif ($choice -eq '2') { $Mode='HarnessCli' }
    else { throw 'Invalid installation mode; no files changed.' }
  }
}
if ($Mode -eq 'Native' -and ($DshCliPath -or $Profile)) { throw 'Native mode does not accept a CLI path or profile.' }
$launcher = $null
if ($Mode -eq 'HarnessCli') {
  if (-not $Profile) {
    if ($ConfirmTrustAndBackup) { $Profile='desktop' }
    else { $Profile=Read-Host 'Harness profile [desktop]'; if (-not $Profile) { $Profile='desktop' } }
  }
  if ($Profile -notmatch '^[A-Za-z0-9_-]+$') { throw 'Invalid profile.' }
  $launcher=Resolve-SelectedHarnessLauncher -DshCliPath $DshCliPath -Profile $Profile -NonInteractive:$ConfirmTrustAndBackup
  Write-Host "Selected launcher: $launcher"
  Write-Host "Selected Harness profile: $Profile"
  if ($Profile -eq 'desktop') { Assert-HarnessStopped -Launcher $launcher }
  $reported=(& $launcher --version | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { throw 'Selected launcher version check failed.' }
  Assert-CompatibleHarnessVersion -Version $reported -Allowed @($manifest.harnessVersions) -Profile $Profile
  Write-Host "Verified Harness version: $reported"
}
if (-not $ConfirmTrustAndBackup) {
  $answer = Read-Host 'Confirm trusted kit, intended host stopped, external network disconnected and profile/templates backed up. Continue? (y/N)'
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

# Initialize the same per-user directories used by the plugin's Config defaults.
$dataRoot = Join-Path $env:LOCALAPPDATA 'DSH-Template-Center'
$templateDir = Join-Path $dataRoot 'templates'
$outputDir = Join-Path $dataRoot 'output'
New-Item -ItemType Directory -Force -Path $templateDir,$outputDir | Out-Null
if (-not (Test-Path -LiteralPath $templateDir -PathType Container) -or -not (Test-Path -LiteralPath $outputDir -PathType Container)) {
  throw 'Could not initialize the default template and output directories.'
}
Write-Host "Template directory: $templateDir"
Write-Host "Output directory: $outputDir"

if ($Mode -eq 'HarnessCli') {
  $nodeDir = Join-Path $dest 'runtime\node'
  $settings=@{Path="$env:Path;$nodeDir";npm_config_offline='true';npm_config_registry='http://127.0.0.1:9/';npm_config_fetch_retries='0';npm_config_audit='false';npm_config_fund='false';COREPACK_ENABLE_NETWORK='0'}
  $previous=@{}
  try {
    foreach ($key in $settings.Keys) { $previous[$key]=[Environment]::GetEnvironmentVariable($key,'Process'); [Environment]::SetEnvironmentVariable($key,$settings[$key],'Process') }
    if ($Profile -eq 'desktop') { Assert-HarnessStopped -Launcher $launcher }
    $reportedAgain=(& $launcher --version | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or $reportedAgain -cne $reported) { throw 'Host version changed after selection; stop and retry.' }
    $repairJson=(& $privateNode (Join-Path $dest 'tools\repair-profile-source.mjs') --profile $Profile --host-version $reported --apply | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Profile source preflight failed; keep backup, do not modify unrelated dependencies.' }
    $repair=$repairJson | ConvertFrom-Json
    $action=$repair.action
    if ($repair.status -eq 'rebound') { Write-Host ('Rebound template source; backup: '+$repair.backup) }
    if ($action -eq 'install') { & $launcher plugin --profile $Profile install --offline --no-frozen-lockfile }
    elseif ($action -eq 'add') { & $launcher plugin --profile $Profile add $packagePath --offline }
    else { throw 'Invalid source repair result.' }
    if ($LASTEXITCODE -ne 0) { throw 'Host installation failed. Keep the backup and kit; inspect host logs. Do not enable external network or grant version exemptions.' }
  } finally {
    foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key,$previous[$key],'Process') }
  }
  Write-Host 'Selected Harness CLI returned success. Reopen the same host, enable the plugin and run template_health.'
} else {
  Write-Host 'OFFLINE KIT PREPARED ONLY. No DSH profile was modified.'
  Write-Host "Plugin package (local absolute path): $packagePath"
  Write-Host 'Open the intended Desktop application. In its Plugins page choose Add Plugin and paste the exact local package path.'
  Write-Host 'The Plugins page, not the read-only Settings plugin list, is the standard Harness installation entry.'
  Write-Host 'Alternatively use plugin_manager install_bundle with the same absolute target in a standard Agent session if available.'
  Write-Host 'Keep external network disconnected; native host UI/manager may probe registry or require existing profile dependency caches.'
  Write-Host 'If the profile still points to a deleted template-center TGZ, use tools/repair-offline.cmd with the exact profile directory and host version; see user guide. Native preparation never edits a profile.'
  Write-Host 'Do not approve unknown build scripts or grant version exemptions. Follow the native activation/restart result.'
}
Write-Host "Persistent kit: $dest"
Write-Host "Management tool: $(Join-Path $dest 'tools\start-admin.cmd')"
Write-Host 'After successful native plugin installation and template_health, remove the original transfer copy only. Keep the persistent version directory.'

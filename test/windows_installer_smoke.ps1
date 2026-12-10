# Tests the public CMD preparation entry without any DSH CLI, system Node or Python.
# Actual DSH Desktop Plugin Manager installation is a separate field acceptance.
param([Parameter(Mandatory=$true)][string]$Kit)
$ErrorActionPreference = 'Stop'
$Kit = [IO.Path]::GetFullPath($Kit)
$root = Join-Path ([IO.Path]::GetTempPath()) ('dsh-template-smoke-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$originalPath = $env:Path
$originalLocalAppData = $env:LOCALAPPDATA
$originalDshHome = $env:DSH_HOME
$policyBefore = (Get-ExecutionPolicy -List | ConvertTo-Json -Compress)
try {
  $transferred = Join-Path $root 'transfer kit'
  Copy-Item -LiteralPath $Kit -Destination $transferred -Recurse
  $env:LOCALAPPDATA = Join-Path $root 'local app data'
  $env:DSH_HOME = Join-Path $root 'isolated dsh home'
  $env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
  if (Get-Command dsh,node,python,pnpm,npm -ErrorAction SilentlyContinue) { throw 'Smoke PATH unexpectedly contains system DSH/development tools.' }
  Push-Location $transferred
  try {
    & cmd.exe /d /c 'set "PSExecutionPolicyPreference=Restricted" && call tools\install-offline.cmd -ConfirmTrustAndBackup < nul'
    if ($LASTEXITCODE -ne 0) { throw 'Public CMD kit preparation failed.' }
  } finally { Pop-Location }
  $manifest = Get-Content -Raw (Join-Path $transferred 'offline-manifest.json') | ConvertFrom-Json
  $env:DSH_TEST_ROLLBACK_VERSION = $manifest.version
  Push-Location $transferred
  try {
    $rollbackOutput = & cmd.exe /d /c 'set "PSExecutionPolicyPreference=Restricted" && call tools\rollback-offline.cmd -Version %DSH_TEST_ROLLBACK_VERSION% < nul' 2>&1 | Out-String
  } finally {
    Pop-Location
    Remove-Item Env:\DSH_TEST_ROLLBACK_VERSION -ErrorAction SilentlyContinue
  }
  if ($LASTEXITCODE -ne 0 -or $rollbackOutput -notmatch [regex]::Escape('Verified package to restore:')) { throw "Public CMD rollback failed under restrictive PowerShell process policy: $rollbackOutput" }
  $policyAfter = (Get-ExecutionPolicy -List | ConvertTo-Json -Compress)
  if ($policyBefore -cne $policyAfter) { throw 'Installer changed a persistent PowerShell execution policy.' }
  $versionDir = Join-Path (Join-Path (Join-Path $env:LOCALAPPDATA 'DSH-Template-Center') 'versions') $manifest.version
  $packagePath = Join-Path $versionDir 'plugin.tgz'
  if (-not (Test-Path -LiteralPath $packagePath -PathType Leaf)) { throw 'Persistent plugin package missing.' }
  $defaultRoot = Join-Path $env:LOCALAPPDATA 'DSH-Template-Center'
  if (-not (Test-Path -LiteralPath (Join-Path $defaultRoot 'templates') -PathType Container)) { throw 'Default template directory was not initialized.' }
  if (-not (Test-Path -LiteralPath (Join-Path $defaultRoot 'output') -PathType Container)) { throw 'Default output directory was not initialized.' }
  $output = & (Join-Path $versionDir 'tools\install-offline.ps1') -VerifyOnly 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) { throw 'Persistent kit VerifyOnly failed.' }
  $node = Join-Path $versionDir 'runtime\node\node.exe'
  $templates = Join-Path $root 'templates'; New-Item -ItemType Directory -Path $templates | Out-Null
  & $node (Join-Path $versionDir 'tools\doctor.mjs') $templates (Join-Path $root 'output')
  if ($LASTEXITCODE -ne 0) { throw 'Persistent doctor failed after transfer copy removed.' }
  Remove-Item -LiteralPath $transferred -Recurse -Force
  & $node (Join-Path $versionDir 'tools\verify-kit.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'Persistent kit failed after transfer directory was removed.' }
  if (($output + $packagePath) -match 'dsh\.cmd|Get-Command dsh') { throw 'Installer must not require a dsh CLI.' }
  Write-Host 'Public CMD kit preparation, persistent private runtime, no system DSH/Node/Python, and transfer removal passed.'
  Write-Host "Local tarball prepared for native Plugin Manager: $packagePath"
  # Both products may be installed. Native preparation must never execute a CLI.
  $bin=Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness\resources\runtime\cli\bin'
  New-Item -ItemType Directory -Force -Path $bin | Out-Null
  $launcher=Join-Path $bin 'dsh.cmd'
  $env:DSH_COMPAT_TEST_LOG=Join-Path $root 'cli-calls.txt'
  $mock=@'
@echo off
if "%~1"=="--version" (echo __VERSION__& exit /b 0)
if not "%~1"=="plugin" exit /b 21
if not "%~2"=="--profile" exit /b 22
if not "%~3"=="desktop" exit /b 23
if not "%~4"=="add" exit /b 24
if not exist "%~5" exit /b 25
if not "%~6"=="--offline" exit /b 26
if not "%npm_config_offline%"=="true" exit /b 27
>"%DSH_COMPAT_TEST_LOG%" echo %~5
exit /b 0
'@
  Set-Content -LiteralPath $launcher -Value ($mock.Replace('__VERSION__','0.2.2-rc.5')) -Encoding Ascii
  & (Join-Path $versionDir 'tools\install-offline.ps1') -Mode Native -ConfirmTrustAndBackup
  if (Test-Path -LiteralPath $env:DSH_COMPAT_TEST_LOG) { throw 'Native mode unexpectedly invoked CLI.' }
  . (Join-Path $versionDir 'tools\host-selection.ps1')
  $discovered=@(Get-HarnessLaunchers)
  if ($launcher -notin $discovered) { throw 'Expected bundled CLI was not discovered.' }
  foreach ($v in @('0.2.2-rc.3','0.2.2-rc.5')) {
    Set-Content -LiteralPath $launcher -Value ($mock.Replace('__VERSION__',$v)) -Encoding Ascii
    & (Join-Path $versionDir 'tools\install-offline.ps1') -Mode HarnessCli -Profile desktop -DshCliPath $launcher -ConfirmTrustAndBackup
    if (-not (Test-Path -LiteralPath $env:DSH_COMPAT_TEST_LOG) -or (Get-Content -Raw -LiteralPath $env:DSH_COMPAT_TEST_LOG).Trim() -ne $packagePath) { throw "CLI mock did not receive persistent package on $v" }
    Remove-Item -LiteralPath $env:DSH_COMPAT_TEST_LOG
  }
  # Existing profile references a deleted old TGZ; public CLI must reconcile
  # the same profile, not recreate or copy an old version.
  $profileDir=Join-Path $env:DSH_HOME 'profiles\desktop'
  New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
  $old=Join-Path $root 'missing old\plugin.tgz'
  $profileManifest=@{name='fixture';dependencies=@{'dsh-template-center'=('file:'+($old.Replace('\','/')))};custom='keep'}
  Set-Content -LiteralPath (Join-Path $profileDir 'package.json') -Value ($profileManifest | ConvertTo-Json -Depth 8) -Encoding UTF8
  Set-Content -LiteralPath (Join-Path $profileDir 'pnpm-lock.yaml') -Value 'old lock' -Encoding Ascii
  $beforeLock=(Get-FileHash -LiteralPath (Join-Path $profileDir 'pnpm-lock.yaml')).Hash
  $upgradeMock=@'
@echo off
if "%~1"=="--version" (echo 0.2.2-rc.5& exit /b 0)
if not "%~1"=="plugin" exit /b 31
if not "%~2"=="--profile" exit /b 32
if not "%~3"=="desktop" exit /b 33
if not "%~4"=="install" exit /b 34
if not "%~5"=="--offline" exit /b 35
if not "%~6"=="--no-frozen-lockfile" exit /b 36
if not "%npm_config_offline%"=="true" exit /b 37
>"%DSH_COMPAT_TEST_LOG%" echo upgraded
exit /b 0
'@
  Set-Content -LiteralPath $launcher -Value $upgradeMock -Encoding Ascii
  & (Join-Path $versionDir 'tools\install-offline.ps1') -Mode HarnessCli -Profile desktop -DshCliPath $launcher -ConfirmTrustAndBackup
  $newManifest=Get-Content -Raw -LiteralPath (Join-Path $profileDir 'package.json') | ConvertFrom-Json
  if ($newManifest.dependencies.'dsh-template-center' -ne ('file:'+($packagePath.Replace('\','/'))) -or $newManifest.custom -ne 'keep') { throw 'Target dependency rebind failed' }
  if ((Get-FileHash -LiteralPath (Join-Path $profileDir 'pnpm-lock.yaml')).Hash -ne $beforeLock -or (Test-Path -LiteralPath $old) -or (Get-Content -Raw -LiteralPath $env:DSH_COMPAT_TEST_LOG).Trim() -ne 'upgraded') { throw 'Independent upgrade verification failed' }
  if (-not (Get-ChildItem -LiteralPath $profileDir -Directory -Filter 'template-source-backup-*')) { throw 'Upgrade backup absent' }
  Remove-Item -LiteralPath $env:DSH_COMPAT_TEST_LOG
  Write-Host 'WINDOWS PUBLIC CLI UPGRADE: missing old source, current TGZ rebind and host offline install passed.'
  foreach ($v in @('0.2.2-rc.4','0.2.2-rc.50','0.2.3-alpha.3','0.3.0')) {
    Set-Content -LiteralPath $launcher -Value ($mock.Replace('__VERSION__',$v)) -Encoding Ascii
    $rejected=$false
    try { & (Join-Path $versionDir 'tools\install-offline.ps1') -Mode HarnessCli -Profile desktop -DshCliPath $launcher -InstallRoot (Join-Path $root 'must-not-create') -ConfirmTrustAndBackup } catch { if ($_.Exception.Message -notmatch 'Unsupported Harness version|official desktop CLI path') { throw }; $rejected=$true }
    if (-not $rejected -or (Test-Path -LiteralPath $env:DSH_COMPAT_TEST_LOG) -or (Test-Path -LiteralPath (Join-Path $root 'must-not-create'))) { throw "Incompatible desktop version not safely blocked: $v" }
  }
  $ordinary=Join-Path $root 'dsh.cmd'
  Set-Content -LiteralPath $ordinary -Value ($mock.Replace('__VERSION__','0.2.2-rc.5')) -Encoding Ascii
  $rejected=$false
  try { Resolve-SelectedHarnessLauncher -DshCliPath $ordinary -Profile desktop -NonInteractive | Out-Null } catch { $rejected=$true }
  if (-not $rejected) { throw 'Ordinary CLI accepted for desktop profile.' }
  Write-Host 'Native preparation does not invoke CLI; selected rc.3/rc.5 CLI, unknown version rejection and ordinary CLI rejection passed (mock).'
} finally {
  Remove-Item Env:\DSH_COMPAT_TEST_LOG -ErrorAction SilentlyContinue
  $env:Path = $originalPath
  $env:LOCALAPPDATA = $originalLocalAppData
  $env:DSH_HOME = $originalDshHome
  Remove-Item -LiteralPath $root -Recurse -Force
}

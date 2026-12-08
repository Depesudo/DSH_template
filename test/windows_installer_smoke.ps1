# Tests local installation orchestration against an explicit mock host, NOT actual DSH.
param([Parameter(Mandatory=$true)][string]$Kit)
$ErrorActionPreference = 'Stop'
$Kit = [IO.Path]::GetFullPath($Kit)
$root = Join-Path ([IO.Path]::GetTempPath()) ('dsh-template-smoke-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$originalPath = $env:Path
$originalLocalAppData = $env:LOCALAPPDATA
try {
  $mock = Join-Path $root 'mock'; New-Item -ItemType Directory -Path $mock | Out-Null
  $transferred = Join-Path $root 'transfer kit'; Copy-Item -LiteralPath $Kit -Destination $transferred -Recurse
  $versions = Join-Path $root 'retained versions'
  $env:DSH_TEMPLATE_TEST_LOG = Join-Path $root 'mock-install.log'
  $mockCommand = @'
@echo off
if "%~1"=="--version" (echo 0.2.2-rc.3& exit /b 0)
if not "%~1"=="plugin" exit /b 21
if not "%~2"=="--profile" exit /b 22
if not "%~3"=="testprofile" exit /b 23
if not "%~4"=="add" exit /b 24
if not exist "%~5" exit /b 25
if not "%npm_config_offline%"=="true" exit /b 26
node --version >nul || exit /b 27
call pnpm --version >nul || exit /b 28
call npm --version >nul || exit /b 29
>"%DSH_TEMPLATE_TEST_LOG%" echo %~5
exit /b 0
'@
  Set-Content -LiteralPath (Join-Path $mock 'dsh.cmd') -Value $mockCommand -Encoding Ascii
  $env:Path = "$mock;$env:SystemRoot\System32;$env:SystemRoot"
  if (Get-Command node,python,pnpm,npm -ErrorAction SilentlyContinue) { throw 'Smoke PATH unexpectedly contains system development tools' }
  & (Join-Path $transferred 'tools\install-offline.ps1') -Profile testprofile -InstallRoot $versions -ConfirmBackupAndOffline
  $version = (Get-Content -Raw (Join-Path $Kit 'offline-manifest.json') | ConvertFrom-Json).version
  $versionDir = Join-Path $versions $version
  if (-not (Test-Path -LiteralPath $env:DSH_TEMPLATE_TEST_LOG)) { throw 'Mock host was not called' }
  if ((Get-Content -Raw $env:DSH_TEMPLATE_TEST_LOG).Trim() -ne (Join-Path $versionDir 'plugin.tgz')) { throw 'Host did not receive persisted package' }
  Remove-Item -LiteralPath $transferred -Recurse -Force
  & (Join-Path $versionDir 'tools\install-offline.ps1') -VerifyOnly
  $node = Join-Path $versionDir 'runtime\node\node.exe'
  $templates = Join-Path $root 'templates'; New-Item -ItemType Directory -Path $templates | Out-Null
  & $node (Join-Path $versionDir 'tools\doctor.mjs') $templates (Join-Path $root 'output')
  if ($LASTEXITCODE -ne 0) { throw 'Persistent doctor failed after transfer copy removed' }
  Write-Host 'Mock DSH install, persisted kit relocation and local doctor passed without system tools.'
  # Regression: Desktop exists in its normal user install directory but DSH is absent from PATH.
  $env:LOCALAPPDATA = Join-Path $root 'desktop local app data'
  $desktopDir = Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness'
  $desktopBin = Join-Path $desktopDir 'resources\runtime\cli\bin'
  New-Item -ItemType Directory -Path $desktopBin -Force | Out-Null
  Set-Content -LiteralPath (Join-Path $desktopBin 'dsh.cmd') -Value ($mockCommand.Replace('testprofile','desktop')) -Encoding Ascii
  $env:Path = "$env:SystemRoot\System32;$env:SystemRoot;$env:SystemRoot\System32\WindowsPowerShell\v1.0"
  if (Get-Command dsh -ErrorAction SilentlyContinue) { throw 'Unexpected DSH command on PATH' }
  . (Join-Path $versionDir 'tools\dsh-discovery.ps1')
  $found = Resolve-DshCli -Profile desktop
  if ($found -ne (Join-Path $desktopBin 'dsh.cmd')) { throw 'Desktop no-PATH discovery failed' }
  if ((Resolve-DshCli -Profile desktop -DshCliPath $desktopDir) -ne $found) { throw 'Custom Desktop path resolution failed' }
  $rejected = $false
  try { Resolve-DshCli -Profile desktop -DshCliPath (Join-Path $mock 'dsh.cmd') | Out-Null } catch { $rejected = $true }
  if (-not $rejected) { throw 'Ordinary CLI incorrectly accepted for Desktop' }
  Remove-Item -LiteralPath $env:DSH_TEMPLATE_TEST_LOG
  # Exercise the actual public CMD launcher, including Windows PowerShell -File.
  Push-Location $versionDir
  try {
    & cmd.exe /d /c 'call tools\install-offline.cmd -Profile desktop -ConfirmBackupAndOffline < nul'
    if ($LASTEXITCODE -ne 0) { throw 'Desktop CMD launcher smoke failed' }
  } finally { Pop-Location }
  $desktopPackage = Join-Path (Join-Path $env:LOCALAPPDATA ('DSH-Template-Center\versions\'+$version)) 'plugin.tgz'
  if (-not (Test-Path -LiteralPath $env:DSH_TEMPLATE_TEST_LOG) -or (Get-Content -Raw $env:DSH_TEMPLATE_TEST_LOG).Trim() -ne $desktopPackage) { throw 'Desktop CLI did not receive persisted package' }
  Write-Host 'Desktop no-PATH discovery, explicit path, ordinary CLI rejection and public CMD installation passed (mock).'

} finally {
  $env:Path = $originalPath
  $env:LOCALAPPDATA = $originalLocalAppData
  Remove-Item Env:\DSH_TEMPLATE_TEST_LOG -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $root -Recurse -Force
}

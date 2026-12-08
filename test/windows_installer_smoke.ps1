# Tests local installation orchestration against an explicit mock host, NOT actual DSH.
param([Parameter(Mandatory=$true)][string]$Kit)
$ErrorActionPreference = 'Stop'
$Kit = [IO.Path]::GetFullPath($Kit)
$root = Join-Path ([IO.Path]::GetTempPath()) ('dsh-template-smoke-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$originalPath = $env:Path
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
} finally {
  $env:Path = $originalPath
  Remove-Item Env:\DSH_TEMPLATE_TEST_LOG -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $root -Recurse -Force
}

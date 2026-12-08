# Tests the public CMD preparation entry without any DSH CLI, system Node or Python.
# Actual DSH Desktop Plugin Manager installation is a separate field acceptance.
param([Parameter(Mandatory=$true)][string]$Kit)
$ErrorActionPreference = 'Stop'
$Kit = [IO.Path]::GetFullPath($Kit)
$root = Join-Path ([IO.Path]::GetTempPath()) ('dsh-template-smoke-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$originalPath = $env:Path
$originalLocalAppData = $env:LOCALAPPDATA
try {
  $transferred = Join-Path $root 'transfer kit'
  Copy-Item -LiteralPath $Kit -Destination $transferred -Recurse
  $env:LOCALAPPDATA = Join-Path $root 'local app data'
  $env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
  if (Get-Command dsh,node,python,pnpm,npm -ErrorAction SilentlyContinue) { throw 'Smoke PATH unexpectedly contains system DSH/development tools.' }
  Push-Location $transferred
  try {
    & cmd.exe /d /c 'call tools\install-offline.cmd -InstallRoot "%LOCALAPPDATA%\test-versions" -ConfirmTrustAndBackup < nul'
    if ($LASTEXITCODE -ne 0) { throw 'Public CMD kit preparation failed.' }
  } finally { Pop-Location }
  $manifest = Get-Content -Raw (Join-Path $transferred 'offline-manifest.json') | ConvertFrom-Json
  $versionDir = Join-Path (Join-Path $env:LOCALAPPDATA 'test-versions') $manifest.version
  $packagePath = Join-Path $versionDir 'plugin.tgz'
  if (-not (Test-Path -LiteralPath $packagePath -PathType Leaf)) { throw 'Persistent plugin package missing.' }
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
  Write-Host "Local tarball prepared for DSH Desktop Plugin Manager: $packagePath"
} finally {
  $env:Path = $originalPath
  $env:LOCALAPPDATA = $originalLocalAppData
  Remove-Item -LiteralPath $root -Recurse -Force
}

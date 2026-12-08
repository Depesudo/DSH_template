param([string]$Profile, [string]$PythonPath)
$ErrorActionPreference = 'Stop'
if (-not $Profile) { $Profile = Read-Host 'DSH profile' }
if ($Profile -notmatch '^[A-Za-z0-9_-]+$') { throw 'Invalid profile name' }
$manifest = Get-Content -Raw (Join-Path $PSScriptRoot '..\offline-manifest.json') | ConvertFrom-Json
if (-not $PythonPath -and $manifest.python.mode -ne 'bundled') { $PythonPath = Read-Host 'Absolute path to installed Python 3.10+ executable' }
$nodeArgs = @((Join-Path $PSScriptRoot 'verify-kit.mjs'))
if ($PythonPath) { $nodeArgs += @('--python', $PythonPath) }
& node @nodeArgs
if ($LASTEXITCODE -ne 0) { throw 'Offline kit preflight failed. Do not install.' }
$version = (& dsh --version | Out-String)
if ($LASTEXITCODE -ne 0 -or $version -notmatch '(?<![\w.])0\.2\.2-rc\.3(?![\w.-])') { throw 'Expected DSH 0.2.2-rc.3; verify installed version' }
$answer = Read-Host 'Confirm network is disconnected and profile is backed up; install? (y/N)'
if ($answer -ne 'y') { return }
# Limit the offline configuration to this command; do not persist global settings.
$settings = @{npm_config_offline='true'; npm_config_registry='http://127.0.0.1:9/'; npm_config_fetch_retries='0'; npm_config_audit='false'; npm_config_fund='false'}
$previous = @{}
try {
  foreach ($key in $settings.Keys) { $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process'); [Environment]::SetEnvironmentVariable($key, $settings[$key], 'Process') }
  & dsh plugin --profile $Profile add (Join-Path $PSScriptRoot '..\plugin.tgz')
  if ($LASTEXITCODE -ne 0) { throw 'Offline install failed; keep the previous package/profile backup. Do not enable external network.' }
} finally { foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process') } }
Write-Host 'Installer returned success. Enable plugin, configure directories and Python path, then call template_health.'

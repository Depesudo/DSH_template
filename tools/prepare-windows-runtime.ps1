# Connected Windows x64 build host only. Uses official versioned distribution URLs.
param([string]$Out = (Join-Path $PSScriptRoot '..\dist\windows-runtime'))
$ErrorActionPreference = 'Stop'
if ($env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { throw 'Build on Windows x64' }
if (Test-Path -LiteralPath $Out) { throw 'Runtime output already exists; use an empty new path' }
$Out = [IO.Path]::GetFullPath($Out)
New-Item -ItemType Directory -Path $Out | Out-Null
$nodeVersion = '24.9.0'
$pythonVersion = '3.12.10'
$nodeName = "node-v$nodeVersion-win-x64.zip"
$nodeBase = "https://nodejs.org/dist/v$nodeVersion"
$pythonName = "python-$pythonVersion-embed-amd64.zip"
$pythonBase = "https://www.python.org/ftp/python/$pythonVersion"
$ProgressPreference = 'SilentlyContinue'
Invoke-WebRequest -UseBasicParsing "$nodeBase/$nodeName" -OutFile (Join-Path $Out $nodeName)
Invoke-WebRequest -UseBasicParsing "$nodeBase/SHASUMS256.txt" -OutFile (Join-Path $Out 'SHASUMS256.txt')
$match = @(Get-Content (Join-Path $Out 'SHASUMS256.txt') | Where-Object { $_ -match "^[0-9a-f]{64}\s+\*?$([regex]::Escape($nodeName))$" })
if ($match.Count -ne 1) { throw 'Missing official Node checksum' }
$nodeSha = ($match[0] -split '\s+')[0].ToLowerInvariant()
if ((Get-FileHash (Join-Path $Out $nodeName) -Algorithm SHA256).Hash.ToLowerInvariant() -ne $nodeSha) { throw 'Node archive SHA256 mismatch' }
Invoke-WebRequest -UseBasicParsing "$pythonBase/$pythonName" -OutFile (Join-Path $Out $pythonName)
# Fixed published release-page checksum plus SHA256 from the official Sigstore bundle.
# Digest comparison is not full Sigstore signature verification; see ADR-0004.
if ((Get-FileHash (Join-Path $Out $pythonName) -Algorithm MD5).Hash.ToLowerInvariant() -ne 'fe8ef205f2e9c3ba44d0cf9954e1abd3') { throw 'Python release checksum mismatch' }
Invoke-WebRequest -UseBasicParsing "$pythonBase/$pythonName.sigstore" -OutFile (Join-Path $Out 'python.sigstore.json')
$bundle = Get-Content -Raw (Join-Path $Out 'python.sigstore.json') | ConvertFrom-Json
$digest = $bundle.messageSignature.messageDigest.digest
if (-not $digest) { throw 'Official Python bundle has no supported SHA256 digest; review provenance before proceeding' }
$expected = ([BitConverter]::ToString([Convert]::FromBase64String($digest))).Replace('-', '').ToLowerInvariant()
$pythonSha = (Get-FileHash (Join-Path $Out $pythonName) -Algorithm SHA256).Hash.ToLowerInvariant()
if ($expected -ne $pythonSha) { throw 'Python archive SHA256 mismatch' }
Expand-Archive -LiteralPath (Join-Path $Out $nodeName) -DestinationPath $Out
$py = Join-Path $Out 'python'
Expand-Archive -LiteralPath (Join-Path $Out $pythonName) -DestinationPath $py
$node = Join-Path $Out "node-v$nodeVersion-win-x64"
# Require signed publishers on the Windows binaries before using them.
foreach ($entry in @(@{Path=(Join-Path $node 'node.exe'); Publisher='OpenJS|Node\.js'}, @{Path=(Join-Path $py 'python.exe'); Publisher='Python Software Foundation'})) {
  $signature = Get-AuthenticodeSignature -LiteralPath $entry.Path
  if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch $entry.Publisher) { throw "Runtime publisher verification failed: $($entry.Path) ($($signature.Status))" }
}
$record = @{ node=@{version=$nodeVersion;url="$nodeBase/$nodeName";sha256=$nodeSha}; python=@{version=$pythonVersion;url="$pythonBase/$pythonName";sha256=$pythonSha;digestSource="$pythonBase/$pythonName.sigstore"}; verification='Official HTTPS digests, fixed release MD5 and Authenticode executable publishers; not full archive signature verification' }
$record | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 (Join-Path $Out 'runtime-provenance.json')
Write-Host "Prepared runtime: $Out"

# Read-only detection. Never use a CLI from one desktop product for the other.
function Get-HarnessLaunchers {
  $roots = @()
  foreach ($base in @($env:LOCALAPPDATA,$env:ProgramFiles,([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')),$env:ProgramW6432)) {
    if ($base) { $roots += (Join-Path $base 'DeepSeek Harness'); $roots += (Join-Path $base 'Programs\DeepSeek Harness') }
  }
  foreach ($key in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*')) {
    foreach ($entry in @(Get-ItemProperty -Path $key -ErrorAction SilentlyContinue)) {
      if ($entry.DisplayName -notmatch '^DeepSeek Harness(?:\s|$)') { continue }
      if ($entry.InstallLocation) { $roots += [Environment]::ExpandEnvironmentVariables(([string]$entry.InstallLocation).Trim().Trim([char]34)) }
    }
  }
  $paths = @((Get-Command dsh -CommandType Application,ExternalScript -All -ErrorAction SilentlyContinue) | ForEach-Object { $_.Source })
  foreach ($root in $roots) {
    if ($root -and [IO.Path]::IsPathRooted($root)) { $paths += (Join-Path $root 'resources\runtime\cli\bin\dsh.cmd') }
  }
  @($paths | Where-Object { $_ -and $_.EndsWith('\resources\runtime\cli\bin\dsh.cmd',[StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $_ -PathType Leaf) } | ForEach-Object { (Get-Item -LiteralPath $_).FullName } | Sort-Object -Unique)
}
function Get-DataElementDesktop {
  $paths = @()
  foreach ($base in @($env:ProgramFiles,$env:LOCALAPPDATA)) {
    if ($base) { $paths += (Join-Path $base 'DSH Desktop\DSH Desktop.exe'); $paths += (Join-Path $base 'Programs\DSH Desktop\DSH Desktop.exe') }
  }
  foreach ($process in @(Get-Process -Name 'DSH Desktop' -ErrorAction SilentlyContinue)) {
    try { if ($process.Path) { $paths += $process.Path } } catch {}
  }
  foreach ($p in @($paths | Sort-Object -Unique)) {
    if (Test-Path -LiteralPath $p -PathType Leaf) {
      $info = (Get-Item -LiteralPath $p).VersionInfo
      if ($info.ProductName -eq 'DSH Desktop' -and $info.CompanyName -match 'DataElement') {
        [pscustomobject]@{Path=$p; Version=$info.ProductVersion; Supported=($info.ProductVersion -match '^0\.15\.0(?:\.0)?$')}
      }
    }
  }
}
function Resolve-SelectedHarnessLauncher {
  param([string]$DshCliPath,[string]$Profile,[switch]$NonInteractive)
  if ($DshCliPath) {
    $p = $DshCliPath.Trim().Trim([char]34)
    if (-not [IO.Path]::IsPathRooted($p)) { throw 'Use an absolute trusted DSH launcher path.' }
    if ($Profile -eq 'desktop' -and (Test-Path -LiteralPath $p -PathType Container)) { $p=Join-Path $p 'resources\runtime\cli\bin\dsh.cmd' }
    if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { throw 'Selected DSH launcher not found.' }
    $p = (Get-Item -LiteralPath $p).FullName
    if ($Profile -eq 'desktop' -and -not $p.EndsWith('\resources\runtime\cli\bin\dsh.cmd',[StringComparison]::OrdinalIgnoreCase)) { throw 'Desktop CLI requires the official DeepSeek Harness bundled launcher, not DataElement or npm dsh.' }
    if ([IO.Path]::GetExtension($p) -notin @('.cmd','.exe','.bat','.ps1')) { throw 'Unsupported launcher type.' }
    return $p
  }
  if ($Profile -eq 'desktop') { $choices = @(Get-HarnessLaunchers) }
  else { $choices = @((Get-Command dsh -CommandType Application,ExternalScript -All -ErrorAction SilentlyContinue) | ForEach-Object { $_.Source } | Sort-Object -Unique) }
  if ($choices.Count -eq 0) { throw 'No matching CLI found. Use native preparation or -DshCliPath. Never install npm dsh just to manage a desktop app.' }
  for ($i=0;$i -lt $choices.Count;$i++) { Write-Host ("  "+($i+1)+". "+$choices[$i]) }
  if ($NonInteractive) {
    if ($choices.Count -ne 1) { throw 'Multiple launchers; specify -DshCliPath.' }
    return $choices[0]
  }
  $number = Read-Host 'Choose the intended trusted launcher by number (Enter to cancel)'
  if ($number -notmatch '^[1-9]\d{0,5}$' -or [int]$number -gt $choices.Count) { throw 'Launcher selection cancelled or invalid.' }
  return $choices[[int]$number-1]
}
function Assert-HarnessStopped {
  param([string]$Launcher)
  $root = [IO.Path]::GetFullPath((Join-Path (Split-Path -Parent $Launcher) '..\..\..\..')).TrimEnd('\')+'\'
  foreach ($p in Get-Process -ErrorAction SilentlyContinue) {
    $exe = $null
    try { $exe = $p.Path } catch {}
    if ($exe -and $exe.StartsWith($root,[StringComparison]::OrdinalIgnoreCase)) { throw 'DeepSeek Harness or its runtime is running. Fully quit the selected application and retry.' }
  }
}
function Assert-CompatibleHarnessVersion {
  param([string]$Version,[string[]]$Allowed,[string]$Profile)
  if ($Version -cnotin $Allowed) { throw "Unsupported Harness version: $Version. Allowed: $($Allowed -join ', '). No installation attempted." }
  if ($Profile -eq 'desktop' -and $Version -cnotin @('0.2.2-rc.3','0.2.2-rc.5')) { throw 'This official desktop CLI path is validated only for rc.3 and rc.5. Use the matching native Plugin Manager or a separately validated installer.' }
}

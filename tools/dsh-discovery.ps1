# Local-only discovery of the official installed Desktop launcher.
# No downloading, registry writes, PATH writes, or recursive disk scans.
function Resolve-DshCli {
    param([Parameter(Mandatory=$true)][string]$Profile, [string]$DshCliPath)
    $desktopSuffix = '\resources\runtime\cli\bin\dsh.cmd'
    $desktop = $Profile -eq 'desktop'
    if ($DshCliPath) {
        $inputPath = $DshCliPath.Trim().Trim([char]34)
        if (-not [IO.Path]::IsPathRooted($inputPath)) { throw 'Specify an absolute DSH CLI path or Desktop installation directory.' }
        if ($desktop -and (Test-Path -LiteralPath $inputPath -PathType Container)) {
            $inputPath = Join-Path $inputPath 'resources\runtime\cli\bin\dsh.cmd'
        }
        if (-not (Test-Path -LiteralPath $inputPath -PathType Leaf)) { throw "DSH CLI file not found: $inputPath" }
        $full = (Get-Item -LiteralPath $inputPath).FullName
        if ($desktop -and -not $full.EndsWith($desktopSuffix,[StringComparison]::OrdinalIgnoreCase)) {
            throw 'Desktop profile requires the installed Desktop launcher resources\runtime\cli\bin\dsh.cmd; npm dsh cannot manage desktop.'
        }
        if ([IO.Path]::GetExtension($full) -notin @('.cmd','.exe','.bat','.ps1')) { throw 'Unsupported DSH launcher type.' }
        return $full
    }
    $commands = @(Get-Command dsh -CommandType Application,ExternalScript -All -ErrorAction SilentlyContinue)
    if (-not $desktop) {
        if ($commands.Count) { return $commands[0].Source }
        throw 'DSH CLI not found. Use -DshCliPath with a trusted absolute launcher path.'
    }
    $roots = @()
    foreach ($base in @($env:LOCALAPPDATA,$env:ProgramFiles,([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')),$env:ProgramW6432)) {
        if (-not $base) { continue }
        $roots += (Join-Path $base 'DeepSeek Harness')
        $roots += (Join-Path $base 'Programs\DeepSeek Harness')
    }
    foreach ($key in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*')) {
        foreach ($entry in @(Get-ItemProperty -Path $key -ErrorAction SilentlyContinue)) {
            if ($entry.DisplayName -notmatch '^DeepSeek Harness(?:\s|$)') { continue }
            if ($entry.InstallLocation) { $roots += [Environment]::ExpandEnvironmentVariables(([string]$entry.InstallLocation).Trim().Trim([char]34)) }
            if ($entry.DisplayIcon -match '^\s*"([^"]+\.exe)"(?:\s*,.*)?$|^\s*([^"]+?\.exe)(?:\s*,.*)?$') {
                $exe = if ($Matches[1]) { $Matches[1] } else { $Matches[2] }
                $iconPath = [Environment]::ExpandEnvironmentVariables($exe.Trim())
                if ([IO.Path]::IsPathRooted($iconPath)) { $roots += (Split-Path -Parent $iconPath) }
            }
        }
    }
    $paths = @($commands | ForEach-Object { $_.Source })
    foreach ($root in $roots) {
        if ($root -and [IO.Path]::IsPathRooted($root)) { $paths += (Join-Path $root 'resources\runtime\cli\bin\dsh.cmd') }
    }
    $candidates = @($paths | Where-Object { $_ -and $_.EndsWith($desktopSuffix,[StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $_ -PathType Leaf) } | ForEach-Object { (Get-Item -LiteralPath $_).FullName } | Sort-Object -Unique)
    if ($candidates.Count -eq 1) { return $candidates[0] }
    if ($candidates.Count -gt 1) {
        $candidates | ForEach-Object { Write-Host ('  '+$_) }
        throw 'Multiple Desktop installations found. Specify the intended trusted launcher with -DshCliPath.'
    }
    throw 'Desktop launcher not found. In DeepSeek Harness use Manage dsh Command > Install/Repair, or specify the installed Desktop folder or resources\runtime\cli\bin\dsh.cmd using -DshCliPath. Do not install npm dsh for desktop.'
}
function Assert-DesktopStopped {
    param([string]$Launcher)
    $root = [IO.Path]::GetFullPath((Join-Path (Split-Path -Parent $Launcher) '..\..\..\..')).TrimEnd('\')+'\'
    foreach ($p in Get-Process -ErrorAction SilentlyContinue) {
        $exe = $null
        try { $exe = $p.Path } catch {}
        if ($exe -and $exe.StartsWith($root,[StringComparison]::OrdinalIgnoreCase)) {
            throw 'DeepSeek Harness Desktop or its runtime is still running. Finish tasks, fully quit from the tray, then retry. No process was stopped.'
        }
    }
}

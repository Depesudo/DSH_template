@echo off
setlocal DisableDelayedExpansion
set "DSH_TEMPLATE_DIAG_KIT=%~1"
if not defined DSH_TEMPLATE_DIAG_KIT set /p "DSH_TEMPLATE_DIAG_KIT=Extracted offline kit root (leave blank to skip file checks): "
set "LOG=%TEMP%\DSH-template-install-diagnostic-%RANDOM%-%RANDOM%.txt"
echo Checking installation prerequisites only. No changes will be made.
(
  echo === DSH Template Center install diagnostic ===
  echo Windows:
  ver
  echo.
  echo PowerShell executable: 
  if exist "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" (
    echo Present
  ) else (
    echo Missing
  )
) > "%LOG%" 2>&1
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "& { $ErrorActionPreference='Continue'; Write-Output '=== Windows PowerShell and policy ==='; $PSVersionTable.PSVersion.ToString(); Get-ExecutionPolicy -List | Format-Table -AutoSize | Out-String | Write-Output; Write-Output '=== DSH commands visible to installer ==='; $commands=@(Get-Command dsh -CommandType Application,ExternalScript -All -ErrorAction SilentlyContinue); if($commands.Count -eq 0){Write-Output 'NOT FOUND: dsh';}else{$commands | Select-Object CommandType,Name,Source | Format-Table -AutoSize | Out-String | Write-Output}; Write-Output '=== Extracted kit files (presence only) ==='; $value=$env:DSH_TEMPLATE_DIAG_KIT; if([string]::IsNullOrWhiteSpace($value)){Write-Output 'Skipped: no kit directory entered'; return}; try{$kit=[IO.Path]::GetFullPath($value.Trim().Trim([char]34))}catch{Write-Output 'Invalid kit path';return}; foreach($name in @('offline-manifest.json','plugin.tgz','tools\install-offline.cmd','tools\install-offline.ps1','tools\verify-kit.mjs','runtime\node\node.exe','runtime\python\python.exe','runtime\pnpm\bin\pnpm.cjs')){$p=Join-Path $kit $name; $state=if(Test-Path -LiteralPath $p -PathType Leaf){'PRESENT'}else{'MISSING'}; Write-Output ($state+' '+$name)}; $ps1=Join-Path $kit 'tools\install-offline.ps1'; if(Test-Path -LiteralPath $ps1 -PathType Leaf){Write-Output '=== Installer download-zone marker ==='; try{$zone=Get-Content -LiteralPath $ps1 -Stream Zone.Identifier -ErrorAction Stop | Where-Object {$_ -match '^ZoneId=\d+$'}; if($zone){$zone}else{Write-Output 'No ZoneId recorded'}}catch{Write-Output 'No readable Zone.Identifier stream (absent or unsupported)'}}; Write-Output 'File presence does not prove integrity. Use original check-offline.cmd for full verification.' }" >> "%LOG%" 2>&1
set "PSRESULT=%ERRORLEVEL%"
>> "%LOG%" echo PowerShell diagnostic exit code: %PSRESULT%
type "%LOG%"
echo.
echo Log: "%LOG%"
echo Redact personal paths or other sensitive details before sharing.
echo This tool did not install anything or execute the DSH plugin installer.
pause
exit /b %PSRESULT%

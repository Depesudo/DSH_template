@echo off
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS%" (
  echo Windows PowerShell 5.1 not found at the standard system path.
  pause
  exit /b 1
)
"%PS%" -NoProfile -File "%~dp0rollback-offline.ps1" %*
set "result=%ERRORLEVEL%"
pause
exit /b %result%

@echo off
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS%" (
  echo Windows PowerShell 5.1 not found at the standard system path.
  pause
  exit /b 1
)
"%PS%" -NoProfile -File "%~dp0install-offline.ps1" %*
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Offline kit preparation failed. Review the error above.
pause
exit /b %result%

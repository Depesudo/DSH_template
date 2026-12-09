@echo off
setlocal
set "KIT=%~dp0.."
set "NODE=%KIT%\runtime\node\node.exe"
if not exist "%NODE%" (
  echo Private Node runtime missing. Use the complete Windows x64 offline kit.
  pause
  exit /b 1
)
"%NODE%" "%~dp0verify-kit.mjs"
set "verifyResult=%ERRORLEVEL%"
if not "%verifyResult%"=="0" (
  echo Offline kit integrity verification failed. Do not continue.
  pause
  exit /b %verifyResult%
)
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS%" (
  echo Windows PowerShell 5.1 not found at the standard system path.
  pause
  exit /b 1
)
rem Bypass applies only to this verified installer process; no system policy is changed.
"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-offline.ps1" %*
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Offline kit preparation failed. Review the error above.
pause
exit /b %result%

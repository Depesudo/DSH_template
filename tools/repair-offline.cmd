@echo off
setlocal
set "NODE=%~dp0..\runtime\node\node.exe"
if not exist "%NODE%" (
  echo Use the Windows complete offline kit.
  exit /b 1
)
"%NODE%" "%~dp0repair-profile-source.mjs" %*
exit /b %ERRORLEVEL%

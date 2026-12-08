@echo off
"%~dp0..\runtime\node\node.exe" "%~dp0verify-kit.mjs"
set "result=%ERRORLEVEL%"
pause
exit /b %result%

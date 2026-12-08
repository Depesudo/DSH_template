@echo off
"%~dp0..\runtime\node\node.exe" "%~dp0launch-admin.mjs" %*
set "result=%ERRORLEVEL%"
pause
exit /b %result%

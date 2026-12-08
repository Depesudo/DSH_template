@echo off
powershell.exe -NoProfile -File "%~dp0install-offline.ps1" %*
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Offline kit preparation failed. Review the error above.
pause
exit /b %result%

@echo off
powershell.exe -NoProfile -File "%~dp0rollback-offline.ps1" %*
pause

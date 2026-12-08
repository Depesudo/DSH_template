@echo off
set /p "templates=Template directory (absolute path): "
set /p "output=Output directory (absolute path): "
"%~dp0..\runtime\node\node.exe" "%~dp0doctor.mjs" "%templates%" "%output%"
set "result=%ERRORLEVEL%"
pause
exit /b %result%

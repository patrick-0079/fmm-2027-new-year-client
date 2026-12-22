@echo off
setlocal
cd /d "%~dp0"
if not exist ..\node_modules\vite\package.json (
  call npm --prefix .. ci
  if errorlevel 1 goto failed
)
if not exist ..\server\node_modules\ws\package.json (
  call npm --prefix ..\server ci
  if errorlevel 1 goto failed
)
if not exist node_modules\vite\package.json (
  call npm ci
  if errorlevel 1 goto failed
)
call npm --prefix ..\server run sync
if errorlevel 1 goto failed
call npm run local
if not errorlevel 1 exit /b 0
:failed
echo Unable to start. Check Node.js 24.22 or later and the ports.
pause
exit /b 1

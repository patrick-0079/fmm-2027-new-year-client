@echo off
setlocal
cd /d "%~dp0"
if not exist node_modules\@serenity-kit\opaque\package.json (
  call npm ci
  if errorlevel 1 goto failed
)
if not exist .engine\src\game.ts goto build
if exist dist\landing.html if exist dist\login.html if exist dist\index.html goto serve
:build
call npm run build
if errorlevel 1 goto failed
:serve
node src/launch.mjs
if not errorlevel 1 exit /b 0
:failed
echo Unable to start. Check Node.js 24.22 or later and GAME_ROOT.
pause
exit /b 1

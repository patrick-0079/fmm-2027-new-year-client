@echo off
setlocal
cd /d "%~dp0"
node src/backup.mjs
pause

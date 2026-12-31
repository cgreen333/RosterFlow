@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is missing. Install Node.js 24 or newer, then reopen this file.
  pause
  exit /b 1
)
node try.js
if errorlevel 1 (
  echo.
  echo RosterFlow stopped with an error. Read the message above.
  pause
)

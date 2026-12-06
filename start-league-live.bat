@echo off
setlocal
cd /d "%~dp0"

echo ==================================================
echo   League Live - Replay Companion Startup
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js was not found on PATH.
  echo Please install Node.js 18+ from https://nodejs.org/ and try again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing npm dependencies ^(first run^)...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

echo Starting optional AI & Store backend on http://localhost:8787 ...
start "League Live Backend (8787)" cmd /k "cd /d ""%~dp0"" && node server/index.mjs"

echo Opening http://localhost:5173/ in your default browser shortly...
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:5173/"

echo Starting Vite frontend + local store on http://localhost:5173/ ...
echo Press Ctrl+C to stop the frontend server.
call npm run dev

@echo off
setlocal
cd /d "%~dp0"

where.exe node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js 18 or newer is required.
  echo Download Node.js from https://nodejs.org/
  pause
  exit /b 1
)
where.exe npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm is required to install the WebSocket dependency.
  pause
  exit /b 1
)

node -e "if (Number(process.versions.node.split('.')[0]) < 18) process.exit(1)" >nul 2>nul
if errorlevel 1 (
  echo ERROR: Your Node.js version is too old. Install Node.js 18 or newer.
  pause
  exit /b 1
)

node -e "if (require('./node_modules/ws/package.json').version !== '8.23.2') process.exit(1)" >nul 2>nul
if errorlevel 1 (
  echo Installing pinned runtime dependencies...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    echo ERROR: Dependency installation failed.
    pause
    exit /b 1
  )
)

echo Starting PREDEL Space Rangers...
echo The game will open at http://localhost:8080
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:8080'"
node "%~dp0server.js"
set EXIT_CODE=%ERRORLEVEL%
echo.
if not "%EXIT_CODE%"=="0" echo Server stopped with exit code %EXIT_CODE%.
pause
exit /b %EXIT_CODE%

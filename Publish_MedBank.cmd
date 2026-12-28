@echo off
setlocal
cd /d "%~dp0"
node tools/publish-medbank.mjs
if errorlevel 1 (
  echo Release stopped. See the failed step above.
  pause
  exit /b 1
)
echo MedBank Pro release verified.
pause

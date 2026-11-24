@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
if not exist "%~dp0package.json" (
  echo ERROR: This file must be located beside package.json in the latest PO-Raga project.
  pause
  exit /b 2
)
echo PO-Raga staging-only migration overlay preparation
echo No Wrangler, remote operations, deploy, database changes or production writes.
echo Select the ORIGINAL PRIVATE SQL backup. Do not upload that backup anywhere.
echo This launcher passes the project path without a trailing slash argument.
for /f "delims=" %%F in ('powershell.exe -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.OpenFileDialog; $d.Title='Select the original PRIVATE PO-Raga SQL backup'; $d.Filter='SQL backups (*.sql)^|*.sql'; if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){[Console]::WriteLine($d.FileName)}"') do set "BACKUP=%%F"
if not defined BACKUP (
 echo No backup selected. Stopped without changes.
 pause
 exit /b 1
)
for /f %%T in ('powershell.exe -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%T"
set "OUT=%USERPROFILE%\Documents\PO-Raga-Backups\STAGING-MIGRATION-OVERLAY-%STAMP%"
node "%~dp0web-migration\live\scripts\prepare-staging-migration-overlay.mjs" --project "%~dp0." --backup "%BACKUP%" --out "%OUT%"
if errorlevel 1 (
 echo STOP: No migration overlay approved. Please share only the displayed error category.
) else (
 echo Share ONLY: %OUT%\PO-Raga-staging-overlay-safe-report.txt
 echo Never upload original SQL, staging migration SQL, database or private logs.
)
pause
endlocal

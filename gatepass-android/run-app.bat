@echo off
setlocal
cd /d "%~dp0"

echo.
echo === Dessra GatePass - Build, Install, Run ===
echo.

call gradlew.bat installDebug
if errorlevel 1 (
    echo.
    echo BUILD FAILED. See errors above.
    pause
    exit /b 1
)

set ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe
if not exist "%ADB%" (
    echo ADB not found. App was installed — open "GatePass" manually on your phone.
    pause
    exit /b 0
)

echo.
echo Launching on connected device...
"%ADB%" shell am start -n com.dessra.gatepass/.MainActivity

echo.
echo Done. Demo login: security@dessra.com / demo123
echo.
pause

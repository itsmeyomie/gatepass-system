@echo off
set STUDIO="C:\Program Files\Android\Android Studio\bin\studio64.exe"
set PROJECT="C:\Dev\gatepass-android"

if not exist %STUDIO% (
    echo Android Studio not found at %STUDIO%
    echo Open Android Studio manually and select: C:\Dev\gatepass-android
    pause
    exit /b 1
)

if not exist %PROJECT% (
    echo Creating shortcut folder without spaces...
    if not exist "C:\Dev" mkdir "C:\Dev"
    mklink /J "C:\Dev\gatepass-android" "%~dp0"
)

echo Opening Android Studio with: %PROJECT%
start "" %STUDIO% %PROJECT%

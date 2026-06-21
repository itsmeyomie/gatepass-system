$ErrorActionPreference = "Stop"

$src = Join-Path $PSScriptRoot "app\build\outputs\apk\debug\app-debug.apk"
$destDir = Join-Path (Split-Path -Parent $PSScriptRoot) "gatepass-app\public\downloads"
$dest = Join-Path $destDir "dessra-gatepass-android.apk"

if (-not (Test-Path $src)) {
    Write-Error "APK not found at $src. Run .\gradlew.bat assembleDebug first."
}

New-Item -ItemType Directory -Force -Path $destDir | Out-Null
Copy-Item -Path $src -Destination $dest -Force
Write-Host "Copied APK to $dest"

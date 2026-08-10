$ErrorActionPreference = "Stop"

$releaseApk = Join-Path $PSScriptRoot "app\build\outputs\apk\release\app-release.apk"
$releaseUnsignedApk = Join-Path $PSScriptRoot "app\build\outputs\apk\release\app-release-unsigned.apk"
$debugApk = Join-Path $PSScriptRoot "app\build\outputs\apk\debug\app-debug.apk"
$destDir = Join-Path (Split-Path -Parent $PSScriptRoot) "gatepass-app\public\downloads"
$dest = Join-Path $destDir "dessra-gatepass-android.apk"

$src = if (Test-Path $releaseApk) { $releaseApk }
       elseif (Test-Path $releaseUnsignedApk) { $releaseUnsignedApk }
       elseif (Test-Path $debugApk) { $debugApk }
       else {
    Write-Error "No APK found. Run .\gradlew.bat assembleRelease (or assembleDebug) first."
}

New-Item -ItemType Directory -Force -Path $destDir | Out-Null
Copy-Item -Path $src -Destination $dest -Force
$kind = if ($src -eq $releaseApk) { "release" } else { "debug" }
Write-Host "Copied $kind APK to $dest"

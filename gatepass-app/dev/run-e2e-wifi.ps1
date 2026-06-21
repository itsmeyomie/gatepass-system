# Same-Wi-Fi E2E testing (plate captures + approvals)
# Run from gatepass-app/dev. Phone and PC must be on the same Wi-Fi network.

$ErrorActionPreference = "Stop"
$devDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$appRoot = Split-Path -Parent $devDir
Set-Location $appRoot

$lanIp = (
    Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
    Select-Object -First 1 -ExpandProperty IPAddress
)

if (-not $lanIp) {
    Write-Host "Could not detect LAN IP. Set TEST_RELAY_URL manually on the Android build." -ForegroundColor Yellow
    $lanIp = "YOUR_PC_IP"
}

$relayUrl = "http://${lanIp}:3456"
$webUrl = "http://${lanIp}:4200"

Write-Host ""
Write-Host "=== Dessra GatePass — Same-Wi-Fi E2E (dev only) ===" -ForegroundColor Cyan
Write-Host "LAN IP:       $lanIp"
Write-Host "Test relay:   $relayUrl"
Write-Host "Web app:      $webUrl"
Write-Host ""
Write-Host "Android build (same Wi-Fi, USB optional):" -ForegroundColor Green
Write-Host "  cd ..\gatepass-android"
Write-Host "  .\gradlew.bat installDebug -PTEST_RELAY_URL=$relayUrl"
Write-Host ""

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$appRoot'; npm run test-relay"
Start-Sleep -Seconds 2
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$appRoot'; npm run start:e2e"

Write-Host "Started test relay (port 3456) and web app (port 4200) in new windows." -ForegroundColor Cyan
